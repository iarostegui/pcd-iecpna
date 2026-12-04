import { useEffect, useRef, useState } from 'react';
import PersonaCapture from './PersonaCapture';
import GroupCapture from './GroupCapture';
import OperationalConsultation from './OperationalConsultation';
import PersonaConsultation from './PersonaConsultation';
import ProgressReport from './ProgressReport';
import type { AuthMe, GeoEstado } from '../api/types';

interface Props {
  auth: AuthMe;
  gpsState: GeoEstado | null;
  notice?: string | null;
  onOpenContext: () => void;
  onLogout: () => Promise<void>;
}

const PERFIL_LABEL: Record<AuthMe['perfil'], string> = {
  DIGITADOR: 'Digitador',
  ADMIN: 'Administrador nacional',
  REPORTES: 'Reportes nacional',
};

const GEO_LABEL: Record<GeoEstado, string> = {
  OK: 'Ubicación registrada',
  DENEGADA: 'Ubicación denegada',
  NO_DISPONIBLE: 'Ubicación no disponible',
  ERROR: 'Ubicación con error',
};

const TASKS = [
  { id: 'persona', label: 'Registrar persona' },
  { id: 'grupo', label: 'Registrar líder de grupo' },
  { id: 'consulta', label: 'Consultar fichas' },
] as const;

type Task = (typeof TASKS)[number]['id'];

function DigitadorTasks({ auth }: { auth: AuthMe }) {
  const [selected, setSelected] = useState<Task | null>(null);
  const [opened, setOpened] = useState<Partial<Record<Task, true>>>({});

  const [result, setResult] = useState('');
  const [initialFichaId, setInitialFichaId] = useState<number>();
  const [saving, setSaving] = useState(false);
  const capturing = selected === 'persona' || selected === 'grupo';
  const navigation = useRef<HTMLHeadingElement | HTMLButtonElement | null>(null);
  const navigated = useRef(false);

  useEffect(() => {
    if (navigated.current) navigation.current?.focus();
  }, [selected]);

  function navigate(task: Task | null) {
    navigated.current = true;
    setSelected(task);
  }

  function finish(task: Task, message: string) {
    setResult(message);
    setOpened(current => ({ ...current, [task]: undefined }));
    setSelected(current => current === task ? null : current);
  }

  return (
    <>
      {selected === null ? (
        <nav className="card" aria-labelledby="tareas-digitador">
          <h2 id="tareas-digitador" tabIndex={-1} ref={node => { navigation.current = node; }}>¿Qué quieres hacer?</h2>
          {result && <p className="notice info" role="status">{result}</p>}
          <div className="capture-grid">
            {TASKS.map(({ id, label }) => (
              <button key={id} className="btn soft" type="button"
                disabled={id !== 'consulta' && auth.sede_id === null}
                onClick={() => {
                  if (id !== 'consulta' && result && !window.confirm(
                    `${result} ¿Deseas iniciar una ficha nueva?`
                  )) return;
                  if (id !== 'consulta') setResult('');
                  else setInitialFichaId(undefined);
                  setOpened(current => ({ ...current, [id]: true }));
                  navigate(id);
                }}>
                {label}
              </button>
            ))}
          </div>
        </nav>
      ) : (
        <div className="task-toolbar">
          <button className="btn ghost" type="button" disabled={saving}
            ref={node => { navigation.current = node; }} onClick={() => {
              if (capturing && !window.confirm('¿Cancelar el registro y descartar los datos sin guardar?')) return;
              if (capturing) setOpened(current => ({ ...current, [selected]: undefined }));
              navigate(null);
            }}>{capturing ? 'Cancelar registro' : 'Volver al inicio'}</button>
        </div>
      )}
      {opened.persona && auth.sede_id !== null && (
        <div hidden={selected !== 'persona'}><PersonaCapture auth={auth} onSaving={setSaving} onSaved={message => finish('persona', message)} onOpenFicha={id => {
          setInitialFichaId(id);
          setOpened(current => ({ ...current, consulta: true }));
          navigate('consulta');
        }} /></div>
      )}
      {opened.grupo && auth.sede_id !== null && (
        <div hidden={selected !== 'grupo'}><GroupCapture onSaving={setSaving} onSaved={message => finish('grupo', message)} /></div>
      )}
      {opened.consulta && <div hidden={selected !== 'consulta'}><OperationalConsultation auth={auth} key={initialFichaId ?? "listado"} initialFichaId={initialFichaId} /></div>}
    </>
  );
}

