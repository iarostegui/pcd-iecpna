import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { it, expect, vi } from 'vitest';
import Workspace from '../components/Workspace';
import { authMe, mockApi, jsonResponse } from '../test/apiMock';

it('confirma cancelar, guardar y abrir otra ficha después del guardado', async () => {
  const fetch = mockApi([
    { method: 'GET', path: '/api/v1/ubigeos?tipo=DEPARTAMENTO', response: () => jsonResponse(200, []) },
    { method: 'GET', path: '/api/v1/catalogos', response: () => jsonResponse(200, []) },
    { method: 'GET', path: '/api/v1/personas?pagina=1&tamano=10', response: () => jsonResponse(200, { items: [], total: 0 }) },
    { method: 'POST', path: '/api/v1/personas/coincidencias-dni', response: () => jsonResponse(200, { local: [], otra_sede: false }) },
    { method: 'POST', path: '/api/v1/personas/registro', response: () => jsonResponse(201, {
      ficha_id: 80, persona_id: 42, persona_reutilizada: false, advertencias: [],
    }) },
  ]);
  render(<Workspace auth={authMe({ sede_id: 1, sede_nombre: 'Lurín', cr001_activo: true })}
    gpsState={null} onOpenContext={() => {}} onLogout={async () => {}} />);
  const user = userEvent.setup();
  expect(screen.getByText('Lurín')).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Registrar ficha' })).not.toBeInTheDocument();
  expect(fetch).not.toHaveBeenCalled();

  await user.click(screen.getByRole('button', { name: 'Registrar persona' }));
  await user.type(screen.getByRole('textbox', { name: 'Nombres' }), 'Persona de prueba');
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
  await user.click(screen.getByRole('button', { name: 'Cancelar registro' }));
  expect(confirm).toHaveBeenLastCalledWith(expect.stringMatching(/descartar/));
  expect(screen.getByRole('textbox', { name: 'Nombres' })).toHaveValue('PERSONA DE PRUEBA');
  confirm.mockReturnValueOnce(true);
  await user.click(screen.getByRole('button', { name: 'Cancelar registro' }));
  await user.click(screen.getByRole('button', { name: 'Registrar persona' }));
  expect(screen.getByRole('textbox', { name: 'Nombres' })).toHaveValue('');
  await user.type(screen.getByRole('textbox', { name: 'Nombres' }), 'Persona de prueba');
  await user.selectOptions(screen.getByRole('combobox', { name: 'Tipo de documento' }), 'DNI');
  await user.type(screen.getByLabelText(/Número de documento \(conservar ceros\)/), '00123456');
  await user.type(screen.getByLabelText('Apellido paterno'), 'Ejemplo');
  await user.type(screen.getByLabelText('Apellido materno'), 'Prueba');
  await user.type(screen.getByLabelText('Teléfono'), '999888777');
  await user.click(screen.getByRole('button', { name: 'Verificar DNI' }));
  await screen.findByText(/DNI verificado/);
  await user.click(screen.getByRole('button', { name: 'Registrar ficha' }));
  expect(fetch.mock.calls.filter(([url, options]) => url === '/api/v1/personas/registro' && options?.method === 'POST')).toHaveLength(0);
  confirm.mockReturnValueOnce(true);
  await user.click(screen.getByRole('button', { name: 'Registrar ficha' }));
  expect(await screen.findByText(/Ficha #80 registrada. Persona #42/)).toBeVisible();
  expect(screen.getByRole('button', { name: 'Consultar fichas' })).toBeVisible();
  await user.click(screen.getByRole('button', { name: 'Registrar persona' }));
  expect(confirm).toHaveBeenLastCalledWith(expect.stringMatching(/Ficha #80 registrada.*iniciar una ficha nueva/));
  expect(screen.queryByRole('textbox', { name: 'Nombres' })).not.toBeInTheDocument();
  confirm.mockReturnValueOnce(true);
  await user.click(screen.getByRole('button', { name: 'Registrar persona' }));
  expect(screen.getByRole('textbox', { name: 'Nombres' })).toHaveValue('');
  confirm.mockRestore();
});

it('pagina las fichas en la grilla operativa y mantiene las fichas ajenas en solo lectura', async () => {
  const item = {
    ficha_id: 81, tipo_ficha: 'GC', created_at: '2026-12-04T15:30:00Z',
    tipo_documento: 'DNI', numero_documento: '00123456', nombres: 'Persona', apellido_paterno: 'Sintética',
  };
  mockApi([
    { method: 'GET', path: '/api/v1/fichas/operativas?pagina=1', response: () => jsonResponse(200, {
      pagina: 1, tamano: 1, total: 2, items: [{ ...item, puede_editar: true }],
    }) },
    { method: 'GET', path: '/api/v1/fichas/operativas?pagina=2', response: () => jsonResponse(200, {
      pagina: 2, tamano: 1, total: 2, items: [{ ...item, ficha_id: 80, puede_editar: true }],
    }) },
    { method: 'POST', path: '/api/v1/fichas/operativas/busqueda', response: () => jsonResponse(200, {
      pagina: 1, tamano: 25, total: 1, items: [{ ...item, ficha_id: 79, puede_editar: false }],
    }) },
  ]);
  render(<Workspace auth={authMe({ sede_id: 1 })} gpsState={null} onOpenContext={() => {}} onLogout={async () => {}} />);
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: 'Consultar fichas' }));
  await screen.findByRole('table', { name: 'Mis fichas de hoy' });
  expect(screen.getByRole('columnheader', { name: 'Nombres y apellidos' })).toBeVisible();
  expect(screen.getByRole('button', { name: 'Editar ficha #81' })).toBeVisible();

  await user.click(screen.getByRole('button', { name: 'Siguiente' }));
  expect(await screen.findByText('Página 2 de 2 · 2 fichas')).toBeVisible();
  expect(screen.getByRole('button', { name: 'Siguiente' })).toBeDisabled();

  await user.click(screen.getByRole('button', { name: 'Buscar' }));
  await user.click(screen.getByRole('button', { name: 'Aplicar filtros' }));
  await screen.findByRole('table', { name: 'Resultados de búsqueda' });
  expect(screen.getByRole('button', { name: 'Ver ficha #79' })).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Editar ficha #79' })).not.toBeInTheDocument();
  expect(screen.getByText('Solo lectura')).toBeVisible();
});
