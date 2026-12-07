import { useEffect, useState, type ReactNode } from 'react';
import { api, ApiError } from '../api/client';
import ProgressReport from './ProgressReport';
import './progress-dashboard.css';

type Counts = [number, number];

interface Site {
  sede_id: number;
  sede: string;
  presbiterio_id: number;
  presbiterio: string;
  presbiterio_codigo: string;
  personas: number;
  lideres: number;
  primera_persona: string | null;
  ultima_persona: string | null;
  ultimo_lider: string | null;
  dias_actividad: number;
  participa_hoy: number;
  digitadores_hoy: number;
  digitadores_semana: number;
  sin_geo: number;
  asignados: number;
  nunca: number;
  dni_duplicados: number;
  dias: Record<string, Counts>;
}

interface Dashboard {
  hoy: string;
  filas: Site[];
}

const number = new Intl.NumberFormat('es-PE');
const decimal = new Intl.NumberFormat('es-PE', { maximumFractionDigits: 1 });
const formatDate = new Intl.DateTimeFormat('es-PE', { timeZone: 'UTC', dateStyle: 'short' });
const dayMs = 86_400_000;
const sum = <T,>(rows: T[], get: (row: T) => number) => rows.reduce((total, row) => total + get(row), 0);
const dateLabel = (day: string | null) => day ? formatDate.format(new Date(day)) : '—';

function elapsed(today: string, day: string | null) {
  return day === null ? null : (Date.parse(today) - Date.parse(day)) / dayMs;
}

function status(days: number | null) {
  if (days === null) return 'No empieza';
  return days >= 14 ? 'Paralizada' : 'Registrando';
}

function Metric({ label, value, children }: { label: string; value: ReactNode; children?: ReactNode }) {
  return <div className="progress-metric"><span>{label}</span><strong>{value}</strong>{children}</div>;
}

function Table({ title, columns, rows }: { title: string; columns: string[]; rows: ReactNode[][] }) {
  return <section className="progress-panel">
    <h3>{title}</h3>
    {rows.length === 0 ? <p>Sin sedes para esta vista.</p> :
      <div className="report-scroll">
        <table className="adaptive-table progress-table" role="table" aria-label={title}>
          <thead role="rowgroup"><tr role="row">{columns.map((column) => <th key={column} role="columnheader" scope="col">{column}</th>)}</tr></thead>
          <tbody role="rowgroup">{rows.map((row, index) =>
            <tr key={index} role="row">{row.map((value, cell) =>
              <td key={columns[cell]} role="cell" data-column={columns[cell]}>{value ?? '—'}</td>)}</tr>)}</tbody>
        </table>
      </div>}
  </section>;
}

function Bars({ title, rows }: { title: string; rows: { label: string; counts: number[] }[] }) {
  const max = Math.max(1, ...rows.flatMap(({ counts }) => counts));
  return <section className="progress-panel">
    <h3>{title}</h3>
    {rows.length === 0 && <p>Sin sedes para esta vista.</p>}
    {rows.map(({ label, counts }, rowIndex) => <div className="progress-bars" key={rowIndex}>
      <strong>{label}</strong>
      {counts.map((value, index) => <div className={index === 1 ? 'progress-leader' : ''} key={index}>
        <span className="progress-track" aria-hidden="true"><span style={{ width: `${value / max * 100}%` }} /></span>
        <span>{number.format(value)}{counts.length > 1 && (index === 0 ? ' personas' : ' líderes GC')}</span>
      </div>)}
    </div>)}
  </section>;
}

