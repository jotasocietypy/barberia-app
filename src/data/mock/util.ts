import { COUNTRIES } from '../../core/constants';

export const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

export const uid = (prefix: string, nowMs: number): string =>
  prefix + nowMs.toString(36) + Math.random().toString(36).slice(2, 6);

/** Solo dígitos del número nacional (sin ceros iniciales, salvo EE. UU./Canadá). */
export function normalizePhone(countryId: string, raw: string): { national: string; whatsapp: string } | null {
  const country = COUNTRIES.find((c) => c.id === countryId);
  if (!country) return null;
  const digits = String(raw ?? '').replace(/\D/g, '');
  const national = country.id === 'US' ? digits : digits.replace(/^0+/, '');
  if (!national) return { national: '', whatsapp: '' };
  const whatsapp =
    country.id === 'AR'
      ? /^9\d{10}$/.test(national)
        ? '54' + national
        : '549' + national
      : country.prefix + national;
  return { national, whatsapp };
}

export const isPlausiblePhone = (digits: string): boolean => digits.length >= 7 && digits.length <= 13;

export const MET_MAP = { ef: 'cash', tr: 'transfer', ta: 'card' } as const;
