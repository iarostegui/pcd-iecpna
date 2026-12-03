import { useRef, useState, type FormEvent } from 'react';
import { api } from '../api/client';

type Leader = { id: number; nombres: string; apellido_paterno: string; apellido_materno: string };
type Match = { grupo_id: number; nombre: string; lider_nombre: string; estado_gc: string };

const fields = [
  ['numero_ficha', 'Número de ficha', 'text'],
  ['fecha_inicio', 'Fecha de inicio', 'date'],
  ['capacidad', 'Capacidad aproximada', 'number'],
  ['cantidad_integrantes_aprox', 'Cantidad aproximada de integrantes', 'number'],
  ['direccion_lugar', 'Dirección / lugar', 'text'],
  ['referencia', 'Referencia', 'text'],
  ['fecha_papel', 'Fecha de llenado', 'date'],
  ['responsable_papel', 'Responsable', 'text'],
] as const;

export default function GroupCapture() {
  const [leader, setLeader] = useState<Leader | null>(null);
  const [tipo, setTipo] = useState('DNI');
  const [numero, setNumero] = useState('');
  const [nombre, setNombre] = useState('');
  const [existe, setExiste] = useState('');
  const [matches, setMatches] = useState<Match[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const retry = useRef<{ body: string; key: string } | null>(null);

  async function lookup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLeader(null);
    setBusy(true);
    setError('');
    setNotice('');
    try {
      setLeader(await api.post<Leader>('/grupos/lider-busqueda', { tipo_documento: tipo, numero_documento: numero }));
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'No se pudo buscar la Persona.');
    } finally {
      setBusy(false);
    }
  }

  async function verifyGroup() {
    setBusy(true);
    setError('');
    setMatches(null);
    try {
      setMatches(await api.get<Match[]>('/grupos/coincidencias?' + new URLSearchParams({ nombre: nombre.trim() })));
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'No se pudo verificar el grupo.');
    } finally {
      setBusy(false);
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (leader === null || (existe === 'si' && matches === null)) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const record: Record<string, string | number | boolean> = { tipo_documento: tipo, numero_documento: numero };
    for (const [name, value] of data) {
      if (typeof value !== 'string' || value.trim() === '') continue;
      if (name === 'capacidad' || name === 'cantidad_integrantes_aprox') {
        record[name] = Number(value);
      } else if (name === 'grupo_ya_existe' || name === 'es_matrimonios') {
        record[name] = value === 'si';
      } else {
        record[name] = value.trim();
      }
    }
    const body = JSON.stringify([leader.id, record]);
    if (retry.current?.body !== body) {
      retry.current = { body, key: crypto.randomUUID() };
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const result = await api.post<{ ficha_id: number }>(
        '/personas/' + leader.id + '/grupos', record, { 'Idempotency-Key': retry.current.key },
      );
      setNotice('Ficha de líder guardada con número de registro ' + result.ficha_id + '.');
      setLeader(null);
      setNumero('');
      setNombre('');
      setExiste('');
      setMatches(null);
      retry.current = null;
      form.reset();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'No se pudo guardar la ficha.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card stack">
      <h2>Ficha de Líder de Grupo Crecer</h2>
      {error && <p className="notice warn" role="alert">{error}</p>}
      {notice && <p className="notice" role="status">{notice}</p>}
      <form className="stack" onSubmit={(event) => void lookup(event)}>
        <label className="field">Tipo de documento
          <select value={tipo} disabled={busy} onChange={(event) => { setTipo(event.target.value); setLeader(null); }}>
            <option value="DNI">DNI</option><option value="CE">C.E.</option><option value="OTRO">Otro</option>
          </select>
        </label>
        <label className="field">Número de documento del líder
          <input required value={numero} disabled={busy} maxLength={60}
            onChange={(event) => { setNumero(event.target.value); setLeader(null); }} />
        </label>
        <button type="submit" className="btn soft" disabled={busy}>Buscar Persona</button>
      </form>
      {leader !== null && (
        <form className="stack" onSubmit={(event) => void save(event)}>
          <p>Líder: {[leader.nombres, leader.apellido_paterno, leader.apellido_materno].filter(Boolean).join(' ')}</p>
          <label className="field">Nombre del grupo
            <input name="nombre" maxLength={220} value={nombre} disabled={busy}
              onChange={(event) => { setNombre(event.target.value); setMatches(null); }} />
          </label>
          <label className="field">¿El grupo ya existe?
            <select name="grupo_ya_existe" value={existe} disabled={busy}
              onChange={(event) => { setExiste(event.target.value); setMatches(null); }}>
              <option value="">Sin informar</option><option value="si">Sí</option><option value="no">No</option>
            </select>
          </label>
          {existe === 'si' && (
            <div className="stack">
              <button type="button" className="btn soft" disabled={busy || !nombre.trim()}
                onClick={() => void verifyGroup()}>Verificar grupo y líder</button>
              {matches !== null && (matches.length === 0 ? <p>Sin coincidencias en esta sede.</p> : (
                <ul>{matches.map((match) => <li key={match.grupo_id}>{match.nombre} · {match.lider_nombre}</li>)}</ul>
              ))}
            </div>
          )}
          <label className="field">Tipo de grupo
            <select name="tipo_gc" disabled={busy}><option value="">Sin informar</option><option value="VARONES">Varones</option>
              <option value="MUJERES">Mujeres</option><option value="MATRIMONIOS">Matrimonios</option><option value="MIXTO">Mixto</option>
            </select>
          </label>
          <label className="field">Estado
            <select name="estado_gc" disabled={busy}><option value="">Sin informar</option><option value="ACTIVO">Activo</option>
              <option value="EN_BAJA">En baja</option><option value="DADO_BAJA">Dado de baja</option>
            </select>
          </label>
          {fields.map(([field, label, type]) => <label className="field" key={field}>{label}
            <input name={field} type={type} min={type === 'number' ? 0 : undefined} disabled={busy} />
          </label>)}
          <label className="field">¿Es grupo de matrimonios?
            <select name="es_matrimonios" disabled={busy}>
              <option value="">Sin informar</option><option value="si">Sí</option><option value="no">No</option>
            </select>
          </label>
          <label className="field">Observaciones<textarea name="observaciones" disabled={busy} /></label>
          <button type="submit" className="btn primary" disabled={busy || (existe === 'si' && matches === null)}>Guardar ficha de líder</button>
        </form>
      )}
    </section>
  );
}