function Trend({ title, dates, counts }: { title: string; dates: string[]; counts: Counts[] }) {
  const max = Math.max(1, ...counts.flat());
  return <section className="progress-panel">
    <h3>{title}</h3>
    <p className="progress-legend"><span>Personas</span><span>Líderes GC</span></p>
    <svg viewBox="0 0 440 155" aria-hidden="true">
      {[0, 1, 2, 3, 4].map((tick) => {
        const y = 125 - tick * 26;
        const value = Math.round(tick * max / 4);
        return <g key={tick}><line x1="43" x2="422" y1={y} y2={y} stroke="#dce5ed" />
          <text x="39" y={y + 3} textAnchor="end">{number.format(value)}</text></g>;
      })}
      {[0, 1].map((series) => <polyline key={series} className={series === 1 ? 'progress-line-leader' : ''}
        points={counts.map((values, index) => `${43 + index * 29},${125 - values[series] / max * 104}`).join(' ')} />)}
      {[0, 6, 13].map((index) => <text key={index} x={43 + index * 29} y="145" textAnchor="middle">{dateLabel(dates[index])}</text>)}
    </svg>
    <details><summary>Ver datos de la evolución</summary>
      <Table title={`Datos · ${title}`} columns={['Fecha', 'Personas', 'Líderes GC']}
        rows={dates.map((day, index) => [dateLabel(day), ...counts[index]])} />
    </details>
  </section>;
}

