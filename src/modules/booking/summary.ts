import type { AppointmentLine, Service } from '@/core/types';

export interface Summary {
  lines: AppointmentLine[];
  /** Solo como referencia en pantalla: el back recalcula al confirmar. */
  totalPrice: number;
  totalMinutes: number;
  /** "Corte + Barba". */
  names: string;
}

export const summarize = (lines: AppointmentLine[]): Summary => ({
  lines,
  totalPrice: lines.reduce((a, l) => a + l.price, 0),
  totalMinutes: lines.reduce((a, l) => a + l.minutes, 0),
  names: lines.map((l) => l.name).join(' + '),
});

export const linesOfServices = (services: Service[]): AppointmentLine[] =>
  services.map((s) => ({ serviceId: s.id, name: s.name, price: s.price, minutes: s.minutes }));
