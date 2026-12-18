export { normalizePhone } from '../../lib/phone';

export const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

export const uid = (prefix: string, nowMs: number): string =>
  prefix + nowMs.toString(36) + Math.random().toString(36).slice(2, 6);

export { isPlausiblePhone } from '../../lib/phone';

export const MET_MAP = { ef: 'cash', tr: 'transfer', ta: 'card' } as const;
