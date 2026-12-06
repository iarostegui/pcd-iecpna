import { dateRangeError } from '../lib/dates';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { api } from '../api/client';
import type { AuthMe } from '../api/types';
import GroupCapture from './GroupCapture';
import PersonaCapture from './PersonaCapture';

type Values = Record<string, unknown>;
export type EditableFicha = { ficha_id: number; version: number; persona_id: number; persona: Values; datos: Values };
type Row = {
  ficha_id: number; tipo_ficha: 'PERSONA' | 'GC'; created_at: string;
  tipo_documento?: string; numero_documento?: string; nombres?: string;
  apellido_paterno?: string; apellido_materno?: string; puede_editar: boolean; puede_anular: boolean;
};
type Detail = Row & EditableFicha;
type Page = { pagina: number; tamano: number; total: number; items: Row[] };

const date = new Intl.DateTimeFormat('es-PE', {
  dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Lima',
});
const entity = { PERSONA: 'Persona', GC: 'Líder GC' };

const labels: Record<string, string> = {
  tipo_documento: 'Tipo de documento', numero_documento: 'Número de documento', nombres: 'Nombres',
  apellido_paterno: 'Apellido paterno', apellido_materno: 'Apellido materno', fecha_nacimiento: 'Fecha de nacimiento',
  sexo_codigo: 'Sexo', estado_civil_codigo: 'Estado civil', condicion_codigo: 'Condición',
  ubigeo_dpto_codigo: 'Departamento', ubigeo_prov_codigo: 'Provincia', ubigeo_dist_codigo: 'Distrito',
  es_lider_gc_intencion: 'Líder de Grupo Crecer', tipo_gc: 'Tipo de grupo', estado_gc: 'Estado del grupo',
  es_matrimonios: 'Grupo de matrimonios', conyuge: 'Cónyuge', datos_fuente: 'Datos de la ficha',
};

function Fields({ values }: { values: Values }) {
  return <dl className="facts">{Object.entries(values).map(([field, value]) => (
    <div key={field}>
      <dt>{labels[field] ?? field.replaceAll('_', ' ')}</dt>
      <dd>{value !== null && typeof value === 'object' ? <Fields values={value as Values} />
        : value === null || value === '' ? 'Sin registrar'
        : typeof value === 'boolean' || ['es_lider_gc_intencion', 'es_matrimonios', 'grupo_ya_existe'].includes(field)
          ? value ? 'Sí' : 'No' : String(value)}</dd>
    </div>
  ))}</dl>;
}

