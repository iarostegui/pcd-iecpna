import { captureDateError, minimumDate, yesterdayInLima } from '../lib/dates';
import type { EditableFicha } from './OperationalConsultation';
import { useRef, useState, type FormEvent } from 'react';
import { api, ApiError } from '../api/client';

type Leader = { id: number; nombres: string; apellido_paterno: string; apellido_materno: string };
type Match = { grupo_id: number; nombre: string; lider_nombre: string; estado_gc: string };

export default function GroupCapture({ onSaved, onSaving, edit }: { edit?: EditableFicha; onSaved?: (message: string) => void; onSaving?: (saving: boolean) => void }) {
  const [leader, setLeader] = useState<Leader | null>(null);
  const initial = (field: string) => String(edit?.datos[field] ?? '');
  const initialFlag = (field: string) => edit?.datos[field] == null ? '' : edit.datos[field] ? 'si' : 'no';
  const [tipo, setTipo] = useState(String(edit?.persona.tipo_documento ?? 'DNI'));
  const [numero, setNumero] = useState(String(edit?.persona.numero_documento ?? ''));
  const [nombre, setNombre] = useState(initial('nombre'));
  const [existe, setExiste] = useState(initialFlag('grupo_ya_existe'));
  const [matches, setMatches] = useState<Match[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [dateError, setDateError] = useState('');
  const [notice, setNotice] = useState('');
  const retry = useRef<{ body: string; key: string } | null>(null);

  async function lookup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLeader(null);
    setMatches(null);
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const current = edit && edit.persona.tipo_documento === tipo && edit.persona.numero_documento === numero
        ? await api.get<EditableFicha>(`/fichas/operativas/${edit.ficha_id}`) : null;
      if (current && current.persona.tipo_documento === tipo && current.persona.numero_documento === numero) {
        setLeader({
          id: current.persona_id, nombres: String(current.persona.nombres ?? ''),
          apellido_paterno: String(current.persona.apellido_paterno ?? ''),
          apellido_materno: String(current.persona.apellido_materno ?? ''),
        });
      } else {
        setLeader(await api.post<Leader>('/grupos/lider-busqueda', { tipo_documento: tipo, numero_documento: numero }));
      }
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
    if (busy || leader === null) return;
    if (existe === 'si' && matches === null) {
      setError('Verifica el grupo y el líder antes de guardar.');
      return;
    }
    const form = event.currentTarget;
    const date = form.elements.namedItem('fecha_inicio') as HTMLInputElement;
    const dateMessage = captureDateError(date);
    setDateError(dateMessage);
    if (dateMessage) return;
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
    if (onSaved && !window.confirm('¿Confirmas que deseas guardar esta ficha de líder?')) return;
    const body = JSON.stringify([leader.id, record]);
    onSaving?.(true);
    setBusy(true);
    setError('');
    setNotice('');
    try {
      if (edit) {
        await api.patch(`/fichas/operativas/${edit.ficha_id}`, {
          ...record, persona_id: leader.id, version: edit.version,
        });
        onSaved?.(`Ficha #${edit.ficha_id} actualizada.`);
        return;
      }
      if (retry.current?.body !== body) {
        // getRandomValues también está disponible al probar por HTTP en la red local.
        const bytes = crypto.getRandomValues(new Uint8Array(16));
        const key = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
        retry.current = { body, key };
      }
      const result = await api.post<{ ficha_id: number }>(
        '/personas/' + leader.id + '/grupos', record, { 'Idempotency-Key': retry.current.key },
      );
      const message = `Ficha de líder #${result.ficha_id} registrada.`;
      if (onSaved) {
        onSaved(message);
        return;
      }
      setNotice(message);
      setLeader(null);
      setNumero('');
      setNombre('');
      setExiste('');
      setMatches(null);
      retry.current = null;
      form.reset();
    } catch (failure) {
      if (failure instanceof ApiError && failure.details?.campo === 'fecha_inicio') setDateError(failure.message);
      else setError(failure instanceof Error ? failure.message : 'No se pudo guardar la ficha.');
    } finally {
      onSaving?.(false);
      setBusy(false);
    }
  }

  return (
    <section className="card stack capture-card">
      <h2>{edit ? `Editar ficha #${edit.ficha_id} · Líder GC` : 'Ficha de Líder de Grupo Crecer'}</h2>
      {error && <p className="notice warn" role="alert">{error}</p>}
      {notice && <p className="notice" role="status">{notice}</p>}
      <form className="capture-rows group-fields" onSubmit={(event) => void lookup(event)}
        onInvalid={() => setError('Completa los campos obligatorios marcados con *.')} >
        <h3>1. Datos del líder</h3>
        <div className="capture-row capture-row--document">
          <label className="field">Tipo de documento
            <select value={tipo} disabled={busy} onChange={(event) => { setTipo(event.target.value); setLeader(null); }}>
              <option value="DNI">DNI</option><option value="CE">C.E.</option><option value="OTRO">Otro</option>
            </select>
          </label>
          <label className="field"><span>Número de documento del líder<span className="required-mark" aria-hidden="true" /></span>
            <input required value={numero} disabled={busy} maxLength={60}
              onChange={(event) => { setNumero(event.target.value); setLeader(null); }} />
          </label>
          <button type="submit" className="btn soft lookup-button" disabled={busy}>Buscar Persona</button>
        </div>
      </form>
      {(leader !== null || edit) && (
        <form className="capture-rows group-fields" onSubmit={(event) => void save(event)} onInvalid={event => {
          const input = event.target as HTMLInputElement;
          if (input.name === 'fecha_inicio') setDateError(captureDateError(input) || 'Revisa la fecha ingresada.');
          else setError('Revisa los valores del formulario.');
        }}>
          {leader ? <p>Líder: {[leader.nombres, leader.apellido_paterno, leader.apellido_materno].filter(Boolean).join(' ')}</p>
            : <p>Busca y verifica al líder antes de guardar.</p>}
          <h3>2. Datos del Grupo Crecer</h3>
          <div className="capture-row capture-row--three">
            <label className="field">¿El grupo ya existe?
              <select name="grupo_ya_existe" value={existe} disabled={busy}
                onChange={(event) => { setExiste(event.target.value); setMatches(null); }}>
                <option value="">Sin informar</option><option value="si">Sí</option><option value="no">No</option>
              </select>
            </label>
            <label className="field">Actualmente está
              <select name="estado_gc" defaultValue={initial('estado_gc')} disabled={busy}><option value="">Sin informar</option><option value="ACTIVO">Activo</option>
                <option value="EN_BAJA">En baja</option><option value="DADO_BAJA">Dado de baja</option>
              </select>
            </label>
            <label className="field">Tipo de grupo
              <select name="tipo_gc" defaultValue={initial('tipo_gc')} disabled={busy}><option value="">Sin informar</option><option value="VARONES">Varones</option>
                <option value="MUJERES">Mujeres</option><option value="MATRIMONIOS">Matrimonios</option><option value="MIXTO">Mixto</option>
              </select>
            </label>
          </div>
          <div className="capture-row capture-row--group-name">
            <label className="field">Nombre del grupo
              <input name="nombre" maxLength={220} value={nombre} disabled={busy}
                onChange={(event) => { setNombre(event.target.value); setMatches(null); }} />
            </label>
            {existe === 'si' && <button type="button" className="btn soft lookup-button" disabled={busy || !nombre.trim()}
              onClick={() => void verifyGroup()}>Verificar grupo y líder</button>}
          </div>
          {existe === 'si' && matches !== null && <div className="lookup-result" aria-live="polite">
            {matches.length === 0 ? <p>Sin coincidencias en esta sede.</p> :
              <ul>{matches.map(match => <li key={match.grupo_id}>{match.nombre} · {match.lider_nombre}</li>)}</ul>}
          </div>}
          <div className="capture-row capture-row--date">
            <div><label className="field">Fecha de inicio<input name="fecha_inicio" defaultValue={initial('fecha_inicio')}
              type="date" min={minimumDate} max={yesterdayInLima()} disabled={busy}
              aria-invalid={dateError ? true : undefined} aria-describedby={dateError ? 'group-date-error' : undefined}
              onChange={() => setDateError('')} /></label>
              {dateError && <p className="field-error" id="group-date-error" role="alert">{dateError}</p>}
            </div>
          </div>
          <h3>3. Lugar habitual de reunión</h3>
          <div className="capture-row capture-row--location">
            <label className="field">Dirección / lugar<input name="direccion_lugar" defaultValue={initial('direccion_lugar')} disabled={busy} /></label>
            <label className="field">Referencia<input name="referencia" defaultValue={initial('referencia')} disabled={busy} /></label>
          </div>
          <h3>4. Integrantes</h3>
          <div className="capture-row capture-row--metrics">
            <label className="field">Capacidad aproximada<input name="capacidad" defaultValue={initial('capacidad')} type="number" min={0} disabled={busy} /></label>
            <label className="field">Cantidad aproximada de integrantes
              <input name="cantidad_integrantes_aprox" defaultValue={initial('cantidad_integrantes_aprox')} type="number" min={0} disabled={busy} />
            </label>
            <label className="field">¿Es grupo de matrimonios?
              <select name="es_matrimonios" defaultValue={initialFlag('es_matrimonios')} disabled={busy}>
                <option value="">Sin informar</option><option value="si">Sí</option><option value="no">No</option>
              </select>
            </label>
          </div>
          <h3>5. Observaciones</h3>
          <label className="field group-notes">Observaciones<textarea name="observaciones" defaultValue={initial('observaciones')} disabled={busy} /></label>
          {existe === 'si' && matches === null && <p>Verifica el grupo y el líder para habilitar el guardado.</p>}
          <button type="submit" className="btn primary" disabled={busy || leader === null || (existe === 'si' && matches === null)}>
            {edit ? 'Guardar cambios' : 'Guardar ficha de líder'}
          </button>
        </form>
      )}
    </section>
  );
}