export default function Workspace({ auth, gpsState, notice, onOpenContext, onLogout }: Props) {
  const usuario = auth.usuario_nombre ?? auth.usuario_codigo ?? `Usuario ${auth.usuario_id}`;

  return (
    <main className="work-shell">
      <header className="work-header">
        <div>
          <p className="eyebrow">PCD · Sesión autenticada</p>
          <h1>{usuario}</h1>
          <p className="muted">
            {PERFIL_LABEL[auth.perfil]}
            {auth.usuario_codigo !== undefined && ` · ${auth.usuario_codigo}`}
          </p>
        </div>
        <div className="row">
          {(auth.perfil === 'ADMIN' || (auth.perfil === 'DIGITADOR' && !auth.cr001_activo)) && (
            <button className="btn soft" type="button" onClick={onOpenContext}>
              Cambiar sede
            </button>
          )}
          <button className="btn ghost" type="button" onClick={() => void onLogout()}>
            Cerrar sesión
          </button>
        </div>
      </header>

      {notice !== undefined && notice !== null && (
        <p className="notice warn" role="status">
          {notice}
        </p>
      )}

      <section className="card" aria-labelledby="contexto-actual">
        <h2 id="contexto-actual">Contexto operativo</h2>
        <dl className="facts">
          <div>
            <dt>Presbiterio</dt>
            <dd>{auth.presbiterio_nombre ?? `ID ${auth.presbiterio_id}`}</dd>
          </div>
          <div>
            <dt>Sede</dt>
            <dd>{auth.sede_nombre ?? (auth.perfil === 'REPORTES' ? 'Sin sede (consulta nacional)' : 'Sin seleccionar')}</dd>
          </div>
          <div>
            <dt>Perfil</dt>
            <dd>{auth.perfil}</dd>
          </div>
          <div>
            <dt>Ubicación de sesión</dt>
            <dd>{gpsState === null ? 'No solicitada' : GEO_LABEL[gpsState]}</dd>
            {globalThis.isSecureContext === false && gpsState !== 'OK' && (
              <dd>El navegador requiere HTTPS para solicitar la ubicación.</dd>
            )}
          </div>
        </dl>
        <p className="muted small">
          La ubicación es opcional, se solicita como máximo una vez por sesión y no se usa como
          prueba de autoría ni restricción de acceso.
        </p>
      </section>

      {auth.perfil !== 'DIGITADOR' && <section className="card" aria-labelledby="alcance-i01">
        <h2 id="alcance-i01">Sesión y contexto habilitados</h2>
        {auth.perfil === 'REPORTES' ? (
          <p>
            El perfil REPORTES accede en modo de solo lectura a informes nacionales.
          </p>
        ) : (
          <p>
            El contexto de presbiterio y sede está listo. La captura de Persona y ficha está habilitada en I02. El registro de Grupo Crecer corresponde a I03.
          </p>
        )}
        <p className="notice info">
          La sesión expira por inactividad o
          por duración absoluta; cualquier respuesta 401 devuelve al login.
        </p>
      </section>}
      {auth.perfil === 'DIGITADOR' && <DigitadorTasks key={auth.sede_id} auth={auth} />}
      {auth.perfil === 'ADMIN' && auth.sede_id !== null && <>
        <PersonaCapture auth={auth} />
        <GroupCapture key={auth.sede_id} />
      </>}
      {auth.perfil !== 'DIGITADOR' && <ProgressReport />}
      {auth.perfil === 'ADMIN' && <PersonaConsultation />}
    </main>
  );
}
