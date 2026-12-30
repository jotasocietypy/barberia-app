import { ApiError, type ApiErrorCode, type PublicSite } from '@/core/types';
import type { PublicApi } from '../api';

/** Pide algo al servidor. Los errores de negocio llegan como `ApiError`; los de red o del servidor, como `Error`. */
async function call<T>(url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, {
    signal: AbortSignal.timeout(20_000),
    ...(body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  });
  const json = (await res.json().catch(() => null)) as { data?: T; error?: { code: ApiErrorCode | null; message: string } } | null;
  if (json?.error?.code) throw new ApiError(json.error.code, json.error.message);
  if (!res.ok || !json || !('data' in json)) throw new Error('El servidor no respondió bien.');
  return json.data as T;
}

const act = <T>(action: string, body: unknown): Promise<T> => call<T>(`/api/public/${action}`, body);

/** Implementación real de las páginas públicas: habla con `src/server/public-api.ts`. */
export function createHttpApi(): PublicApi {
  return {
    getSite: () => call<PublicSite>('/api/site'),
    getOpenDays: (q) => act('open-days', q),
    getAvailability: (q) => act('availability', q),
    createBooking: (input) => act('book', input),
    getAppointmentByCode: (code) => act('appointment', { code }),
    cancelAppointment: (code) => act('cancel', { code }),
    rescheduleAppointment: (code, input) => act('reschedule', { code, ...input }),
    sendLinkByEmail: (code, email) => act('send-link', { code, email }),
    // Solo las fotos incluidas con la app; las subidas llegan con Storage (paso 5, parte 3).
    imageSrc: (id) => (id?.startsWith('b:') ? `/img/${id.slice(2)}.jpg` : ''),
  };
}
