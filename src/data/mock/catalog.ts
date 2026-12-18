import { ApiError } from '../../core/types';
import type { AppointmentLine } from '../../core/types';
import { getState } from './store';

/** Copia los servicios pedidos (deben estar activos). */
export function resolveLines(serviceIds: string[]): AppointmentLine[] {
  const unique = [...new Set(serviceIds ?? [])];
  if (!unique.length) throw new ApiError('invalid', 'Elegí al menos un servicio.');
  const catalog = getState().admin.services;
  return unique.map((id) => {
    const s = catalog.find((x) => x.id === id && x.active);
    if (!s) throw new ApiError('invalid', 'Uno de los servicios ya no está disponible.');
    return { serviceId: s.id, name: s.name, price: s.price, minutes: s.minutes };
  });
}

export const sum = (lines: AppointmentLine[], f: 'price' | 'minutes'): number => lines.reduce((a, l) => a + l[f], 0);
