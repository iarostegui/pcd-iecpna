import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, api } from '../api/client';
import type { AuthMe } from '../api/types';

type Field =
  | 'tipo_documento' | 'numero_documento' | 'nombres' | 'apellido_paterno'
  | 'apellido_materno' | 'fecha_nacimiento' | 'sexo_codigo' | 'estado_civil_codigo'
  | 'telefono' | 'correo' | 'direccion'
  | 'condicion_codigo' | 'fecha_condicion'
  | 'observaciones'
  | 'ubigeo_dpto_codigo' | 'ubigeo_prov_codigo' | 'ubigeo_dist_codigo'
  | 'conyuge_tipo_documento' | 'conyuge_numero_documento' | 'conyuge_nombres_apellidos'
  | 'descripcion'
  | 'fecha_desde' | 'otra_descripcion' | 'otra_fecha_desde';

type RecordForm = Record<Field, string>;

const EMPTY: RecordForm = {
  tipo_documento: '', numero_documento: '', nombres: '', apellido_paterno: '',
  apellido_materno: '', fecha_nacimiento: '', sexo_codigo: '', estado_civil_codigo: '',
  telefono: '', correo: '', direccion: '',
  condicion_codigo: '', fecha_condicion: '',
  observaciones: '',
  ubigeo_dpto_codigo: '', ubigeo_prov_codigo: '', ubigeo_dist_codigo: '',
  conyuge_tipo_documento: '', conyuge_numero_documento: '', conyuge_nombres_apellidos: '',
  descripcion: '',
  fecha_desde: '', otra_descripcion: '', otra_fecha_desde: '',
};
type DniMatch = { ficha_id: number; numero_documento: string; nombres: string | null;
  apellido_paterno: string | null; apellido_materno: string | null; created_at: string; digitador: string };
type DniMatches = { local: DniMatch[]; otra_sede: boolean };

type Ubigeo = { codigo: string; nombre: string; padre_codigo: string | null; tipo: string };
type Catalogo = { categoria: string; codigo: string; etiqueta: string; orden: number };
type SaveResult = { ficha_id: number; persona_id: number; persona_reutilizada: boolean; advertencias?: string[] };
type PersonaPage = { pagina: number; tamano: number; total: number; items: Array<{
  id: number; ficha_id: number; nombres: string | null; apellido_paterno: string | null;
  apellido_materno: string | null; presbiterio_id: number;
}> };

const groups: { title: string; fields: { key: Field; label: string; type?: string }[] }[] = [
  { title: '1. Datos personales', fields: [
    { key: 'tipo_documento', label: 'Tipo de documento' },
    { key: 'numero_documento', label: 'Número de documento (conservar ceros)' },
    { key: 'nombres', label: 'Nombres' },
    { key: 'apellido_paterno', label: 'Apellido paterno' },
    { key: 'apellido_materno', label: 'Apellido materno' },
    { key: 'fecha_nacimiento', label: 'Fecha de nacimiento', type: 'date' },
    { key: 'sexo_codigo', label: 'Sexo (código de ficha)' },
    { key: 'estado_civil_codigo', label: 'Estado civil (código de ficha)' },
  ] },
  { title: '2. Contacto y dirección', fields: [
    { key: 'telefono', label: 'Teléfono' }, { key: 'correo', label: 'Correo electrónico', type: 'email' },
    { key: 'direccion', label: 'Dirección' },
  ] },
  { title: '3. Datos de la iglesia', fields: [
    { key: 'condicion_codigo', label: 'Condición (código)' },
    { key: 'fecha_condicion', label: 'Fecha de condición', type: 'date' },
  ] },
  { title: '4. Cónyuge — sección opcional', fields: [
    { key: 'conyuge_tipo_documento', label: 'Tipo documento del cónyuge' },
    { key: 'conyuge_numero_documento', label: 'Número documento del cónyuge' },
    { key: 'conyuge_nombres_apellidos', label: 'Nombres y apellidos' },
  ] },
  { title: '5. Responsabilidad en la iglesia — sección opcional', fields: [
    { key: 'descripcion', label: 'Descripción de responsabilidad' },
    { key: 'fecha_desde', label: 'Desde', type: 'date' },
    { key: 'otra_descripcion', label: 'Otra responsabilidad' },
    { key: 'otra_fecha_desde', label: 'Desde (otra)', type: 'date' },
  ] },
  { title: '6. Observaciones', fields: [
    { key: 'observaciones', label: 'Observaciones' },
  ] },
];

const requiredFields = new Set<Field>([
  'tipo_documento', 'numero_documento', 'nombres', 'apellido_paterno', 'apellido_materno', 'telefono',
]);