export default function OperationalConsultation({ auth, initialFichaId }: { auth: AuthMe; initialFichaId?: number }) {
  const [page, setPage] = useState<Page>();
  const [filters, setFilters] = useState<Record<string, string> | null>(null);
  const [searching, setSearching] = useState(false);
  const [busy, setBusy] = useState(false);
  const [detail, setDetail] = useState<Detail>();
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async (pageNumber: number, criteria: Record<string, string> | null) => {
    setBusy(true);
    setError('');
    try {
      const result = criteria === null
        ? await api.get<Page>(`/fichas/operativas?pagina=${pageNumber}`)
        : await api.post<Page>('/fichas/operativas/busqueda', { ...criteria, pagina: pageNumber });
      setPage(result);
      setFilters(criteria);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudieron consultar las fichas.');
    } finally {
      setBusy(false);
    }
  }, []);

  const open = useCallback(async (id: number, edit = false) => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const record = await api.get<Detail>(`/fichas/operativas/${id}`);
      setDetail(record);
      setEditing(edit && record.puede_editar);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo abrir la ficha.');
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => { void load(1, null); }, [load]);
  useEffect(() => { if (initialFichaId !== undefined) void open(initialFichaId); }, [initialFichaId, open]);

  function back() {
    setDetail(undefined);
    setEditing(false);
    setError('');
  }

  function finish(message: string) {
    back();
    setNotice(message);
    void load(page?.pagina ?? 1, filters);
  }

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const rangeError = dateRangeError(data);
    if (rangeError) {
      setError(rangeError);
      return;
    }
    const criteria = Object.fromEntries(Array.from(data, ([field, value]) =>
      [field, String(value).trim()]).filter(([, value]) => Boolean(value)));
    setSearching(false);
    setNotice('');
    void load(1, criteria);
  }

  async function annul(record: Detail) {
    if (busy || !window.confirm(`¿Confirmas la anulación de la ficha #${record.ficha_id}?`)) return;
    setBusy(true);
    setError('');
    try {
      await api.post(`/fichas/operativas/${record.ficha_id}/anulacion`, { version: record.version });
      finish(`Ficha #${record.ficha_id} anulada.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo anular la ficha.');
      setBusy(false);
    }
  }

  return <section className="card stack" aria-labelledby="operativas-title">
    <h2 id="operativas-title">Consultar fichas</h2>
    {error && <p role="alert" className="notice warn">{error}</p>}
    {notice && <p role="status" className="notice info">{notice}</p>}
    {busy && <p role="status">Procesando…</p>}
    {detail ? <>
      <button type="button" className="btn soft" disabled={busy || saving} onClick={() => {
        if (!editing || window.confirm('¿Descartar los cambios sin guardar?')) back();
      }}>Volver al listado</button>
      {editing ? detail.tipo_ficha === 'PERSONA'
        ? <PersonaCapture auth={auth} edit={detail} onSaved={finish} onSaving={setSaving} />
        : <GroupCapture edit={detail} onSaved={finish} onSaving={setSaving} />
        : <>
          <h3>Ficha #{detail.ficha_id} · {entity[detail.tipo_ficha]}</h3>
          <p>Registrada el {date.format(new Date(detail.created_at))}</p>
          {!detail.puede_editar && <p>Solo lectura</p>}
          <h4>{detail.tipo_ficha === 'GC' ? 'Persona vinculada' : 'Datos de Persona'}</h4>
          <Fields values={detail.persona} />
          <h4>{detail.tipo_ficha === 'GC' ? 'Datos de Grupo Crecer' : 'Datos de la ficha'}</h4>
          <Fields values={detail.datos} />
          <div className="row wrap">
            {detail.puede_editar && <button type="button" className="btn soft" disabled={busy} onClick={() => setEditing(true)}>Editar</button>}
            {detail.puede_anular && <button type="button" className="btn soft" disabled={busy} onClick={() => void annul(detail)}>Anular ficha</button>}
          </div>
        </>}
    </> : <>
      <div className="row wrap">
        <button type="button" className="btn soft" aria-expanded={searching} disabled={busy}
          onClick={() => setSearching(!searching)}>{searching ? 'Cerrar filtros' : 'Buscar'}</button>
        {filters !== null && <button type="button" className="btn soft" disabled={busy} onClick={() => {
          setSearching(false); setNotice(''); void load(1, null);
        }}>Volver a mis fichas de hoy</button>}
      </div>
      {searching && <form className="capture-grid" onSubmit={search}>
        <label className="field">Número de ficha digital<input name="ficha_id" type="number" min="1" defaultValue={filters?.ficha_id} /></label>
        <label className="field">DNI<input name="dni" inputMode="numeric" maxLength={8} pattern="[0-9]{8}" defaultValue={filters?.dni} /></label>
        <label className="field">Nombres o apellidos<input name="nombre" maxLength={300} defaultValue={filters?.nombre} /></label>
        <label className="field">Entidad<select name="tipo_ficha" defaultValue={filters?.tipo_ficha ?? ''}>
          <option value="">Todas</option><option value="PERSONA">Persona</option><option value="GC">Líder GC</option>
        </select></label>
        <label className="field">Desde<input name="desde" type="date" defaultValue={filters?.desde} /></label>
        <label className="field">Hasta<input name="hasta" type="date" defaultValue={filters?.hasta} /></label>
        <button className="btn primary" type="submit" disabled={busy}>Aplicar filtros</button>
      </form>}
      <h3>{filters === null ? 'Mis fichas de hoy' : 'Resultados de búsqueda'}</h3>
      {page?.total === 0 && <p>{filters === null ? 'Aún no tienes fichas registradas hoy.' : 'No se encontraron fichas.'}</p>}
      {page && page.total > 0 && <>
        <div className="fichas-grid-scroll" role="region" aria-label="Grilla de fichas" tabIndex={0}>
          <table role="table" className="fichas-grid adaptive-table" aria-label={filters === null ? 'Mis fichas de hoy' : 'Resultados de búsqueda'}>
            <thead role="rowgroup">
              <tr role="row">
                <th role="columnheader" scope="col">Ficha</th>
                <th role="columnheader" scope="col">Fecha y hora</th>
                <th role="columnheader" scope="col">Entidad</th>
                <th role="columnheader" scope="col">Documento</th>
                <th role="columnheader" scope="col">Nombres y apellidos</th>
                <th role="columnheader" scope="col">Acciones</th>
              </tr>
            </thead>
            <tbody role="rowgroup">
              {page.items.map(row => (
                <tr role="row" key={row.ficha_id}>
                  <th role="rowheader" scope="row" data-column="Ficha">#{row.ficha_id}</th>
                  <td role="cell" data-column="Fecha y hora"><time dateTime={row.created_at}>{date.format(new Date(row.created_at))}</time></td>
                  <td role="cell" data-column="Entidad">{entity[row.tipo_ficha]}</td>
                  <td role="cell" data-column="Documento">{row.numero_documento ? `${row.tipo_documento ?? ''} ${row.numero_documento}`.trim() : '—'}</td>
                  <td role="cell" data-column="Nombres y apellidos">{[row.nombres, row.apellido_paterno, row.apellido_materno].filter(Boolean).join(' ') || '—'}</td>
                  <td role="cell" data-column="Acciones">
                    <div className="fichas-grid-actions">
                      <button type="button" className="btn soft" disabled={busy} aria-label={`Ver ficha #${row.ficha_id}`}
                        onClick={() => void open(row.ficha_id)}>Ver</button>
                      {row.puede_editar
                        ? <button type="button" className="btn soft" disabled={busy} aria-label={`Editar ficha #${row.ficha_id}`}
                          onClick={() => void open(row.ficha_id, true)}>Editar</button>
                        : <span className="muted">Solo lectura</span>}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <nav className="fichas-pagination" aria-label="Paginación de fichas">
          <button type="button" className="btn soft" disabled={busy || page.pagina <= 1}
            onClick={() => void load(page.pagina - 1, filters)}>Anterior</button>
          <span aria-live="polite">Página {page.pagina} de {Math.ceil(page.total / page.tamano)} · {page.total} fichas</span>
          <button type="button" className="btn soft" disabled={busy || page.pagina * page.tamano >= page.total}
            onClick={() => void load(page.pagina + 1, filters)}>Siguiente</button>
        </nav>
      </>}
    </>}
  </section>;
}
