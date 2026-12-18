import { countryOf, isPlausiblePhone, nationalDigits } from '@/lib/phone';
import { isValidEmail } from '@/lib/format';

/** Claves de localStorage de la maqueta: el navegador recuerda nombre, teléfono y país del cliente. */
const KEY_NAME = 'filo.fName';
const KEY_PHONE = 'filo.fPhone';
const KEY_COUNTRY = 'filo.cc';

export interface CustomerDraft {
  name: string;
  /** Tal como lo escribió la persona (con espacios, ceros, etc.). */
  phone: string;
  countryId: string;
  email: string;
}

export type RememberedField = 'name' | 'phone' | 'countryId';

const KEYS: Record<RememberedField, string> = { name: KEY_NAME, phone: KEY_PHONE, countryId: KEY_COUNTRY };

function readString(key: string, fallback: string): string {
  try {
    const raw = localStorage.getItem(key);
    const value: unknown = raw ? JSON.parse(raw) : fallback;
    return typeof value === 'string' ? value : fallback;
  } catch {
    return fallback;
  }
}

export function loadCustomerDraft(): CustomerDraft {
  if (typeof window === 'undefined') return { name: '', phone: '', countryId: 'PY', email: '' };
  return {
    name: readString(KEY_NAME, ''),
    phone: readString(KEY_PHONE, ''),
    countryId: countryOf(readString(KEY_COUNTRY, 'PY')).id,
    email: '',
  };
}

export function rememberCustomerField(field: RememberedField, value: string): void {
  try {
    localStorage.setItem(KEYS[field], JSON.stringify(value));
  } catch {
    // Sin lugar en el navegador: solo se pierde el recordatorio.
  }
}

export interface CustomerErrors {
  name: string;
  phone: string;
  email: string;
}

export interface CustomerCheck {
  ok: boolean;
  errors: CustomerErrors;
  /** id del primer campo con error (para darle foco). */
  focusId: string | null;
  /** Teléfono nacional, solo dígitos. */
  phoneDigits: string;
  name: string;
  email: string;
}

export const NO_ERRORS: CustomerErrors = { name: '', phone: '', email: '' };

/** Avisos de formulario: solo ayuda de uso, la validación real la hace el back. */
export function checkCustomer(draft: CustomerDraft): CustomerCheck {
  const name = draft.name.trim();
  const email = draft.email.trim();
  const phoneDigits = nationalDigits(draft.phone, countryOf(draft.countryId));
  const phoneOk = isPlausiblePhone(phoneDigits);
  const mailOk = !email || isValidEmail(email);
  const errors: CustomerErrors = {
    name: name ? '' : 'Poné tu nombre',
    phone: phoneOk ? '' : 'Poné un número válido',
    email: mailOk ? '' : 'Poné un correo válido o dejalo vacío',
  };
  const focusId = !name ? 'fName' : !phoneOk ? 'fPhone' : !mailOk ? 'fMail' : null;
  return { ok: focusId === null, errors, focusId, phoneDigits, name, email };
}
