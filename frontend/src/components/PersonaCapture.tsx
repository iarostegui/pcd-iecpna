import { captureDateError, minimumDate, yesterdayInLima } from '../lib/dates';
import type { EditableFicha } from './OperationalConsultation';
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

function saveConfirmation(result: SaveResult): string {
  const identity = result.persona_reutilizada ? 'Se reutilizó la identidad existente.' : 'Nueva Persona.';
  const warnings = result.advertencias?.filter(message => !message.startsWith('C.E. capturado sin consulta de identidad en Migraciones')) ?? [];
  return [`Ficha #${result.ficha_id} registrada. Persona #${result.persona_id}.`, identity, ...warnings].join(' ');
}

type PersonaPage = { pagina: number; tamano: number; total: number; items: Array<{
  id: number; ficha_id: number; nombres: string | null; apellido_paterno: string | null;
  apellido_materno: string | null; presbiterio_id: number;
}> };

type CaptureField = { key: Field; label: string; type?: string };
type CaptureRow = { layout: string; fields: CaptureField[] };

const groups: { id: string; title: string; rows: CaptureRow[] }[] = [
  { id: 'personal', title: '1. Datos personales', rows: [
    { layout: 'document', fields: [
      { key: 'tipo_documento', label: 'Tipo de documento' },
      { key: 'numero_documento', label: 'Número de documento (conservar ceros)' },
    ] },
    { layout: 'three', fields: [
      { key: 'nombres', label: 'Nombres' },
      { key: 'apellido_paterno', label: 'Apellido paterno' },
      { key: 'apellido_materno', label: 'Apellido materno' },
    ] },
    { layout: 'three', fields: [
      { key: 'fecha_nacimiento', label: 'Fecha de nacimiento', type: 'date' },
      { key: 'sexo_codigo', label: 'Sexo (código de ficha)' },
      { key: 'estado_civil_codigo', label: 'Estado civil (código de ficha)' },
    ] },
  ] },
  { id: 'contact', title: '2. Contacto y dirección', rows: [
    { layout: 'contact', fields: [
      { key: 'telefono', label: 'Teléfono' },
      { key: 'correo', label: 'Correo electrónico', type: 'email' },
    ] },
    { layout: 'long', fields: [{ key: 'direccion', label: 'Dirección' }] },
  ] },
  { id: 'church', title: '3. Datos de la iglesia', rows: [
    { layout: 'condition', fields: [
      { key: 'condicion_codigo', label: 'Condición (código)' },
      { key: 'fecha_condicion', label: 'Fecha de condición', type: 'date' },
    ] },
  ] },
  { id: 'spouse', title: '4. Cónyuge — sección opcional', rows: [
    { layout: 'document', fields: [
      { key: 'conyuge_tipo_documento', label: 'Tipo documento del cónyuge' },
      { key: 'conyuge_numero_documento', label: 'Número documento del cónyuge' },
    ] },
    { layout: 'long', fields: [{ key: 'conyuge_nombres_apellidos', label: 'Nombres y apellidos' }] },
  ] },
  { id: 'responsibility', title: '5. Responsabilidad en la iglesia — sección opcional', rows: [
    { layout: 'dated-description', fields: [
      { key: 'descripcion', label: 'Descripción de responsabilidad' },
      { key: 'fecha_desde', label: 'Desde', type: 'date' },
    ] },
    { layout: 'dated-description', fields: [
      { key: 'otra_descripcion', label: 'Otra responsabilidad' },
      { key: 'otra_fecha_desde', label: 'Desde (otra)', type: 'date' },
    ] },
  ] },
  { id: 'notes', title: '6. Observaciones', rows: [
    { layout: 'long', fields: [{ key: 'observaciones', label: 'Observaciones' }] },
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

export default function PersonaCapture({ auth, onSaved, onSaving, onOpenFicha, edit }: { auth: AuthMe; edit?: EditableFicha; onOpenFicha?: (id: number) => void; onSaved?: (message: string) => void; onSaving?: (saving: boolean) => void }) {
  const presbiterio = auth.presbiterio_nombre?.trim().toLocaleUpperCase('es-PE');
  const department = presbiterio === 'LIMA' ? '15' : presbiterio === 'LA LIBERTAD' ? '13' : '';
  const spouse = edit?.datos.conyuge as Record<string, unknown> | undefined;
  const responsibilities = edit?.datos.responsabilidades as Record<string, unknown> | undefined;
  const [form, setForm] = useState<RecordForm>(() => {
    if (!edit) return { ...EMPTY, ubigeo_dpto_codigo: department };
    const fields = { ...edit.persona, ...responsibilities, observaciones: edit.datos.observaciones,
      conyuge_tipo_documento: spouse?.tipo_documento, conyuge_numero_documento: spouse?.numero_documento,
      conyuge_nombres_apellidos: spouse?.nombres_apellidos };
    return Object.fromEntries(Object.keys(EMPTY).map(field => [
      field, String((fields as Record<string, unknown>)[field] ?? ''),
    ])) as RecordForm;
  });
  const [matches, setMatches] = useState<DniMatches | null>(null);
  const [lookupError, setLookupError] = useState(false);
  const [dniChoice, setDniChoice] = useState<number | 'new' | null>(null);
  const [lookupBusy, setLookupBusy] = useState(false);
  const lookupSequence = useRef(0);
  const unchangedDocument = edit && edit.persona.tipo_documento === form.tipo_documento
    && edit.persona.numero_documento === form.numero_documento;
  const dni = form.tipo_documento === 'DNI'
    && (/^[0-9]{8}$/.test(form.numero_documento) || unchangedDocument)
    ? form.numero_documento.slice(0, 8) : null;

  async function verifyDni() {
    if (!dni) return;
    const sequence = ++lookupSequence.current;
    setLookupBusy(true);
    setLookupError(false);
    setMatches(null);
    setDniChoice(null);
    try {
      const result = await api.post<DniMatches>('/personas/coincidencias-dni', { numero_documento: dni });
      if (lookupSequence.current === sequence) {
        setMatches({ ...result, local: result.local.filter(row => row.ficha_id !== edit?.ficha_id) });
        setError(null);
      }
    } catch {
      if (lookupSequence.current === sequence) setLookupError(true);
    } finally {
      if (lookupSequence.current === sequence) setLookupBusy(false);
    }
  }

  const [bools, setBools] = useState({
    es_lider_gc_intencion: Boolean(edit?.persona.es_lider_gc_intencion),
    es_pastor_sede: Boolean(responsibilities?.es_pastor_sede),
    es_presbitero: Boolean(responsibilities?.es_presbitero),
    tiene_responsabilidad: Boolean(responsibilities?.tiene_responsabilidad),
  });
  const [busy, setBusy] = useState(false);
  const [dateErrors, setDateErrors] = useState<Record<string, string>>({});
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
    if (!edit) void loadRecent();
  }, [edit, loadRecent]);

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
      lookupSequence.current += 1;
      setLookupBusy(false);
      setMatches(null);
      setLookupError(false);
      setDniChoice(null);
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

  function chooseDni(choice: number | 'new'): void {
    if (choice !== dniChoice) idem.current = null;
    setDniChoice(choice);
    setError(null);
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

  async function save(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (busy || saved || auth.perfil === 'REPORTES') return;
    const errors: Record<string, string> = {};
    for (const input of event.currentTarget.querySelectorAll<HTMLInputElement>('input[type=date]')) {
      const message = captureDateError(input, input.name === 'fecha_nacimiento' ? '' : form.fecha_nacimiento);
      if (message) errors[input.name] = message;
    }
    setDateErrors(errors);
    if (Object.keys(errors).length) return;
    if (form.tipo_documento === 'DNI') {
      if (!dni) { setError('El DNI debe tener ocho dígitos.'); return; }
      if (!matches) { setError('Completa la verificación del DNI antes de guardar.'); return; }
      if (matches.local.length > 0 && !unchangedDocument && dniChoice === null) { setError('Selecciona qué hacer con la coincidencia de DNI.'); return; }
    }
    if (onSaved && !window.confirm('¿Confirmas que deseas guardar esta ficha?')) return;
    onSaving?.(true);
    setBusy(true);
    setError(null);
    try {
      if (edit) {
        await api.patch(`/fichas/operativas/${edit.ficha_id}`, { ...buildPayload(), version: edit.version });
        onSaved?.(`Ficha #${edit.ficha_id} actualizada.`);
        return;
      }
      idem.current ??= key();
      const payload = buildPayload();
      if (typeof dniChoice === 'number') payload.ficha_vinculo_id = dniChoice;
      const response = await api.post<SaveResult>('/personas/registro', payload, { 'Idempotency-Key': idem.current });
      idem.current = null;
      if (onSaved) {
        onSaved(saveConfirmation(response));
        return;
      }
      setSaved(response);
      await loadRecent();
    } catch (e) {
      const field = e instanceof ApiError && typeof e.details?.campo === 'string' ? e.details.campo.split('.').at(-1) : undefined;
      if (e instanceof ApiError && field && groups.some(group => group.rows.some(row => row.fields.some(item => item.key === field && item.type === 'date')))) {
        setDateErrors({ [field]: e.message });
      } else {
        setError(e instanceof ApiError ? e.message : 'No fue posible guardar la ficha.');
      }
    } finally {
      onSaving?.(false);
      setBusy(false);
    }
  }

  function reset(): void {
    setForm({ ...EMPTY, ubigeo_dpto_codigo: department }); setBools({ es_lider_gc_intencion: false, es_pastor_sede: false, es_presbitero: false, tiene_responsabilidad: false });
    setMatches(null); setLookupError(false); setDniChoice(null); setError(null); setDateErrors({}); setSaved(null); idem.current = null;
  }

  return (
    <section className="card capture-card" aria-labelledby="i02-capture-title">
      <h2 id="i02-capture-title">{edit ? `Editar ficha #${edit.ficha_id} · Persona` : 'I02 · Captura de Persona y ficha'}</h2>
      <p className="muted">Ingresa los datos de la persona.</p>



      <form onSubmit={e => void save(e)} className="capture-form" onInvalid={event => {
        const input = event.target as HTMLInputElement;
        if (input.type === 'date') {
          setDateErrors(current => ({ ...current, [input.name]: captureDateError(input) || 'Revisa la fecha ingresada.' }));
        }
        if (input.validity.valueMissing) setError('Completa los campos obligatorios marcados con *.');
      }}>
        <p>Los campos marcados con * son obligatorios.</p>
        {groups.map(group => (
          <fieldset key={group.title} className="capture-group">
            <legend>{group.title}</legend>
            <div className="capture-rows">
              {group.id === 'responsibility' && <div className="capture-indicators">
                {indicator('es_pastor_sede', 'Pastor de Sede')}
                {indicator('es_lider_gc_intencion', 'Líder de Grupo Crecer')}
                {indicator('es_presbitero', 'Es presbítero')}
              </div>}
              {group.rows.map(row => (
                <div key={row.fields[0].key} className="capture-cluster">
                  {row.fields[0].key === 'descripcion' && indicator('tiene_responsabilidad', 'Tiene responsabilidad')}
                  <div className={`capture-row capture-row--${row.layout}`}>
                    {row.fields.map(field => (
                      <div key={field.key}>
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
                              name={field.key} min={field.type === 'date' ? minimumDate : undefined}
                              max={field.type === 'date' ? yesterdayInLima() : undefined}
                              aria-invalid={dateErrors[field.key] ? true : undefined}
                              aria-describedby={dateErrors[field.key] ? `error-${field.key}` : undefined}
                              onChange={e => {
                                change(field.key, e.target.value);
                                if (dateErrors[field.key]) setDateErrors(current => ({ ...current, [field.key]: '' }));
                              }} />
                          )}
                        </label>
                        {dateErrors[field.key] && <p className="field-error" id={`error-${field.key}`} role="alert">{dateErrors[field.key]}</p>}
                      </div>
                    ))}
                    {row.fields[0].key === 'tipo_documento' && dni &&
                      <button className="btn soft lookup-button" type="button" disabled={lookupBusy || busy}
                        onClick={() => void verifyDni()}>{lookupBusy ? 'Verificando DNI…' : 'Verificar DNI'}</button>}
                  </div>
                  {row.fields[0].key === 'tipo_documento' && dni && (lookupError || matches) && (
                    <div className="stack lookup-result" aria-live="polite">
                      {lookupError && <p role="alert">No se pudo verificar el DNI. Vuelve a intentarlo.</p>}
                      {matches && matches.local.length === 0 && !matches.otra_sede && <p>DNI verificado. No se encontraron coincidencias.</p>}
                      {matches?.otra_sede && <p className="notice info">Este DNI también figura en otra sede.</p>}
                      {matches && matches.local.length > 0 && <>
                        <p>Hay fichas con este DNI en tu sede.</p>
                        <ul>{matches.local.map(match => <li key={match.ficha_id}>
                          {match.numero_documento} · {[match.nombres, match.apellido_paterno, match.apellido_materno].filter(Boolean).join(' ')}
                          <br />{match.created_at} · {match.digitador}
                          {onOpenFicha && <button className="btn soft" type="button"
                            onClick={() => onOpenFicha(match.ficha_id)}>Abrir ficha #{match.ficha_id}</button>}
                          {!edit && <button className="btn soft" type="button" aria-pressed={dniChoice === match.ficha_id}
                            onClick={() => chooseDni(match.ficha_id)}>
                            Vincular a Persona existente de ficha #{match.ficha_id}
                          </button>}
                        </li>)}</ul>
                        {!unchangedDocument && <button className="btn soft" type="button" aria-pressed={dniChoice === 'new'}
                          onClick={() => chooseDni('new')}>
                          {edit ? 'Continuar con la corrección' : 'Registrar nueva ficha'}
                        </button>}
                        {dniChoice === 'new' && <p>El sistema asignará un sufijo al DNI al guardar.</p>}
                        {typeof dniChoice === 'number' && <p>La nueva ficha quedará vinculada a la Persona de la ficha #{dniChoice}.</p>}
                      </>}
                    </div>
                  )}
                </div>
              ))}
              {group.id === 'contact' && (
                <>
                  {ubigeos.length === 0 && <p className="muted">Catálogo geográfico aún no cargado. Deja la ubicación sin seleccionar.</p>}
                  <div className="capture-row capture-row--three">{([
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
                  ))}</div>
                </>
              )}
            </div>
          </fieldset>
        ))}

        {error && <p role="alert" className="notice warn">{error}</p>}
        {saved && <p className="muted">Para evitar registros duplicados, pulsa «Nueva captura» antes de registrar otra ficha.</p>}
        {saved && <p role="status" className="notice info">
          {saveConfirmation(saved)}
        </p>}
        <div className="row">
          <button className="btn primary" type="submit" disabled={busy || Boolean(saved) || (!edit && auth.sede_id === null) || auth.perfil === 'REPORTES'}>{busy ? 'Guardando…' : saved ? 'Ficha registrada' : edit ? 'Guardar cambios' : 'Registrar ficha'}</button>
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
