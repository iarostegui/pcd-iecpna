import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, api } from '../api/client';
import type { AuthMe } from '../api/types';

type Field =
  | 'tipo_documento' | 'numero_documento' | 'nombres' | 'apellido_paterno'
  | 'apellido_materno' | 'fecha_nacimiento' | 'sexo_codigo' | 'estado_civil_codigo'
  | 'telefono' | 'correo' | 'direccion'
  | 'condicion_codigo' | 'fecha_condicion' | 'numero_ficha' | 'fecha_papel'
  | 'responsable_papel' | 'observaciones'
  | 'ubigeo_dpto_codigo' | 'ubigeo_prov_codigo' | 'ubigeo_dist_codigo'
  | 'conyuge_tipo_documento' | 'conyuge_numero_documento' | 'conyuge_nombres_apellidos'
  | 'nombre_sede_pastoreada' | 'region_presbitero' | 'descripcion'
  | 'fecha_desde' | 'otra_descripcion' | 'otra_fecha_desde';

type RecordForm = Record<Field, string>;

const EMPTY: RecordForm = {
  tipo_documento: '', numero_documento: '', nombres: '', apellido_paterno: '',
  apellido_materno: '', fecha_nacimiento: '', sexo_codigo: '', estado_civil_codigo: '',
  telefono: '', correo: '', direccion: '',
  condicion_codigo: '', fecha_condicion: '', numero_ficha: '', fecha_papel: '',
  responsable_papel: '', observaciones: '',
  ubigeo_dpto_codigo: '', ubigeo_prov_codigo: '', ubigeo_dist_codigo: '',
  conyuge_tipo_documento: '', conyuge_numero_documento: '', conyuge_nombres_apellidos: '',
  nombre_sede_pastoreada: '', region_presbitero: '', descripcion: '',
  fecha_desde: '', otra_descripcion: '', otra_fecha_desde: '',
};
type Ubigeo = { codigo: string; nombre: string; padre_codigo: string | null; tipo: string };
type Catalogo = { categoria: string; codigo: string; etiqueta: string; orden: number };
type SaveResult = { ficha_id: number; persona_id: number; persona_reutilizada: boolean; advertencias?: string[] };
type PersonaPage = { pagina: number; tamano: number; total: number; items: Array<{
  id: number; ficha_id: number; nombres: string | null; apellido_paterno: string | null;
  apellido_materno: string | null; presbiterio_id: number;
}> };

const groups: { title: string; fields: { key: Field; label: string; type?: string }[] }[] = [
  { title: '1. Datos personales', fields: [
    { key: 'numero_ficha', label: 'Número de ficha (opcional)' },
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
    { key: 'nombre_sede_pastoreada', label: 'Sede pastoreada' },
    { key: 'region_presbitero', label: 'Región del presbítero' },
    { key: 'descripcion', label: 'Descripción de responsabilidad' },
    { key: 'fecha_desde', label: 'Desde', type: 'date' },
    { key: 'otra_descripcion', label: 'Otra responsabilidad' },
    { key: 'otra_fecha_desde', label: 'Desde (otra)', type: 'date' },
  ] },
  { title: '6. Observaciones', fields: [
    { key: 'observaciones', label: 'Observaciones' },
    { key: 'fecha_papel', label: 'Fecha de papel', type: 'date' },
    { key: 'responsable_papel', label: 'Responsable en papel' },
  ] },
];

const requiredFields = new Set<Field>([
  'tipo_documento', 'numero_documento', 'nombres', 'apellido_paterno', 'apellido_materno', 'telefono',
]);

const uppercaseFields = new Set<Field>([
  'numero_documento', 'nombres', 'apellido_paterno', 'apellido_materno', 'direccion',
  'numero_ficha', 'responsable_papel', 'observaciones', 'conyuge_numero_documento',
  'conyuge_nombres_apellidos', 'nombre_sede_pastoreada', 'region_presbitero',
  'descripcion', 'otra_descripcion',
]);

