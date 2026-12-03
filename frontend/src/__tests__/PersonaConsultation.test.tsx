import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import PersonaConsultation from '../components/PersonaConsultation';
import { jsonResponse, mockApi } from '../test/apiMock';

it('conserva filtros al paginar y permite leer una ficha del resultado', async () => {
  const item = {
    ficha_id: 42, nombres: 'Persona sintética', apellido_paterno: 'Prueba',
    apellido_materno: 'UAT', presbiterio_id: 3, sede_id: 7, created_by: 19,
  };
  mockApi([
    {
      method: 'GET', path: '/api/v1/personas?sede_id=7&desde=2026-11-01&pagina=1',
      response: () => jsonResponse(200, { pagina: 1, tamano: 1, total: 2, items: [item] }),
    },
    {
      method: 'GET', path: '/api/v1/personas?sede_id=7&desde=2026-11-01&pagina=2',
      response: () => jsonResponse(200, { pagina: 2, tamano: 1, total: 2, items: [{ ...item, ficha_id: 43 }] }),
    },
    {
      method: 'GET', path: '/api/v1/fichas/43',
      response: () => jsonResponse(200, { ficha_id: 43, version: 1, fecha_papel: null, observaciones: 'Registro ficticio' }),
    },
  ]);
  render(<PersonaConsultation />);
  fireEvent.change(screen.getByLabelText('ID de sede'), { target: { value: '7' } });
  fireEvent.change(screen.getByLabelText('Registro desde'), { target: { value: '2026-11-01' } });
  fireEvent.click(screen.getByRole('button', { name: 'Consultar' }));
  await screen.findByRole('button', { name: 'Ver ficha 42' });
  fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Ver ficha 43' }));
  await screen.findByText('Registro ficticio');
  expect(screen.getByRole('button', { name: 'Siguiente' })).toBeDisabled();
});
