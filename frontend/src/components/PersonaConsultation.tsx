import { useState, type FormEvent } from 'react';
import { api, ApiError } from '../api/client';

interface Item {
  ficha_id: number;
  nombres: string;
  apellido_paterno: string;
  apellido_materno: string;
  presbiterio_id: number;
  sede_id: number;
  created_by: number;
}

interface Page {
  pagina: number;
  tamano: number;
  total: number;
  items: Item[];
}

interface Detail {
  ficha_id: number;
  version: number;
  fecha_papel: string | null;
  observaciones: string | null;
}

export default function PersonaConsultation() {
  const [page, setPage] = useState<Page | null>(null);
  const [filters, setFilters] = useState('');
  const [detail, setDetail] = useState<Detail | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function load(nextPage: number, query: string) {
    const params = new URLSearchParams(query);
    params.set('pagina', String(nextPage));
    setBusy(true);
    setError(null);
    setDetail(null);
    try {
      setPage(await api.get<Page>(`/personas?${params}`));
      setFilters(query);
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : 'No se pudo consultar las fichas.');
    } finally {
      setBusy(false);
    }
  }

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const query = new URLSearchParams();
    new FormData(event.currentTarget).forEach((value, key) => {
      if (typeof value === 'string' && value !== '') query.set(key, value);
    });
    void load(1, query.toString());
  }

  async function openDetail(id: number) {
    setBusy(true);
    setError(null);
    setDetail(null);
    try {
      setDetail(await api.get<Detail>(`/fichas/${id}`));
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : 'No se pudo abrir la ficha.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card" aria-labelledby="consulta-personas">
      <h2 id="consulta-personas">Consulta de fichas Persona</h2>
      <form onSubmit={search}>
        <fieldset disabled={busy}>
          <legend>Filtros opcionales</legend>
          <div className="row wrap">
            <label className="field">ID de presbiterio<input name="presbiterio_id" type="number" min="1" /></label>
            <label className="field">ID de sede<input name="sede_id" type="number" min="1" /></label>
            <label className="field">ID de digitador<input name="digitador_id" type="number" min="1" /></label>
            <label className="field">Registro desde<input name="desde" type="date" /></label>
            <label className="field">Registro hasta<input name="hasta" type="date" /></label>
            <button className="btn soft" type="submit">Consultar</button>
          </div>
        </fieldset>
      </form>
      {busy && <p role="status">Cargando consulta…</p>}
      {error !== null && <p className="notice warn" role="alert">{error}</p>}
      {page !== null && (
        <>
          <p>{page.total} fichas · Página {page.pagina}</p>
          <ul>
            {page.items.map((item) => (
              <li key={item.ficha_id}>
                {[item.nombres, item.apellido_paterno, item.apellido_materno].filter(Boolean).join(' ')}
                {' · Presbiterio '}{item.presbiterio_id}{' · Sede '}{item.sede_id}{' · Digitador '}{item.created_by}{' '}
                <button type="button" disabled={busy} onClick={() => void openDetail(item.ficha_id)}>
                  Ver ficha {item.ficha_id}
                </button>
              </li>
            ))}
          </ul>
          <div className="row">
            <button className="btn ghost" type="button" disabled={busy || page.pagina === 1}
              onClick={() => void load(page.pagina - 1, filters)}>Anterior</button>
            <button className="btn ghost" type="button" disabled={busy || page.pagina * page.tamano >= page.total}
              onClick={() => void load(page.pagina + 1, filters)}>Siguiente</button>
          </div>
        </>
      )}
      {detail !== null && (
        <section aria-label={`Detalle ficha ${detail.ficha_id}`}>
          <h3>Ficha {detail.ficha_id}</h3>
          <dl className="facts">
            <div><dt>Versión</dt><dd>{detail.version}</dd></div>
            <div><dt>Fecha en papel</dt><dd>{detail.fecha_papel ?? 'Sin registrar'}</dd></div>
            <div><dt>Observaciones</dt><dd>{detail.observaciones ?? 'Sin registrar'}</dd></div>
          </dl>
        </section>
      )}
    </section>
  );
}
