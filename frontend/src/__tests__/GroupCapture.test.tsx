import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { api } from '../api/client';
import GroupCapture from '../components/GroupCapture';

vi.mock('../api/client', () => ({ api: { post: vi.fn(), get: vi.fn() } }));

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it('verifica un grupo existente y guarda la ficha para la Persona identificada', async () => {
  vi.mocked(api.post)
    .mockResolvedValueOnce({ id: 42, nombres: 'Líder', apellido_paterno: 'Prueba', apellido_materno: 'UAT' })
    .mockResolvedValueOnce({ ficha_id: 76 });
  vi.mocked(api.get).mockResolvedValueOnce([{ grupo_id: 7, nombre: 'Grupo A', lider_nombre: 'Líder Prueba UAT' }]);

  render(<GroupCapture />);
  expect(screen.queryByLabelText('Número de ficha')).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Número de documento del líder'), { target: { value: '00000042' } });
  fireEvent.click(screen.getByRole('button', { name: 'Buscar Persona' }));
  await screen.findByText('Líder: Líder Prueba UAT');
  expect(screen.queryByLabelText('Responsable')).not.toBeInTheDocument();

  fireEvent.change(screen.getByLabelText('Nombre del grupo'), { target: { value: 'Grupo A' } });
  fireEvent.change(screen.getByLabelText('¿El grupo ya existe?'), { target: { value: 'si' } });
  const save = screen.getByRole('button', { name: 'Guardar ficha de líder' });
  expect(save).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Verificar grupo y líder' }));
  await screen.findByText('Grupo A · Líder Prueba UAT');

  fireEvent.change(screen.getByLabelText('Capacidad aproximada'), { target: { value: '12' } });
  fireEvent.change(screen.getByLabelText('Cantidad aproximada de integrantes'), { target: { value: '4' } });
  fireEvent.click(save);
  await waitFor(() => expect(api.post).toHaveBeenLastCalledWith('/personas/42/grupos', {
    tipo_documento: 'DNI', numero_documento: '00000042', nombre: 'Grupo A',
    grupo_ya_existe: true, capacidad: 12, cantidad_integrantes_aprox: 4,
  }, { 'Idempotency-Key': expect.any(String) }));
  await screen.findByText('Ficha de líder #76 registrada.');
});


it('confirma y comunica el guardado al inicio en HTTP sin randomUUID', async () => {
  const randomValues = crypto.getRandomValues.bind(crypto);
  vi.stubGlobal('crypto', { getRandomValues: randomValues });
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
  const onSaved = vi.fn();
  vi.mocked(api.post)
    .mockResolvedValueOnce({ id: 42, nombres: 'Líder', apellido_paterno: 'Prueba', apellido_materno: 'UAT' })
    .mockResolvedValueOnce({ ficha_id: 76 });

  render(<GroupCapture onSaved={onSaved} />);
  fireEvent.change(screen.getByLabelText('Número de documento del líder'), { target: { value: '00000042' } });
  fireEvent.click(screen.getByRole('button', { name: 'Buscar Persona' }));
  await screen.findByText('Líder: Líder Prueba UAT');
  fireEvent.click(screen.getByRole('button', { name: 'Guardar ficha de líder' }));

  expect(confirm).toHaveBeenCalledWith('¿Confirmas que deseas guardar esta ficha de líder?');
  await waitFor(() => expect(onSaved).toHaveBeenCalledWith('Ficha de líder #76 registrada.'));
  expect(api.post).toHaveBeenLastCalledWith('/personas/42/grupos', {
    tipo_documento: 'DNI', numero_documento: '00000042',
  }, { 'Idempotency-Key': expect.stringMatching(/^[0-9a-f]{32}$/) });
});
