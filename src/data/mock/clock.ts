import { addDays, dateKey } from '../../lib/dates';
import type { DateKey, Minutes } from '../../core/types';

/** Único punto de acceso al reloj del mock. Las pruebas pueden reemplazarlo con `setNow`. */
let override: number | null = null;

export const now = (): number => override ?? Date.now();

/** Fija el reloj (ms desde epoch) o lo libera con `null`. Solo para pruebas. */
export const setNow = (ms: number | null): void => {
  override = ms;
};

export const today = (): DateKey => dateKey(new Date(now()));

export const nowMinutes = (): Minutes => {
  const d = new Date(now());
  return d.getHours() * 60 + d.getMinutes();
};

export const nowIso = (): string => new Date(now()).toISOString();

/** Último día reservable online: hoy + `days`. */
export const lastBookableDay = (days: number): DateKey => dateKey(addDays(new Date(now()), days));
