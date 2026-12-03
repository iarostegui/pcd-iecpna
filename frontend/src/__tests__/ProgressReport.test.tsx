import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import ProgressReport from '../components/ProgressReport';
import { jsonResponse, mockApi } from '../test/apiMock';

it('muestra altas y correcciones por sede para el período seleccionado', async () => {
  mockApi([{
    method: 'GET', path: '/api/v1/reportes/avance?desde=2026-11-01&hasta=2026-11-30',
    response: () => jsonResponse(200, { filas: [{
      presbiterio: 'Presbiterio ficticio', sede: 'Sede de prueba', sede_id: 9, altas_persona: 10,
      altas_gc: 2, correcciones: 3, ultima_alta: '2026-11-10', ultimo_digitador: 'DIG-QA',
      ultima_correccion: '2026-11-11', ultimo_editor: 'ADMIN-QA',
    }] }),
  }]);
  render(<ProgressReport />);
  fireEvent.change(screen.getByLabelText('Desde'), { target: { value: '2026-11-01' } });
  fireEvent.change(screen.getByLabelText('Hasta'), { target: { value: '2026-11-30' } });
  fireEvent.click(screen.getByRole('button', { name: 'Consultar avance' }));
  await screen.findByRole('rowheader', { name: 'Sede de prueba' });
  expect(screen.getByRole('cell', { name: '10' })).toBeInTheDocument();
  expect(screen.getByRole('cell', { name: 'ADMIN-QA' })).toBeInTheDocument();
});
