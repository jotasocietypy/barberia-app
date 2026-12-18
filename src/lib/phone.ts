import { COUNTRIES, type Country } from '@/core/constants';

export const countryOf = (id: string): Country => COUNTRIES.find((c) => c.id === id) ?? COUNTRIES[0];

/** Solo dígitos del número nacional (sin ceros iniciales, salvo EE. UU./Canadá). */
export const nationalDigits = (value: string, country: Country): string => {
  const d = String(value).replace(/\D/g, '');
  return country.id === 'US' ? d : d.replace(/^0+/, '');
};

/** Ayuda de formulario (no es seguridad): largo razonable de un número nacional. */
export const isPlausiblePhone = (digits: string): boolean => digits.length >= 7 && digits.length <= 13;

/** Número completo para wa.me. Argentina lleva un 9 intermedio para celulares. */
export const fullWhatsapp = (country: Country, digits: string): string =>
  country.id === 'AR' ? (/^9\d{10}$/.test(digits) ? '54' + digits : '549' + digits) : country.prefix + digits;

/**
 * Normaliza un teléfono: número nacional (solo dígitos, sin ceros iniciales salvo EE. UU./Canadá) y número
 * completo con código de país (el que se usa para wa.me y para contar el límite de turnos por teléfono).
 * Devuelve null si el país no existe; `{ national: '', whatsapp: '' }` si no se escribió ningún dígito.
 */
export function normalizePhone(countryId: string, raw: string): { national: string; whatsapp: string } | null {
  const country = COUNTRIES.find((c) => c.id === countryId);
  if (!country) return null;
  const national = nationalDigits(String(raw ?? ''), country);
  if (!national) return { national: '', whatsapp: '' };
  return { national, whatsapp: fullWhatsapp(country, national) };
}