const uppercaseFields = new Set<Field>([
  'numero_documento', 'nombres', 'apellido_paterno', 'apellido_materno', 'direccion',
  'observaciones', 'conyuge_numero_documento',
  'conyuge_nombres_apellidos',
  'descripcion', 'otra_descripcion',
]);

function key(): string {
  return typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() :
    `persona-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export default function PersonaCapture({ auth, onSaved, onSaving, onOpenFicha }: { auth: AuthMe; onOpenFicha?: (id: number) => void; onSaved?: (message: string) => void; onSaving?: (saving: boolean) => void }) {
  const presbiterio = auth.presbiterio_nombre?.trim().toLocaleUpperCase('es-PE');
  const department = presbiterio === 'LIMA' ? '15' : presbiterio === 'LA LIBERTAD' ? '13' : '';
  const [form, setForm] = useState<RecordForm>({ ...EMPTY, ubigeo_dpto_codigo: department });
  const [matches, setMatches] = useState<DniMatches | null>(null);
  const [lookupError, setLookupError] = useState(false);
  const [startNew, setStartNew] = useState(false);
  const [lookupAttempt, setLookupAttempt] = useState(0);
  const dni = form.tipo_documento === 'DNI' && /^[0-9]{8}$/.test(form.numero_documento) ? form.numero_documento : null;

  useEffect(() => {
    if (!dni) return;
    let active = true;
    const delay = window.setTimeout(() => {
      void api.post<DniMatches>('/personas/coincidencias-dni', { numero_documento: dni })
        .then(result => { if (active) setMatches(result); })
        .catch(() => { if (active) setLookupError(true); });
    }, 200);
    return () => { active = false; window.clearTimeout(delay); };
  }, [dni, lookupAttempt]);
  const [bools, setBools] = useState({ es_lider_gc_intencion: false, es_pastor_sede: false, es_presbitero: false, tiene_responsabilidad: false });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<SaveResult | null>(null);
  const [ubigeos, setUbigeos] = useState<Ubigeo[]>([]);
  const [catalogos, setCatalogos] = useState<Catalogo[]>([]);
  const [provincias, setProvincias] = useState<Ubigeo[]>([]);
  const [distritos, setDistritos] = useState<Ubigeo[]>([]);
  const [recent, setRecent] = useState<PersonaPage | null>(null);
  const idem = useRef<string | null>(null);

  const loadRecent = useCallback(async () => {
    try { setRecent(await api.get<PersonaPage>('/personas?pagina=1&tamano=10')); }
    catch { /* solo complementario, la captura sigue disponible */ }
  }, []);

  useEffect(() => {
    void api.get<Ubigeo[]>('/ubigeos?tipo=DEPARTAMENTO').then(setUbigeos).catch(() => setUbigeos([]));
    void api.get<Catalogo[]>('/catalogos').then(setCatalogos).catch(() => setCatalogos([]));
    void loadRecent();
  }, [loadRecent]);

  useEffect(() => {
    if (!form.ubigeo_dpto_codigo) { setProvincias([]); return; }
    void api.get<Ubigeo[]>(`/ubigeos?tipo=PROVINCIA&padre_codigo=${form.ubigeo_dpto_codigo}`)
      .then(setProvincias).catch(() => setProvincias([]));
  }, [form.ubigeo_dpto_codigo]);

  useEffect(() => {
    if (!form.ubigeo_prov_codigo) { setDistritos([]); return; }
    void api.get<Ubigeo[]>(`/ubigeos?tipo=DISTRITO&padre_codigo=${form.ubigeo_prov_codigo}`)
      .then(setDistritos).catch(() => setDistritos([]));
  }, [form.ubigeo_prov_codigo]);

  function change(field: Field, value: string): void {
    if (field === 'tipo_documento' || field === 'numero_documento') {
      setMatches(null);
      setLookupError(false);
      setStartNew(false);
    }
    setForm(current => ({
      ...current, [field]: uppercaseFields.has(field) ? value.toLocaleUpperCase('es-PE') : value,
      ...(field === 'ubigeo_dpto_codigo' ? { ubigeo_prov_codigo: '', ubigeo_dist_codigo: '' } : {}),
      ...(field === 'ubigeo_prov_codigo' ? { ubigeo_dist_codigo: '' } : {}),
    }));
    // Tras alta exitosa, solo «Nueva captura» habilita otro registro.
    // Cambiar un campo no debe crear una segunda ficha accidental.
    idem.current = null;
  }

  function indicator(field: keyof typeof bools, label: string) {
    return (
      <label className="capture-check">
        <input type="checkbox" checked={bools[field]}
          onChange={e => { setBools(old => ({ ...old, [field]: e.target.checked })); idem.current = null; }} />
        {label}
      </label>
    );
  }

  function buildPayload(): Record<string, unknown> {
    const payload: Record<string, unknown> = {};
    for (const [name, value] of Object.entries(form)) {
      if (value === '' || name.startsWith('conyuge_') || [
        'descripcion', 'fecha_desde',
        'otra_descripcion', 'otra_fecha_desde',
      ].includes(name)) continue;
      payload[name] = value;
    }
    payload.es_lider_gc_intencion = bools.es_lider_gc_intencion;
    const conyuge = {
      tipo_documento: form.conyuge_tipo_documento || undefined,
      numero_documento: form.conyuge_numero_documento || undefined,
      nombres_apellidos: form.conyuge_nombres_apellidos || undefined,
    };
    if (Object.values(conyuge).some(Boolean)) payload.conyuge = conyuge;
    const responsabilidades = {
      es_pastor_sede: bools.es_pastor_sede,
      es_presbitero: bools.es_presbitero,
      tiene_responsabilidad: bools.tiene_responsabilidad, descripcion: form.descripcion || undefined,
      fecha_desde: form.fecha_desde || undefined, otra_descripcion: form.otra_descripcion || undefined,
      otra_fecha_desde: form.otra_fecha_desde || undefined,
    };
    if (Object.values(responsabilidades).some(v => v === true || (typeof v === 'string' && v !== ''))) {
      payload.responsabilidades = responsabilidades;
    }
    return payload;
  }

  async function save(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    if (busy || saved || auth.perfil === 'REPORTES') return;
    if (form.tipo_documento === 'DNI') {
      if (!dni) { setError('El DNI debe tener ocho dígitos.'); return; }
      if (!matches) { setError('Completa la verificación del DNI antes de guardar.'); return; }
      if (matches.local.length > 0 && !startNew) { setError('Selecciona qué hacer con la coincidencia de DNI.'); return; }
    }
    if (onSaved && !window.confirm('¿Confirmas que deseas guardar esta ficha?')) return;
    onSaving?.(true);
    setBusy(true);
    setError(null);
    try {
      idem.current ??= key();
      const path = form.tipo_documento === 'DNI' ? '/personas/registro' : '/personas';
      const response = await api.post<SaveResult>(path, buildPayload(), { 'Idempotency-Key': idem.current });
      idem.current = null;
      if (onSaved) {
        const identity = response.persona_reutilizada ? 'Se reutilizó la identidad existente.' : 'Nueva Persona.';
        onSaved([`Ficha #${response.ficha_id} registrada. Persona #${response.persona_id}.`, identity, ...response.advertencias ?? []].join(' '));
        return;
      }
      setSaved(response);
      await loadRecent();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'No fue posible guardar la ficha.');
    } finally {
      onSaving?.(false);
      setBusy(false);
    }
  }

  function reset(): void {
    setForm({ ...EMPTY, ubigeo_dpto_codigo: department }); setBools({ es_lider_gc_intencion: false, es_pastor_sede: false, es_presbitero: false, tiene_responsabilidad: false });
    setMatches(null); setLookupError(false); setStartNew(false); setError(null); setSaved(null); idem.current = null;
  }

  return (
    <section className="card" aria-labelledby="i02-capture-title">
      <h2 id="i02-capture-title">I02 · Captura de Persona y ficha</h2>
      <p className="muted">Ingresa los datos de la persona.</p>



      <form onSubmit={e => void save(e)} className="capture-form" onInvalid={event => {
        if ((event.target as HTMLInputElement).validity.valueMissing) setError('Completa los campos obligatorios marcados con *.');
      }}>
        <p>Los campos marcados con * son obligatorios.</p>
        {groups.map(group => (
          <fieldset key={group.title} className="capture-group">
            <legend>{group.title}</legend>
            <div className="capture-grid">
              {group.title.startsWith('5.') && <div className="stack">
                {indicator('es_pastor_sede', 'Pastor de Sede')}
                {indicator('es_lider_gc_intencion', 'Líder de Grupo Crecer')}
                {indicator('es_presbitero', 'Es presbítero')}
              </div>}
              {group.fields.map(field => (
                <div key={field.key}>
                  {field.key === 'descripcion' && indicator('tiene_responsabilidad', 'Tiene responsabilidad')}
                  <label>
                    <span>{field.label}{requiredFields.has(field.key) && <span className="required-mark" aria-hidden="true" />}</span>
                    {field.key === 'tipo_documento' || field.key === 'conyuge_tipo_documento' ? (
                      <select required={requiredFields.has(field.key)} value={form[field.key]} onChange={e => change(field.key, e.target.value)}>
                        <option value="">{field.key === 'tipo_documento' ? 'Selecciona el tipo' : 'Sin documento'}</option>
                        <option value="DNI">DNI</option><option value="CE">C.E.</option><option value="OTRO">OTRO</option>
                      </select>
                    ) : (['sexo_codigo', 'estado_civil_codigo', 'condicion_codigo'] as Field[]).includes(field.key) ? (
                      <select value={form[field.key]} onChange={e => change(field.key, e.target.value)}>
                        <option value="">Sin especificar</option>
                        {catalogos.filter(item => item.categoria === ({
                          sexo_codigo: 'SEXO', estado_civil_codigo: 'ESTADO_CIVIL',
                          condicion_codigo: 'CONDICION',
                        } as Record<string, string>)[field.key]).map(item => (
                          <option key={item.codigo} value={item.codigo}>{item.etiqueta}</option>
                        ))}
                      </select>
                    ) : (
                      <input required={requiredFields.has(field.key)} type={field.type ?? 'text'} value={form[field.key]}
                        onChange={e => change(field.key, e.target.value)} />
                    )}
                  </label>
                  {field.key === 'numero_documento' && dni && (
                    <div className="stack" aria-live="polite">
                      {lookupError ? <p role="alert">No se pudo verificar el DNI. <button className="btn soft" type="button"
                        onClick={() => { setLookupError(false); setLookupAttempt(attempt => attempt + 1); }}>Reintentar</button></p>
                        : !matches && <p>Verificando DNI…</p>}
                      {matches?.otra_sede && <p className="notice info">Este DNI también figura en otra sede.</p>}
                      {matches && matches.local.length > 0 && <>
                        <p>Hay fichas con este DNI en tu sede.</p>
                        <ul>{matches.local.map(match => <li key={match.ficha_id}>
                          {match.numero_documento} · {[match.nombres, match.apellido_paterno, match.apellido_materno].filter(Boolean).join(' ')}
                          <br />{match.created_at} · {match.digitador}
                          {onOpenFicha && <button className="btn soft" type="button"
                            onClick={() => onOpenFicha(match.ficha_id)}>Abrir ficha #{match.ficha_id}</button>}
                        </li>)}</ul>
                        <button className="btn soft" type="button" aria-pressed={startNew}
                          onClick={() => { setStartNew(true); setError(null); }}>
                          Registrar nueva ficha
                        </button>
                        {startNew && <p>El sistema asignará un sufijo al DNI al guardar.</p>}
                      </>}
                    </div>
                  )}
                </div>
              ))}
              {group.title.startsWith('2.') && (
                <>
                  {ubigeos.length === 0 && <p className="muted">Catálogo geográfico aún no cargado. Deja la ubicación sin seleccionar.</p>}
                  {([
                    ['ubigeo_dpto_codigo', 'Departamento', ubigeos],
                    ['ubigeo_prov_codigo', 'Provincia', provincias],
                    ['ubigeo_dist_codigo', 'Distrito', distritos],
                  ] as const).map(([field, label, values]) => (
                    <label key={field}>{label}
                      <select value={form[field]} onChange={e => change(field, e.target.value)}>
                        <option value="">Sin especificar</option>
                        {values.map(value => <option key={value.codigo} value={value.codigo}>{value.nombre}</option>)}
                      </select>
                    </label>
                  ))}
                </>
              )}
            </div>
          </fieldset>
        ))}

        {error && <p role="alert" className="notice warn">{error}</p>}
        {saved && <p className="muted">Para evitar registros duplicados, pulsa «Nueva captura» antes de registrar otra ficha.</p>}
        {saved && <p role="status" className="notice info">
          Ficha #{saved.ficha_id} registrada. Persona #{saved.persona_id}.
          {saved.persona_reutilizada ? ' Se reutilizó la identidad existente.' : ' Nueva Persona.'}
          {saved.advertencias?.length ? ` ${saved.advertencias.join(' ')}` : ''}
        </p>}
        <div className="row">
          <button className="btn primary" type="submit" disabled={busy || Boolean(saved) || auth.sede_id === null || auth.perfil === 'REPORTES'}>{busy ? 'Guardando…' : saved ? 'Ficha registrada' : 'Registrar ficha'}</button>
          {!onSaved && <button className="btn soft" type="button" onClick={reset} disabled={busy}>Nueva captura</button>}
        </div>
      </form>
      {recent && <aside className="capture-recent">
        <h3>Últimas fichas registradas</h3>
        <p className="muted">Consulta autorizada sin restricción territorial; la edición se implementa en I04.</p>
        {recent.items.length === 0 ? <p>Aún no hay fichas.</p> : <ul>
          {recent.items.map(row => <li key={row.ficha_id}>
            Ficha #{row.ficha_id} · Persona #{row.id} · {[row.nombres, row.apellido_paterno, row.apellido_materno].filter(Boolean).join(' ') || 'Sin nombre'}
          </li>)}
        </ul>}
      </aside>}
    </section>
  );
}