function key(): string {
  return typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() :
    `persona-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export default function PersonaCapture({ auth, onSaved, onSaving }: { auth: AuthMe; onSaved?: (message: string) => void; onSaving?: (saving: boolean) => void }) {
  const [form, setForm] = useState<RecordForm>({ ...EMPTY });
  const [bools, setBools] = useState({ es_lider_gc_intencion: false, es_pastor_sede: false, es_presbitero: false, tiene_responsabilidad: false });
  const [busy, setBusy] = useState(false);
  const [control, setControl] = useState({ ficha_completa: false, falta_informacion: false, persona_validada: false });
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<SaveResult | null>(null);
  const [personaAnexar, setPersonaAnexar] = useState('');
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
        'nombre_sede_pastoreada', 'region_presbitero', 'descripcion', 'fecha_desde',
        'otra_descripcion', 'otra_fecha_desde',
      ].includes(name)) continue;
      payload[name] = value;
    }
    payload.es_lider_gc_intencion = bools.es_lider_gc_intencion;
    if (Object.values(control).some(Boolean)) payload.control_papel = JSON.stringify(control);
    const conyuge = {
      tipo_documento: form.conyuge_tipo_documento || undefined,
      numero_documento: form.conyuge_numero_documento || undefined,
      nombres_apellidos: form.conyuge_nombres_apellidos || undefined,
    };
    if (Object.values(conyuge).some(Boolean)) payload.conyuge = conyuge;
    const responsabilidades = {
      es_pastor_sede: bools.es_pastor_sede, nombre_sede_pastoreada: form.nombre_sede_pastoreada || undefined,
      es_presbitero: bools.es_presbitero, region_presbitero: form.region_presbitero || undefined,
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
    if (onSaved && !window.confirm('¿Confirmas que deseas guardar esta ficha?')) return;
    onSaving?.(true);
    setBusy(true);
    setError(null);
    try {
      const id = personaAnexar.trim();
      if (id && (!/^\d+$/.test(id) || Number(id) <= 0)) {
        setError('El ID de Persona existente debe ser numérico.'); return;
      }
      idem.current ??= key();
      const path = id ? `/personas/${id}/fichas` : '/personas';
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
    setForm({ ...EMPTY }); setBools({ es_lider_gc_intencion: false, es_pastor_sede: false, es_presbitero: false, tiene_responsabilidad: false });
    setControl({ ficha_completa: false, falta_informacion: false, persona_validada: false });
    setPersonaAnexar(''); setError(null); setSaved(null); idem.current = null;
  }

  return (
    <section className="card" aria-labelledby="i02-capture-title">
      <h2 id="i02-capture-title">I02 · Captura de Persona y ficha</h2>
      <p className="muted">Datos exclusivamente sintéticos. Se conserva una ficha por fuente y la identidad documental confiable se reutiliza sin sobrescribirla.</p>



      <form onSubmit={e => void save(e)} className="capture-form">
        <p>Los campos marcados con * son obligatorios.</p>
        {groups.map(group => (
          <fieldset key={group.title} className="capture-group">
            <legend>{group.title}</legend>
            <div className="capture-grid">
              {group.fields.map(field => (
                <div key={field.key}>
                  {field.key === 'nombre_sede_pastoreada' && indicator('es_pastor_sede', 'Es pastor de sede')}
                  {field.key === 'region_presbitero' && indicator('es_presbitero', 'Es presbítero')}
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

        <fieldset className="capture-group">
          <legend>Control de digitalización (marcas del formulario físico)</legend>
          {indicator('es_lider_gc_intencion', 'Intención de liderar Grupo Crecer')}
          <p className="muted">Transcribir únicamente lo que esté marcado en el papel. No constituye una validación institucional del PCD.</p>
          <div className="capture-grid">
            {([
              ['ficha_completa', 'Ficha completa'],
              ['falta_informacion', 'Falta información'],
              ['persona_validada', 'Persona validada en papel'],
            ] as const).map(([field, label]) => (
              <label key={field} className="capture-check">
                <input type="checkbox" checked={control[field]} onChange={e => {
                  setControl(old => ({
                    ...old, [field]: e.target.checked,
                    ...(e.target.checked && field === 'ficha_completa' ? { falta_informacion: false } : {}),
                    ...(e.target.checked && field === 'falta_informacion' ? { ficha_completa: false } : {}),
                  }));
                  idem.current = null;
                }} />
                {label}
              </label>
            ))}
          </div>
        </fieldset>

        <label>
          Anexar a Persona existente (ID, opcional; requiere DNI concordante)
          <input inputMode="numeric" value={personaAnexar} onChange={e => { setPersonaAnexar(e.target.value); idem.current = null; }} />
        </label>

        {error && <p role="alert" className="notice warn">{error}</p>}
        {saved && <p className="muted">Para evitar registros duplicados, pulsa «Nueva captura» antes de registrar otra ficha.</p>}\n        {saved && <p role="status" className="notice info">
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
