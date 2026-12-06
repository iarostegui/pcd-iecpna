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
      method: 'POST', path: '/api/v1/personas/busqueda',
      response: (init) => {
        const body = JSON.parse(String(init?.body));
        expect(body).toEqual({ nombre: 'Prueba', sede_id: '7', desde: '2026-11-01', pagina: body.pagina });
        const page = Number(body.pagina);
        return jsonResponse(200, { pagina: page, tamano: 1, total: 2, items: [{ ...item, ficha_id: 41 + page }] });
      },
    },
    {
      method: 'GET', path: '/api/v1/fichas/43',
      response: () => jsonResponse(200, { ficha_id: 43, version: 1, fecha_papel: null, observaciones: 'Registro ficticio' }),
    },
  ]);
  render(<PersonaConsultation />);
  fireEvent.change(screen.getByLabelText('Nombre o apellidos'), { target: { value: 'Prueba' } });
  fireEvent.change(screen.getByLabelText('ID de sede'), { target: { value: '7' } });
  fireEvent.change(screen.getByLabelText('Registro desde'), { target: { value: '2026-11-01' } });
  fireEvent.click(screen.getByRole('button', { name: 'Consultar' }));
  await screen.findByRole('button', { name: 'Ver ficha 42' });
  fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Ver ficha 43' }));
  await screen.findByText('Registro ficticio');
  expect(screen.getByRole('button', { name: 'Siguiente' })).toBeDisabled();
});

it('usa la versión y conserva la fuente cuando corrige observaciones', async () => {
  const source = { schema_version: '1.0', responsabilidades: { es_pastor_sede: false } };
  const detail = {
    ficha_id: 45, version: 2, fecha_papel: null, observaciones: null,
    datos_fuente: source, puede_editar: true,
  };
  mockApi([
    {
      method: 'GET', path: '/api/v1/personas?pagina=1',
      response: () => jsonResponse(200, {
        pagina: 1, tamano: 25, total: 1,
        items: [{ ficha_id: 45, nombres: 'Ficha ficticia', presbiterio_id: 1, sede_id: 2, created_by: 3 }],
      }),
    },
    { method: 'GET', path: '/api/v1/fichas/45', response: () => jsonResponse(200, detail) },
    {
      method: 'PATCH', path: '/api/v1/fichas/45', response: (init) => {
        expect(JSON.parse(String(init?.body))).toEqual({
          version: 2, datos_fuente: source, observaciones: 'Observación de prueba',
        });
        return jsonResponse(200, { ...detail, version: 3, observaciones: 'Observación de prueba' });
      },
    },
  ]);
  render(<PersonaConsultation />);
  fireEvent.click(screen.getByRole('button', { name: 'Consultar' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Ver ficha 45' }));
  fireEvent.change(await screen.findByLabelText('Corregir observaciones'), {
    target: { value: 'Observación de prueba' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Guardar observaciones' }));
  await screen.findByText('Observaciones guardadas.');
  expect(screen.getByText('Observación de prueba', { selector: 'dd' })).toBeInTheDocument();
});
