import { useRef, useState, type FormEvent } from 'react';
import { api } from '../api/client';

type Leader = { id: number; nombres: string; apellido_paterno: string; apellido_materno: string };
type Match = { grupo_id: number; nombre: string; lider_nombre: string; estado_gc: string };

export default function GroupCapture({ onSaved, onSaving }: { onSaved?: (message: string) => void; onSaving?: (saving: boolean) => void }) {
  const [paperNumber, setPaperNumber] = useState('');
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
    if (busy || leader === null || (existe === 'si' && matches === null)) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const record: Record<string, string | number | boolean> = { tipo_documento: tipo, numero_documento: numero };
    if (paperNumber.trim()) record.numero_ficha = paperNumber.trim();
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
    if (onSaved && !window.confirm('¿Confirmas que deseas guardar esta ficha de líder?')) return;
    const body = JSON.stringify([leader.id, record]);
    if (retry.current?.body !== body) {
      retry.current = { body, key: crypto.randomUUID() };
    }
    onSaving?.(true);
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const result = await api.post<{ ficha_id: number }>(
        '/personas/' + leader.id + '/grupos', record, { 'Idempotency-Key': retry.current.key },
      );
      const message = 'Ficha de líder guardada con número de registro ' + result.ficha_id + '.';
      if (onSaved) {
        onSaved(message);
        return;
      }
      setNotice(message);
      setLeader(null);
      setNumero('');
      setPaperNumber('');
      setNombre('');
      setExiste('');
      setMatches(null);
      retry.current = null;
      form.reset();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'No se pudo guardar la ficha.');
    } finally {
      onSaving?.(false);
      setBusy(false);
    }
  }

  return (
    <section className="card stack">
      <h2>Ficha de Líder de Grupo Crecer</h2>
      {error && <p className="notice warn" role="alert">{error}</p>}
      {notice && <p className="notice" role="status">{notice}</p>}
      <form className="stack" onSubmit={(event) => void lookup(event)}>
        <h3>1. Datos del líder</h3>
        <label className="field">Número de ficha
          <input value={paperNumber} onChange={(event) => setPaperNumber(event.target.value)} disabled={busy} />
        </label>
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
          <h3>2. Datos del Grupo Crecer</h3>
          <label className="field">¿El grupo ya existe?
            <select name="grupo_ya_existe" value={existe} disabled={busy}
              onChange={(event) => { setExiste(event.target.value); setMatches(null); }}>
              <option value="">Sin informar</option><option value="si">Sí</option><option value="no">No</option>
            </select>
          </label>
          <label className="field">Actualmente está
            <select name="estado_gc" disabled={busy}><option value="">Sin informar</option><option value="ACTIVO">Activo</option>
              <option value="EN_BAJA">En baja</option><option value="DADO_BAJA">Dado de baja</option>
            </select>
          </label>
          <label className="field">Nombre del grupo
            <input name="nombre" maxLength={220} value={nombre} disabled={busy}
              onChange={(event) => { setNombre(event.target.value); setMatches(null); }} />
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
          <label className="field">Fecha de inicio<input name="fecha_inicio" type="date" disabled={busy} /></label>
          <label className="field">Capacidad aproximada<input name="capacidad" type="number" min={0} disabled={busy} /></label>
          <h3>3. Lugar habitual de reunión</h3>
          <label className="field">Dirección / lugar<input name="direccion_lugar" disabled={busy} /></label>
          <label className="field">Referencia<input name="referencia" disabled={busy} /></label>
          <h3>4. Integrantes</h3>
          <label className="field">Cantidad aproximada de integrantes
            <input name="cantidad_integrantes_aprox" type="number" min={0} disabled={busy} />
          </label>
          <label className="field">¿Es grupo de matrimonios?
            <select name="es_matrimonios" disabled={busy}>
              <option value="">Sin informar</option><option value="si">Sí</option><option value="no">No</option>
            </select>
          </label>
          <h3>5. Observaciones</h3>
          <label className="field">Observaciones<textarea name="observaciones" disabled={busy} /></label>
          <label className="field">Fecha de llenado<input name="fecha_papel" type="date" disabled={busy} /></label>
          <label className="field">Responsable<input name="responsable_papel" disabled={busy} /></label>
          <button type="submit" className="btn primary" disabled={busy || (existe === 'si' && matches === null)}>Guardar ficha de líder</button>
        </form>
      )}
    </section>
  );
}