function DashboardContent({ data }: { data: Dashboard }) {
  const [presbytery, setPresbytery] = useState('');
  const [site, setSite] = useState('');
  const [rankBy, setRankBy] = useState('personas');
  const [openList, setOpenList] = useState<'pending' | 'inactive' | null>(null);

  const groups = Array.from(new Map(data.filas.map((row) => [row.presbiterio_id, row])).values());
  const sites = data.filas.filter((row) => !presbytery || String(row.presbiterio_id) === presbytery);
  const rows = sites.filter((row) => !site || String(row.sede_id) === site);
  const selectedGroups = groups.filter((group) => rows.some((row) => row.presbiterio_id === group.presbiterio_id));
  const rankedRows = rows.map((row) => ({
    row, personDays: elapsed(data.hoy, row.ultima_persona), leaderDays: elapsed(data.hoy, row.ultimo_lider),
  })).sort((first, second) => {
    const key = rankBy === 'lideres' ? 'leaderDays' : 'personDays';
    return (second[key] ?? Infinity) - (first[key] ?? Infinity) || first.row.sede.localeCompare(second.row.sede, 'es');
  });
  const unstarted = rankedRows.filter(({ personDays }) => personDays === null);
  const inactive = rankedRows.filter(({ personDays }) => personDays !== null && personDays >= 14);
  const started = rows.length - unstarted.length;
  const dates = Array.from({ length: 14 }, (_, index) =>
    new Date(Date.parse(data.hoy) - (13 - index) * dayMs).toISOString().slice(0, 10));
  const daily: Counts[] = dates.map((day) => [
    sum(rows, (row) => row.dias[day]?.[0] ?? 0), sum(rows, (row) => row.dias[day]?.[1] ?? 0),
  ]);
  const persons = sum(rows, (row) => row.personas);
  const leaders = sum(rows, (row) => row.lideres);
  let runningPersons = persons - sum(daily, (value) => value[0]);
  let runningLeaders = leaders - sum(daily, (value) => value[1]);
  const cumulative: Counts[] = daily.map(([people, leaderCount]) => [
    runningPersons += people, runningLeaders += leaderCount,
  ]);
  const previousWeek = sum(daily.slice(0, 7), (value) => value[0]);
  const thisWeek = sum(daily.slice(7), (value) => value[0]);
  const period = (start: number, end: number) => `${dateLabel(dates[start])} – ${dateLabel(dates[end])}`;

  return <>
    <p className="progress-date">Datos al {dateLabel(data.hoy)} · Hora de Lima</p>
    <div className="progress-filters">
      <label className="field">Presbiterio<select value={presbytery} onChange={(event) => {
        setPresbytery(event.target.value);
        setSite('');
        setOpenList(null);
      }}>
        <option value="">Todos</option>
        {groups.map((group) => <option key={group.presbiterio_id} value={group.presbiterio_id}>{group.presbiterio}</option>)}
      </select></label>
      <label className="field">Sede<select value={site} onChange={(event) => {
        setSite(event.target.value);
        setOpenList(null);
      }}>
        <option value="">Todas</option>
        {sites.map((row) => <option key={row.sede_id} value={row.sede_id}>{presbytery ? row.sede : `${row.sede} · ${row.presbiterio}`}</option>)}
      </select></label>
      <label className="field">Orden del ranking<select value={rankBy} onChange={(event) => setRankBy(event.target.value)}>
        <option value="personas">Inactividad de personas</option><option value="lideres">Inactividad de líderes</option>
      </select></label>
      <button className="btn soft" type="button" onClick={() => {
        setPresbytery('');
        setSite('');
        setRankBy('personas');
        setOpenList(null);
      }}>Restablecer filtros</button>
    </div>
    {rows.length === 0 && <p role="status">No hay sedes habilitadas para mostrar.</p>}
    <h3 className="progress-heading">Así vamos hoy</h3>
    <div className="progress-metrics">
      <Metric label="Personas registradas hoy" value={number.format(daily[13][0])} />
      <Metric label="Líderes GC registrados hoy" value={number.format(daily[13][1])} />
      <Metric label="Sedes participantes hoy" value={sum(rows, (row) => row.participa_hoy)}>
        <small>{groups.map((group) =>
          `${group.presbiterio_codigo} ${sum(rows.filter((row) => row.presbiterio_id === group.presbiterio_id), (row) => row.participa_hoy)}`
        ).join(' · ')}</small>
      </Metric>
      <Metric label="Digitadores activos hoy" value={sum(rows, (row) => row.digitadores_hoy)} />
    </div>
    <h3 className="progress-heading">Lo que hemos avanzado hasta hoy</h3>
    <div className="progress-metrics">
      <Metric label="Personas registradas" value={number.format(persons)} />
      <Metric label="Líderes GC registrados" value={number.format(leaders)}><small>Incluidos en el total de personas</small></Metric>
      <Metric label="Sedes registrando" value={started - inactive.length} />
      <Metric label="Sedes que no empiezan" value={unstarted.length}>
        <button type="button" className="btn soft" aria-expanded={openList === 'pending'}
          onClick={() => setOpenList(openList === 'pending' ? null : 'pending')}>Ver sedes que no empiezan</button>
      </Metric>
      <Metric label="Sedes paralizadas" value={inactive.length}>
        <button type="button" className="btn soft" aria-expanded={openList === 'inactive'}
          onClick={() => setOpenList(openList === 'inactive' ? null : 'inactive')}>Ver sedes paralizadas</button>
      </Metric>
      <Metric label="Participación de sedes" value={rows.length ? `${Math.round(started / rows.length * 100)}%` : '—'}>
        <small>{started} de {rows.length} sedes habilitadas iniciaron</small>
      </Metric>
    </div>
    {openList === 'pending' && <Table title="Listado de sedes que no empiezan" columns={['Presbiterio', 'Sede', 'Digitadores asignados']}
      rows={unstarted.map(({ row }) => [row.presbiterio, row.sede, row.asignados])} />}
    {openList === 'inactive' && <Table title="Listado de sedes paralizadas" columns={['Presbiterio', 'Sede', 'Personas', 'Líderes GC', 'Último registro', 'Días sin registrar']}
      rows={inactive.map(({ row, personDays }) => [row.presbiterio, row.sede, row.personas, row.lideres, dateLabel(row.ultima_persona), personDays])} />}
    <h3 className="progress-heading">¿Cómo van nuestras sedes?</h3>
    <Table title="Ranking de inactividad por presbiterio y sede"
      columns={['Posición', 'Presbiterio', 'Sede', 'Última persona', 'Días personas', 'Estado', 'Último líder GC', 'Días líderes']}
      rows={rankedRows.map(({ row, personDays, leaderDays }, index) => [
        index + 1, row.presbiterio, row.sede, dateLabel(row.ultima_persona), personDays,
        status(personDays), dateLabel(row.ultimo_lider), leaderDays,
      ])} />
    <section className="progress-panel">
      <h3>Personas y líderes GC por presbiterio y sede</h3>
      {selectedGroups.map((group) => {
        const groupRows = rows.filter((row) => row.presbiterio_id === group.presbiterio_id);
        return <details open key={group.presbiterio_id}>
          <summary>{group.presbiterio} · {number.format(sum(groupRows, (row) => row.personas))} personas · {number.format(sum(groupRows, (row) => row.lideres))} líderes GC</summary>
          <Table title={group.presbiterio} columns={['Sede', 'Personas', 'Líderes GC', 'Último registro']}
            rows={groupRows.map((row) => [row.sede, row.personas, row.lideres, dateLabel(row.ultima_persona)])} />
        </details>;
      })}
    </section>
    <Table title="Continuidad del registro en cada sede"
      columns={['Presbiterio', 'Sede', 'Primer registro', 'Días con actividad', 'Promedio diario (14 días)', 'Últimos 7 días']}
      rows={rows.map((row) => [row.presbiterio, row.sede, dateLabel(row.primera_persona), row.dias_actividad,
        decimal.format(sum(dates, (day) => row.dias[day]?.[0] ?? 0) / 14), sum(dates.slice(7), (day) => row.dias[day]?.[0] ?? 0),
      ])} />
    <Table title="Actividad de digitadores por sede"
      columns={['Presbiterio', 'Sede', 'Asignados', 'Activos hoy', 'Activos 7 días', 'Nunca registraron', 'Personas', 'Líderes GC']}
      rows={rows.map((row) => [row.presbiterio, row.sede, row.asignados, row.digitadores_hoy, row.digitadores_semana,
        row.nunca, row.personas, row.lideres])} />
    <Table title="Control de calidad de información"
      columns={['Presbiterio', 'Sede', 'Bases de DNI repetidas', 'Personas sin geolocalización en alguna captura']}
      rows={rows.map((row) => [row.presbiterio, row.sede, row.dni_duplicados, row.sin_geo])} />
    <Table title="Estado de registro por sede" columns={['Presbiterio', 'Sede', 'Estado según actividad']}
      rows={rows.map((row) => [row.presbiterio, row.sede, status(elapsed(data.hoy, row.ultima_persona))])} />
    <section className="progress-panel">
      <h3>Sedes que necesitan seguimiento</h3>
      <p>{unstarted.length} sedes aún por iniciar · {inactive.length} sedes con 14 días o más sin registrar personas.</p>
    </section>
    <h3 className="progress-heading">Cómo ha evolucionado el registro</h3>
    <div className="progress-charts">
      <Bars title="Registros por presbiterio" rows={selectedGroups.map((group) => {
        const groupRows = rows.filter((row) => row.presbiterio_id === group.presbiterio_id);
        return { label: group.presbiterio, counts: [sum(groupRows, (row) => row.personas), sum(groupRows, (row) => row.lideres)] };
      })} />
      <Trend title="Evolución diaria · últimos 14 días" dates={dates} counts={daily} />
      <Trend title="Evolución acumulada" dates={dates} counts={cumulative} />
      <div>
        <Bars title="Comparativo de semanas móviles · personas"
          rows={[{ label: period(0, 6), counts: [previousWeek] }, { label: period(7, 13), counts: [thisWeek] }]} />
        <p>Variación semanal {previousWeek ? `${decimal.format((thisWeek - previousWeek) / previousWeek * 100)}%` : 'sin base de comparación'}</p>
      </div>
      <Bars title="Ranking por personas registradas"
        rows={[...rows].sort((a, b) => b.personas - a.personas).map((row) => ({
          label: `${row.sede} · ${row.presbiterio}`, counts: [row.personas],
        }))} />
    </div>
  </>;
}

export default function ProgressDashboard() {
  const [data, setData] = useState<Dashboard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    void api.get<Dashboard>('/reportes/resumen-avance')
      .then((result) => { if (active) setData(result); })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof ApiError ? cause.message : 'No se pudo cargar el resumen.');
      });
    return () => { active = false; };
  }, [attempt]);

  return <section className="card progress-dashboard" aria-labelledby="resumen-avance">
    <h2 id="resumen-avance">Resumen de Avance</h2>
    {data === null && error === null && <p role="status">Cargando resumen de avance…</p>}
    {error !== null && <div><p role="alert">{error}</p><button type="button" className="btn soft" onClick={() => {
      setError(null);
      setAttempt((value) => value + 1);
    }}>Reintentar</button></div>}
    {data !== null && <DashboardContent data={data} />}
    <details><summary>Consultar altas y correcciones</summary><ProgressReport /></details>
  </section>;
}
