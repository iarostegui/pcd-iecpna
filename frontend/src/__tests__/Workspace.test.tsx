import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { it, expect } from 'vitest';
import Workspace from '../components/Workspace';
import { authMe, mockApi, jsonResponse } from '../test/apiMock';

it('muestra una tarea por vez y conserva la captura al cambiar de tarea', async () => {
  const fetch = mockApi([
    { method: 'GET', path: '/api/v1/ubigeos?tipo=DEPARTAMENTO', response: () => jsonResponse(200, []) },
    { method: 'GET', path: '/api/v1/catalogos', response: () => jsonResponse(200, []) },
    { method: 'GET', path: '/api/v1/personas?pagina=1&tamano=10', response: () => jsonResponse(200, { items: [], total: 0 }) },
  ]);
  render(<Workspace auth={authMe({ sede_id: 1, sede_nombre: 'Lurín', cr001_activo: true })}
    gpsState={null} onOpenContext={() => {}} onLogout={async () => {}} />);
  const user = userEvent.setup();
  expect(screen.getByText('Lurín')).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Registrar ficha' })).not.toBeInTheDocument();
  expect(fetch).not.toHaveBeenCalled();

  await user.click(screen.getByRole('button', { name: 'Registrar persona' }));
  await user.type(screen.getByRole('textbox', { name: 'Nombres' }), 'Persona de prueba');
  await user.click(screen.getByRole('button', { name: 'Consultar fichas' }));
  expect(screen.getByRole('heading', { name: 'Consulta de fichas Persona' })).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Registrar ficha' })).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Registrar líder de grupo' }));
  expect(screen.getByRole('button', { name: 'Buscar Persona' })).toBeVisible();
  expect(screen.queryByRole('heading', { name: 'Consulta de fichas Persona' })).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Registrar persona' }));
  expect(screen.getByRole('textbox', { name: 'Nombres' })).toHaveValue('PERSONA DE PRUEBA');
});
