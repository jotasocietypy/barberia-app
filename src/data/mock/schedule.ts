import type { Barber, DateKey, DayHours, Minutes, ShopDayHours } from '../../core/types';
import { parseDateKey } from '../../lib/dates';
import { getState } from './store';

/** Horario que se muestra para un día en que no trabaja nadie. */
const CLOSED_OPEN = 600;
const CLOSED_CLOSE = 1200;

export const weekdayOf = (date: DateKey): number => parseDateKey(date).getDay();

export const team = (): Barber[] => getState().admin.team;
export const findBarber = (id: string): Barber | undefined => team().find((b) => b.id === id);

const workingOnWeekday = (w: number): Barber[] => team().filter((b) => b.active && b.hours[w]?.on);

/** Barberos activos que trabajan ese día (en el orden del equipo). */
export const workingBarbers = (date: DateKey): Barber[] => workingOnWeekday(weekdayOf(date));

/** Horario del local un día de la semana: del primer barbero que abre al último que cierra. */
export function shopHoursOnWeekday(w: number): ShopDayHours {
  const list = workingOnWeekday(w);
  if (!list.length) return { on: false, open: CLOSED_OPEN, close: CLOSED_CLOSE };
  return {
    on: true,
    open: Math.min(...list.map((b) => b.hours[w].open)),
    close: Math.max(...list.map((b) => b.hours[w].close)),
  };
}

export const shopHours = (date: DateKey): ShopDayHours => shopHoursOnWeekday(weekdayOf(date));

export const weekHours = (): ShopDayHours[] => [0, 1, 2, 3, 4, 5, 6].map(shopHoursOnWeekday);

export const hoursOf = (b: Barber, date: DateKey): DayHours | undefined => b.hours[weekdayOf(date)];

/** ¿El turno entra dentro del horario del barbero ese día? */
export const inBarberHours = (b: Barber, date: DateKey, start: Minutes, len: Minutes): boolean => {
  const h = hoursOf(b, date);
  return !!h && h.on && start >= h.open && start + len <= h.close;
};

/** Suma de minutos disponibles de todos los barberos activos ese día. */
export const capacityMinutes = (date: DateKey): number =>
  workingBarbers(date).reduce((s, b) => s + (hoursOf(b, date)!.close - hoursOf(b, date)!.open), 0);
