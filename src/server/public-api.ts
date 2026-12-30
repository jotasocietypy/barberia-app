import 'server-only';
import { ApiError, type ApiErrorCode } from '@/core/types';
import { isValidEmail } from '@/lib/format';
import { tenantBrand } from './auth/helpers';
import { requestOrigin, requestSlug } from './auth/session';
import { bookingService } from './booking';
import { sendAppointmentLink } from './booking-mail';
import { serviceDb } from './db';
import { tenantIdBySlug } from './tenants';

/**
 * Lo que puede pedir un cliente SIN iniciar sesión. Única puerta: `POST /api/public/<acción>`.
 *
 * Todo lo que llega es de afuera: se copia campo por campo, con su tipo, y nada más pasa a la base.
 *
 * FALTA (paso 3, parte 2): anti-bot (Turnstile) y límite por IP (Upstash). Van en `runPublicAction`, antes de
 * ejecutar la acción. Hasta entonces la reserva no se publica en internet.
 */

type Body = Record<string, unknown>;

const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const num = (v: unknown): number => (typeof v === 'number' ? v : NaN);
const strings = (v: unknown): string[] => (Array.isArray(v) ? v.map(str) : []);

const svc = () => bookingService();

const ACTIONS: Record<string, (tenant: string, b: Body) => Promise<unknown>> = {
  'open-days': (tenant, b) => svc().getOpenDays(tenant, { barberId: str(b.barberId), from: str(b.from), to: str(b.to) }),

  availability: (tenant, b) =>
    svc().getAvailability(tenant, {
      date: str(b.date),
      barberId: str(b.barberId),
      serviceIds: strings(b.serviceIds),
      ignoreAppointmentCode: str(b.ignoreAppointmentCode) || undefined,
      channel: 'online', // nunca 'counter' desde afuera
    }),

  book: async (tenant, b) => {
    const email = str(b.email).trim().slice(0, 254);
    const appointment = await svc().createBooking(tenant, {
      serviceIds: strings(b.serviceIds),
      barberId: str(b.barberId),
      date: str(b.date),
      start: num(b.start),
      customerName: str(b.customerName),
      countryId: str(b.countryId),
      phone: str(b.phone),
      email: email || undefined,
    });
    if (!email) return appointment;
    // El turno ya está tomado: un problema con el correo no puede hacer parecer que la reserva falló.
    const sent = await sendAppointmentLink(serviceDb(), appointment, email, await tenantBrand(), await requestOrigin()).catch(() => 'failed');
    return { ...appointment, emailSent: sent === 'sent' };
  },

  appointment: (tenant, b) => svc().getAppointmentByCode(tenant, str(b.code)),

  cancel: (tenant, b) => svc().cancelByCode(tenant, str(b.code)),

  reschedule: (tenant, b) =>
    svc().rescheduleByCode(tenant, str(b.code), { barberId: str(b.barberId), date: str(b.date), start: num(b.start) }),

  'send-link': async (tenant, b) => {
    const email = str(b.email).trim();
    if (email.length > 254 || !isValidEmail(email)) throw new ApiError('invalid', 'Poné un correo válido.');
    const appointment = await svc().getAppointmentByCode(tenant, str(b.code));
    if (!appointment) throw new ApiError('not_found', 'No encontramos este turno.');
    if (appointment.status !== 'confirmed' || appointment.isPast) throw new ApiError('not_allowed', 'Este turno ya no está vigente.');
    const result = await sendAppointmentLink(serviceDb(), appointment, email, await tenantBrand(), await requestOrigin());
    if (result === 'limited') throw new ApiError('limit_reached', 'Ya mandamos un correo hace un momento. Esperá un minuto y probá de nuevo.');
    if (result === 'failed') throw new Error('No se pudo mandar el correo.');
    return null;
  },
};

const STATUS: Partial<Record<ApiErrorCode, number>> = { not_found: 404, not_allowed: 403, slot_taken: 409, limit_reached: 429 };

/** Respuesta de error: el código y el texto de un `ApiError`, o un mensaje genérico sin detalles técnicos. */
export function errorResponse(e: unknown): Response {
  const headers = { 'Cache-Control': 'no-store' };
  if (e instanceof ApiError) {
    return Response.json({ error: { code: e.code, message: e.message } }, { status: STATUS[e.code] ?? 400, headers });
  }
  console.error('[api pública]', (e as Error)?.message);
  return Response.json({ error: { code: null, message: 'Error inesperado. Probá de nuevo en un momento.' } }, { status: 500, headers });
}

const MAX_BODY = 10_000;

export async function runPublicAction(action: string, request: Request): Promise<Response> {
  try {
    const handler = Object.hasOwn(ACTIONS, action) ? ACTIONS[action] : null;
    if (!handler) throw new ApiError('not_found', 'No existe.');
    // Exigir JSON impide que otra página web dispare pedidos con un formulario común.
    if (!request.headers.get('content-type')?.startsWith('application/json')) throw new ApiError('invalid', 'Los datos no son válidos.');
    const raw = await request.text();
    let body: unknown = null;
    try {
      if (raw.length <= MAX_BODY) body = JSON.parse(raw);
    } catch {
      /* queda null: se rechaza abajo */
    }
    if (!body || typeof body !== 'object') throw new ApiError('invalid', 'Los datos no son válidos.');
    const tenant = await tenantIdBySlug(serviceDb(), await requestSlug());
    return Response.json({ data: await handler(tenant, body as Body) }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    return errorResponse(e);
  }
}
