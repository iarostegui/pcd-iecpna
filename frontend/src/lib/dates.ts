export const minimumDate = '1900-01-01';

export function yesterdayInLima(now = new Date()): string {
  const parts = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Lima', dateStyle: 'short' }).format(now);
  const day = new Date(parts + 'T00:00:00Z');
  day.setUTCDate(day.getUTCDate() - 1);
  return day.toISOString().slice(0, 10);
}

export function captureDateError(input: HTMLInputElement, birth = ''): string {
  const { value, validity } = input;
  if (validity.badInput) return 'Completa una fecha válida en el calendario.';
  if (!value) return '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return 'Ingresa un año de cuatro dígitos.';
  if (value < minimumDate) return 'La fecha debe ser igual o posterior al 01/01/1900.';
  if (value > yesterdayInLima()) return 'La fecha debe ser de ayer o anterior (hora de Lima).';
  if (birth && value < birth) return 'La fecha debe ser igual o posterior al nacimiento.';
  return '';
}

export function dateRangeError(data: FormData): string {
  const from = String(data.get('desde') ?? '');
  const until = String(data.get('hasta') ?? '');
  if ([from, until].some(value => value && !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value))) {
    return 'Indica fechas con años de cuatro dígitos entre 1000 y 9999.';
  }
  return from && until && from > until ? 'La fecha final debe ser igual o posterior a la inicial.' : '';
}
