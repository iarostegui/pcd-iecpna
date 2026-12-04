import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { it, expect } from 'vitest';
import Workspace from '../components/Workspace';
import { authMe, mockApi, jsonResponse } from '../test/apiMock';

it('conserva la captura al volver y confirma el registro en el inicio', async () => {
  const fetch = mockApi([
    { method: 'GET', path: '/api/v1/ubigeos?tipo=DEPARTAMENTO', response: () => jsonResponse(200, []) },
    { method: 'GET', path: '/api/v1/catalogos', response: () => jsonResponse(200, []) },
    { method: 'GET', path: '/api/v1/personas?pagina=1&tamano=10', response: () => jsonResponse(200, { items: [], total: 0 }) },
    { method: 'POST', path: '/api/v1/personas', response: () => jsonResponse(201, {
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
  await user.click(screen.getByRole('button', { name: 'Volver al inicio' }));
  await user.click(screen.getByRole('button', { name: 'Consultar fichas' }));
  expect(screen.getByRole('heading', { name: 'Consulta de fichas Persona' })).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Registrar ficha' })).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Volver al inicio' }));
  await user.click(screen.getByRole('button', { name: 'Registrar líder de grupo' }));
  expect(screen.getByRole('button', { name: 'Buscar Persona' })).toBeVisible();
  expect(screen.queryByRole('heading', { name: 'Consulta de fichas Persona' })).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Volver al inicio' }));
  await user.click(screen.getByRole('button', { name: 'Registrar persona' }));
  expect(screen.getByRole('textbox', { name: 'Nombres' })).toHaveValue('PERSONA DE PRUEBA');
  expect(screen.queryByRole('button', { name: 'Consultar fichas' })).not.toBeInTheDocument();
  await user.selectOptions(screen.getByRole('combobox', { name: 'Tipo de documento' }), 'DNI');
  await user.type(screen.getByLabelText(/Número de documento \(conservar ceros\)/), '00123456');
  await user.type(screen.getByLabelText('Apellido paterno'), 'Ejemplo');
  await user.type(screen.getByLabelText('Apellido materno'), 'Prueba');
  await user.type(screen.getByLabelText('Teléfono'), '999888777');
  await user.click(screen.getByRole('button', { name: 'Registrar ficha' }));
  expect(await screen.findByText(/Ficha #80 registrada. Persona #42/)).toBeVisible();
  expect(screen.getByRole('button', { name: 'Consultar fichas' })).toBeVisible();
  await user.click(screen.getByRole('button', { name: 'Registrar persona' }));
  expect(screen.getByRole('textbox', { name: 'Nombres' })).toHaveValue('');

});
