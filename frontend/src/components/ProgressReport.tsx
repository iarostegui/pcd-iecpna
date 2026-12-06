import { dateRangeError } from '../lib/dates';
import { useState, type FormEvent } from 'react';
import { api, ApiError } from '../api/client';

interface ProgressRow {
  presbiterio: string;
  sede: string;
  sede_id: number;
  altas_persona: number;
  altas_gc: number;
  correcciones: number;
  ultima_alta: string | null;
  ultimo_digitador: string | null;
  ultima_correccion: string | null;
  ultimo_editor: string | null;
}

export default function ProgressReport() {
  const [rows, setRows] = useState<ProgressRow[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function load(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const query = new URLSearchParams();
    const data = new FormData(event.currentTarget);
    const rangeError = dateRangeError(data);
    if (rangeError) {
      setError(rangeError);
      return;
    }
    data.forEach((value, key) => {
      if (typeof value === 'string' && value !== '') query.set(key, value);
    });
    setBusy(true);
    setError(null);
    setRows(null);
    try {
      const result = await api.get<{ filas: ProgressRow[] }>(`/reportes/avance?${query}`);
      setRows(result.filas);
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : 'No se pudo cargar el informe.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card" aria-labelledby="avance">
      <h2 id="avance">Avance por presbiterio y sede</h2>
      <form onSubmit={(event) => void load(event)}>
        <fieldset disabled={busy}>
          <legend>Filtros opcionales</legend>
          <div className="capture-grid filters-grid">
            <label className="field">ID de presbiterio<input name="presbiterio_id" type="number" min="1" /></label>
            <label className="field">ID de sede<input name="sede_id" type="number" min="1" /></label>
            <label className="field">ID de actor<input name="digitador_id" type="number" min="1" /></label>
            <label className="field">Desde<input name="desde" type="date" /></label>
            <label className="field">Hasta<input name="hasta" type="date" /></label>
            <button className="btn soft" type="submit">Consultar avance</button>
          </div>
        </fieldset>
      </form>
      {busy && <p role="status">Cargando avance…</p>}
      {error !== null && <p className="notice warn" role="alert">{error}</p>}
      {rows?.length === 0 && <p>Sin movimientos para los filtros seleccionados.</p>}
      {rows !== null && rows.length > 0 && (
        <div className="report-scroll">
          <table role="table" className="adaptive-table">
            <caption>Altas y correcciones por sede · Horas UTC</caption>
            <thead role="rowgroup"><tr role="row">
              <th scope="col" role="columnheader">Presbiterio</th><th scope="col" role="columnheader">Sede</th><th scope="col" role="columnheader">Persona</th>
              <th scope="col" role="columnheader">Líder GC</th><th scope="col" role="columnheader">Correcciones</th>
              <th scope="col" role="columnheader">Última alta</th><th scope="col" role="columnheader">Último digitador</th>
              <th scope="col" role="columnheader">Última corrección</th><th scope="col" role="columnheader">Último editor</th>
            </tr></thead>
            <tbody role="rowgroup">{rows.map((row) => (
              <tr role="row" key={row.sede_id}>
                <td role="cell" data-column="Presbiterio">{row.presbiterio}</td><th role="rowheader" scope="row" data-column="Sede">{row.sede}</th>
                <td role="cell" data-column="Persona">{row.altas_persona}</td><td role="cell" data-column="Líder GC">{row.altas_gc}</td><td role="cell" data-column="Correcciones">{row.correcciones}</td>
                <td role="cell" data-column="Última alta">{row.ultima_alta ?? '—'}</td><td role="cell" data-column="Último digitador">{row.ultimo_digitador ?? '—'}</td>
                <td role="cell" data-column="Última corrección">{row.ultima_correccion ?? '—'}</td><td role="cell" data-column="Último editor">{row.ultimo_editor ?? '—'}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </section>
  );
}
