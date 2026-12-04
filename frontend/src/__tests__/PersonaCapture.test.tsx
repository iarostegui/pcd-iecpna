import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import PersonaCapture from '../components/PersonaCapture';
import { authMe, jsonResponse, mockApi } from '../test/apiMock';

describe('Captura I02 (solo información sintética)', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });

  function setup(loaded = false, matches = { local: [] as object[], otra_sede: false }) {
    return mockApi([
      { method: 'GET' as const, path: '/api/v1/ubigeos?tipo=DEPARTAMENTO', response: () => jsonResponse(200, loaded ? [{ codigo: '15', nombre: 'Lima', tipo: 'DEPARTAMENTO', padre_codigo: null }] : []) },
      { method: 'GET' as const, path: '/api/v1/ubigeos?tipo=PROVINCIA&padre_codigo=15', response: () => jsonResponse(200, [{ codigo: '1501', nombre: 'Lima', tipo: 'PROVINCIA', padre_codigo: '15' }]) },
      { method: 'GET' as const, path: '/api/v1/ubigeos?tipo=DISTRITO&padre_codigo=1501', response: () => jsonResponse(200, [{ codigo: '150101', nombre: 'Lima', tipo: 'DISTRITO', padre_codigo: '1501' }]) },
      { method: 'GET' as const, path: '/api/v1/catalogos', response: () => jsonResponse(200, [
        { categoria: 'SEXO', codigo: 'M', etiqueta: 'Masculino', orden: 20 },
        { categoria: 'ESTADO_CIVIL', codigo: 'CASADO', etiqueta: 'Casado(a)', orden: 20 },
        { categoria: 'CONDICION', codigo: 'MIEMBRO', etiqueta: 'Miembro', orden: 30 },
      ]) },
      { method: 'GET' as const, path: '/api/v1/personas?pagina=1&tamano=10', response: () => jsonResponse(200, {
        pagina: 1, tamano: 10, total: 0, items: [],
      }) },
      { method: 'POST' as const, path: '/api/v1/personas/coincidencias-dni', response: () => jsonResponse(200, matches) },
      { method: 'POST' as const, path: '/api/v1/personas/registro', response: () => jsonResponse(201, {
        ficha_id: 50, persona_id: 40, persona_reutilizada: false, advertencias: [],
      }) },
    ]);
  }

  it('I02-S01: registra DNI con ceros y clave de idempotencia, sin localStorage', async () => {
    window.localStorage.clear();
    const fetchMock = setup();
    render(<PersonaCapture auth={authMe({ sede_id: 1 })} />);

    const user = userEvent.setup();
    await user.selectOptions(screen.getByLabelText('Tipo de documento'), 'DNI');
    await user.type(screen.getByLabelText(/número de documento \(conservar ceros\)/i), '00123456');
    await user.type(screen.getByLabelText('Nombres'), 'Persona sintética');
    await user.type(screen.getByLabelText('Apellido paterno'), 'APELLIDO');
    await user.type(screen.getByLabelText('Apellido materno'), 'MATERNO');
    await user.type(screen.getByLabelText('Teléfono'), '999888777');
    expect(screen.getByLabelText('Nombres')).toBeRequired();
    expect(screen.getByLabelText('Nombres')).toHaveValue('PERSONA SINTÉTICA');
    expect(screen.getByLabelText('Correo electrónico')).not.toBeRequired();
    expect(screen.queryByLabelText('Usuario Facebook')).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/número de ficha/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Responsable en papel')).not.toBeInTheDocument();
    await user.type(screen.getByLabelText('Correo electrónico'), 'prueba@example.test');
    await user.click(screen.getByLabelText('Líder de Grupo Crecer'));
    await user.click(screen.getByRole('button', { name: 'Registrar ficha' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Completa la verificación del DNI antes de guardar.');
    await user.click(screen.getByRole('button', { name: 'Verificar DNI' }));
    await screen.findByText(/DNI verificado/);
    await user.click(screen.getByRole('button', { name: /registrar ficha/i }));

    await screen.findByText(/ficha #50 registrada/i);
    const call = fetchMock.mock.calls.find(args => String(args[0]) === '/api/v1/personas/registro');
    const body = JSON.parse(String(call?.[1]?.body)) as { numero_documento: string; es_lider_gc_intencion: boolean };
    expect(body).toMatchObject({ numero_documento: '00123456', nombres: 'PERSONA SINTÉTICA', correo: 'prueba@example.test' });
    expect(body).not.toHaveProperty('facebook_usuario');
    expect(body).not.toHaveProperty('numero_ficha');
    expect(body).not.toHaveProperty('responsable_papel');
    expect(body.es_lider_gc_intencion).toBe(true);
    expect(body).not.toHaveProperty('control_papel');
    expect(screen.getByRole('button', { name: 'Ficha registrada' })).toBeDisabled();
    expect(new Headers(call?.[1]?.headers).has('Idempotency-Key')).toBe(true);
    expect(window.localStorage.length).toBe(0);
  });

  it('ofrece abrir la ficha local o continuar y solo avisa sobre otras sedes', async () => {
    setup(false, { otra_sede: true, local: [{ ficha_id: 19, numero_documento: '00123456.1',
      nombres: 'PERSONA', apellido_paterno: 'PRUEBA', apellido_materno: 'UAT',
      created_at: '2026-12-04', digitador: 'DIG-PRUEBA',
    }] });
    const open = vi.fn();
    render(<PersonaCapture auth={authMe({ sede_id: 1 })} onOpenFicha={open} />);
    const user = userEvent.setup();
    await user.selectOptions(screen.getByLabelText('Tipo de documento'), 'DNI');
    await user.type(screen.getByLabelText(/número de documento/i), '00123456');
    await user.click(screen.getByRole('button', { name: 'Verificar DNI' }));
    expect(await screen.findByText(/también figura en otra sede/)).toBeVisible();
    expect(screen.getByText(/00123456.1 · PERSONA PRUEBA UAT/)).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Abrir ficha #19' }));
    expect(open).toHaveBeenCalledWith(19);
    await user.click(screen.getByRole('button', { name: 'Registrar nueva ficha' }));
    expect(screen.getByText(/asignará un sufijo/)).toBeVisible();
  });

  it('I02-H24: el formulario bloquea confirmación si faltan apellidos', async () => {
    const fetchMock = setup();
    render(<PersonaCapture auth={authMe({ sede_id: 1 })} />);
    await userEvent.click(screen.getByRole('button', { name: /registrar ficha/i }));
    expect(fetchMock.mock.calls.some(args => String(args[0]) === '/api/v1/personas/registro')).toBe(false);
  });

  it('I02-S05: REPORTES no puede confirmar ficha', async () => {
    setup();
    render(<PersonaCapture auth={authMe({ perfil: 'REPORTES', sede_id: null })} />);
    expect(screen.getByRole('button', { name: /registrar ficha/i })).toBeDisabled();
  });

  it('I02-UAT: elige jerarquía geográfica real y catálogos de iglesia desde API', async () => {
    setup(true);
    render(<PersonaCapture auth={authMe({ sede_id: 1, sede_nombre: 'Sede Lima Centro', presbiterio_nombre: 'Lima' })} />);
    const user = userEvent.setup();
    expect(screen.getAllByRole('group').map(group => group.querySelector('legend')?.textContent)).toEqual([
      '1. Datos personales', '2. Contacto y dirección', '3. Datos de la iglesia',
      '4. Cónyuge — sección opcional', '5. Responsabilidad en la iglesia — sección opcional',
      '6. Observaciones',
    ]);
    expect(screen.queryByText('Sede Lima Centro')).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByLabelText('Departamento').querySelector('option[value="15"]')).not.toBeNull());
    expect(screen.getByLabelText('Departamento')).toHaveValue('15');
    await waitFor(() => expect(screen.getByLabelText('Provincia').querySelector('option[value="1501"]')).not.toBeNull());
    await user.selectOptions(screen.getByLabelText('Provincia'), '1501');
    await waitFor(() => expect(screen.getByLabelText('Distrito').querySelector('option[value="150101"]')).not.toBeNull());
    await user.selectOptions(screen.getByLabelText('Distrito'), '150101');
    await waitFor(() => expect(screen.getByRole('option', { name: 'Masculino' })).toBeInTheDocument());
    await user.selectOptions(screen.getByLabelText('Sexo (código de ficha)'), 'M');
    expect(screen.getByLabelText('Distrito')).toHaveValue('150101');
    expect(screen.getByLabelText('Sexo (código de ficha)')).toHaveValue('M');
  });

  it('I02-S10: muestra catálogo vacío sin inventar ubigeos', async () => {
    setup();
    render(<PersonaCapture auth={authMe({ sede_id: 1 })} />);
    await waitFor(() => expect(screen.getByText(/catálogo geográfico aún no cargado/i)).toBeInTheDocument());
  });
});
