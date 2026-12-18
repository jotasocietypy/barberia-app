import type { DateKey, Minutes } from '@/core/types';

const LOCALE = 'es-PY';

export const pad = (n: number): string => String(n).padStart(2, '0');

/** Fecha local → 'YYYY-MM-DD'. */
export const dateKey = (d: Date): DateKey => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** 'YYYY-MM-DD' → Date a medianoche local. */
export const parseDateKey = (k: DateKey): Date => {
  const [y, m, d] = k.split('-').map(Number);
  return new Date(y, m - 1, d);
};

/** Minutos desde medianoche → 'HH:MM'. */
export const formatMinutes = (m: Minutes): string => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;

export const startOfDay = (d: Date = new Date()): Date => {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
};

export const addDays = (d: Date, n: number): Date => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};

export const nowMinutes = (): Minutes => {
  const n = new Date();
  return n.getHours() * 60 + n.getMinutes();
};

export const capitalize = (s: string): string => s.replace(/^./, (c) => c.toUpperCase());

/** "jueves, 17 de diciembre". */
export const formatDay = (d: Date): string =>
  d.toLocaleDateString(LOCALE, { weekday: 'long', day: 'numeric', month: 'long' });

/** "diciembre de 2026". */
export const formatMonthYear = (d: Date): string => d.toLocaleDateString(LOCALE, { month: 'long', year: 'numeric' });

/** "17/12" */
export const formatShortDay = (k: DateKey): string => {
  const d = parseDateKey(k);
  return `${d.getDate()}/${d.getMonth() + 1}`;
};

/** Momento de inicio de un turno, en ms desde epoch. */
export const startMs = (date: DateKey, start: Minutes): number => parseDateKey(date).getTime() + start * 60_000;
