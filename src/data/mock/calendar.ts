import type { Appointment, CashMovement, DateKey } from '../../core/types';
import { startMs } from '../../lib/dates';
import { sampleAppointments, sampleMovements } from './sample';
import { getState, type StoredAppointment, type StoredMovement } from './store';

/** Acceso unificado a turnos y movimientos (de relleno + guardados). */

export const findAppointment = (id: string): StoredAppointment | Appointment | undefined => {
  const real = getState().appointments.find((a) => a.id === id);
  if (real) return real;
  const m = /^s(\d{4}-\d{2}-\d{2})/.exec(id);
  return m ? sampleAppointments(m[1]).find((a) => a.id === id) : undefined;
};

/** Turnos del día que no están cancelados, ordenados por hora. */
export const activeAppointmentsOn = (date: DateKey): Appointment[] =>
  [...sampleAppointments(date), ...getState().appointments.filter((a) => a.date === date && a.status !== 'cancelled')].sort(
    (a, b) => a.start - b.start,
  );

export const endMs = (a: Pick<Appointment, 'date' | 'start' | 'totalMinutes'>): number =>
  startMs(a.date, a.start) + a.totalMinutes * 60_000;

/** Movimientos vigentes (no anulados) del día, ordenados por hora. */
export const validMovementsOn = (date: DateKey): CashMovement[] =>
  [...sampleMovements(date), ...getState().movements.filter((m) => m.date === date && !m.voidedAt)].sort(
    (a, b) => a.minute - b.minute,
  );

export const findMovement = (id: string): StoredMovement | undefined => getState().movements.find((m) => m.id === id);

/** ¿Tiene una venta vigente vinculada? (las ventas de relleno existen mientras el turno de relleno haya terminado) */
export const isCharged = (a: Pick<Appointment, 'id' | 'date' | 'isSample'>): boolean =>
  a.isSample
    ? sampleMovements(a.date).some((m) => m.type === 'sale' && m.appointmentId === a.id)
    : getState().movements.some((m) => m.type === 'sale' && m.appointmentId === a.id && !m.voidedAt);
