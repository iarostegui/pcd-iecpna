import { fireEvent, render, screen, within } from '@testing-library/react';
import { expect, it } from 'vitest';
import ProgressDashboard from '../components/ProgressDashboard';
import { jsonResponse, mockApi } from '../test/apiMock';

const empty = {
  presbiterio_id: 1, presbiterio: 'Lima', presbiterio_codigo: 'LIM',
  personas: 0, lideres: 0, primera_persona: null, ultima_persona: null,
  ultimo_lider: null, dias_actividad: 0, participa_hoy: 0, digitadores_hoy: 0,
  digitadores_semana: 0, sin_geo: 0, asignados: 5, nunca: 5, dni_duplicados: 0, dias: {},
};

it('clasifica sedes a los 14 días y aplica los filtros a las métricas', async () => {
  mockApi([{
    method: 'GET', path: '/api/v1/reportes/resumen-avance',
    response: () => jsonResponse(200, { hoy: '2026-12-07', filas: [
      { ...empty, sede_id: 1, sede: 'Pendiente' },
      { ...empty, sede_id: 2, sede: 'Parada', personas: 3, lideres: 1, ultima_persona: '2026-11-23' },
      { ...empty, sede_id: 3, sede: 'Reciente', personas: 1, ultima_persona: '2026-11-24' },
      { ...empty, sede_id: 4, sede: 'Nueva', presbiterio_id: 2, presbiterio: 'Nacional',
        presbiterio_codigo: 'NAC', personas: 2, lideres: 1, ultima_persona: '2026-12-07',
        participa_hoy: 1, digitadores_hoy: 1, dias: { '2026-12-07': [2, 1] } },
    ] }),
  }]);
  render(<ProgressDashboard />);

  const rank = await screen.findByRole('table', { name: 'Ranking de inactividad por presbiterio y sede' });
  expect(within(rank).getByRole('row', { name: /Parada.*14.*Paralizada/ })).toBeInTheDocument();
  expect(within(rank).getByRole('row', { name: /Reciente.*13.*Registrando/ })).toBeInTheDocument();
  expect(within(rank).getByRole('row', { name: /Pendiente.*No empieza/ })).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Ver sedes paralizadas' }));
  expect(screen.getByRole('table', { name: 'Listado de sedes paralizadas' })).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Presbiterio', { selector: 'select' }), { target: { value: '2' } });
  expect(within(rank).queryByText('Parada')).not.toBeInTheDocument();
  expect(within(rank).getByText('Nueva')).toBeInTheDocument();
  expect(screen.getByText('Personas registradas hoy').nextElementSibling).toHaveTextContent('2');
  expect(screen.getByText('Líderes GC registrados hoy').nextElementSibling).toHaveTextContent('1');
  expect(screen.getByText('Personas registradas', { exact: true }).nextElementSibling).toHaveTextContent('2');
  expect(screen.queryByRole('option', { name: /Parada/ })).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Restablecer filtros' }));
  expect(within(rank).getByText('Parada')).toBeInTheDocument();
});
