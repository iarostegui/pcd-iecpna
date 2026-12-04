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
