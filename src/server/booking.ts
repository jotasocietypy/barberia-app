import 'server-only';
import { ApiError } from '@/core/types';
import type {
  AppointmentCode, AppointmentLine, AppointmentStatus, Availability, AvailabilityQuery, BarberChoice,
  CreateBookingInput, DateKey, OpenDaysQuery, PublicAppointment, RescheduleInput,
} from '@/core/types';
import type { Database } from '@/data/supabase/database.types';
import { isValidEmail } from '@/lib/format';
import { isPlausiblePhone, normalizePhone } from '@/lib/phone';
import { hashCode, looksLikeCode, makeCode } from './code';
import { serviceDb, type Db } from './db';
import { fromDbError } from './errors';

/**
 * Reservas del cliente (sin login), del lado del servidor.
 *
 * Reparto: las REGLAS y lo ATÓMICO viven en funciones de la base (supabase/migrations/*_availability.sql
 * y *_booking.sql), probadas con pgTAP. Acá solo se valida la forma de los datos, se genera el código del
 * enlace, se normaliza el teléfono y se traduce la respuesta a los tipos que usan las pantallas.
 *
 * Todavía no lo llama ninguna pantalla: en el paso 5 se conecta detrás de rutas del servidor, que además
 * aplican el anti-bot (Turnstile) y el límite de pedidos por IP (Upstash) antes de llegar acá.
 * Las rutas públicas tienen que forzar `channel: 'online'`; 'counter' es solo para el panel con sesión.
 */

type View = Database['public']['CompositeTypes']['public_appointment_view'];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

const invalid = (message = 'Los datos no son válidos.') => new ApiError('invalid', message);

/** Las funciones de la base aceptan null ("el primero libre"); los tipos generados no lo reflejan. */
const nullable = (value: string | null): string => value as string;

function barberParam(choice: BarberChoice): string | null {
  if (choice === 'any') return null;
  if (typeof choice !== 'string' || !UUID.test(choice)) throw invalid('Ese barbero no existe.');
  return choice;
}

function checkDate(date: DateKey): void {
  // El formato y que el día exista (2027-02-30 no): si no, la base respondería con un error técnico.
  const ms = typeof date === 'string' && DATE.test(date) ? Date.parse(`${date}T00:00:00Z`) : NaN;
  if (Number.isNaN(ms) || new Date(ms).toISOString().slice(0, 10) !== date) throw invalid('La fecha no es válida.');
}

function checkSlot(date: DateKey, start: number): void {
  checkDate(date);
  if (!Number.isInteger(start) || start < 0 || start >= 1440) throw invalid('Ese horario no es válido.');
}

function checkServices(ids: string[]): void {
  if (!Array.isArray(ids) || ids.length === 0 || ids.length > 20 || !ids.every((id) => typeof id === 'string' && UUID.test(id))) {
    throw invalid('Elegí al menos un servicio.');
  }
}

function toPublic(v: View, code: AppointmentCode): PublicAppointment {
  const lines = (Array.isArray(v.lines) ? v.lines : []) as unknown as (Omit<AppointmentLine, 'serviceId'> & { serviceId: string | null })[];
  return {
    code,
    date: v.date ?? '',
    start: v.start_min ?? 0,
    barberId: v.barber_id ?? '',
    barberName: v.barber_name ?? 'Sin asignar',
    lines: lines.map((l) => ({ serviceId: l.serviceId ?? '', name: l.name, price: Number(l.price), minutes: l.minutes })),
    totalPrice: Number(v.total_price ?? 0),
    totalMinutes: v.total_minutes ?? 0,
    customerName: v.customer_name ?? '',
    status: (v.status ?? 'cancelled') as AppointmentStatus,
    rescheduleCount: v.reschedule_count ?? 0,
    isPast: v.is_past ?? true,
    minutesLeft: v.minutes_left ?? 0,
    canCancel: v.can_cancel ?? false,
    canReschedule: v.can_reschedule ?? false,
  };
}

function single(rows: View[] | null, code: AppointmentCode): PublicAppointment {
  if (!rows?.length) throw new ApiError('not_found', 'No encontramos este turno.');
  return toPublic(rows[0], code);
}

export function bookingService(db: Db = serviceDb()) {
  /** Id del turno real de ese enlace (para no bloquearse a sí mismo al reprogramar), o null. */
  async function appointmentIdByCode(tenantId: string, code: AppointmentCode): Promise<string | null> {
    if (!looksLikeCode(code)) return null;
    const { data, error } = await db.rpc('get_appointment_by_code', { p_tenant: tenantId, p_code_hash: hashCode(code) });
    if (error) throw fromDbError(error);
    return data?.[0]?.appointment_id ?? null;
  }

  return {
    /** Días con atención entre `from` y `to` (recortado a hoy … hoy + anticipación máxima). */
    async getOpenDays(tenantId: string, q: OpenDaysQuery): Promise<DateKey[]> {
      checkDate(q.from);
      checkDate(q.to);
      const { data, error } = await db.rpc('get_open_days', {
        p_tenant: tenantId, p_barber: nullable(barberParam(q.barberId)), p_from: q.from, p_to: q.to,
      });
      if (error) throw fromDbError(error);
      return (data ?? []).map((r) => r.day);
    },

    /** Horarios del día para esos servicios; los que no se pueden tomar vienen con `free: false`. */
    async getAvailability(tenantId: string, q: AvailabilityQuery): Promise<Availability> {
      checkDate(q.date);
      checkServices(q.serviceIds);
      const exclude = q.ignoreAppointmentCode ? await appointmentIdByCode(tenantId, q.ignoreAppointmentCode) : null;
      const { data, error } = await db.rpc('get_availability', {
        p_tenant: tenantId, p_barber: nullable(barberParam(q.barberId)), p_date: q.date, p_service_ids: q.serviceIds,
        p_channel: q.channel ?? 'online', ...(exclude ? { p_exclude_appointment: exclude } : {}),
      });
      if (error) throw fromDbError(error);
      return { date: q.date, slots: (data ?? []).map((r) => ({ start: r.start_min, free: r.free })) };
    },

    /**
     * Reserva: valida, toma el horario y confirma en una sola operación. No se aparta nada antes: el horario
     * queda libre para todos hasta que alguien confirma, y gana el primero (los demás reciben 'slot_taken').
     * El correo, si viene, solo sirve para mandar el enlace (paso de correos): no se guarda.
     */
    async createBooking(tenantId: string, input: CreateBookingInput): Promise<PublicAppointment> {
      checkSlot(input.date, input.start);
      checkServices(input.serviceIds);
      const name = String(input.customerName ?? '').trim();
      if (!name) throw invalid('Poné tu nombre.');
      const phone = normalizePhone(input.countryId, input.phone);
      if (!phone || !isPlausiblePhone(phone.national)) throw invalid('Poné un número de teléfono válido.');
      if (input.email && !isValidEmail(input.email.trim())) throw invalid('Poné un correo válido.');
      const code = makeCode();
      const { data, error } = await db.rpc('create_booking', {
        p_tenant: tenantId, p_barber: nullable(barberParam(input.barberId)), p_date: input.date, p_start: input.start,
        p_service_ids: input.serviceIds, p_code_hash: hashCode(code), p_customer_name: name,
        p_customer_phone: phone.national, p_customer_whatsapp: phone.whatsapp,
      });
      if (error) throw fromDbError(error);
      return single(data, code);
    },

    /** Turno del enlace, o null si no existe. */
    async getAppointmentByCode(tenantId: string, code: AppointmentCode): Promise<PublicAppointment | null> {
      if (!looksLikeCode(code)) return null;
      const { data, error } = await db.rpc('get_appointment_by_code', { p_tenant: tenantId, p_code_hash: hashCode(code) });
      if (error) throw fromDbError(error);
      return data?.length ? toPublic(data[0], code) : null;
    },

    /** Cancela desde el enlace (hasta 1 hora antes, o en los 10 minutos siguientes a reservar). */
    async cancelByCode(tenantId: string, code: AppointmentCode): Promise<PublicAppointment> {
      if (!looksLikeCode(code)) throw new ApiError('not_found', 'No encontramos este turno.');
      const { data, error } = await db.rpc('cancel_by_code', { p_tenant: tenantId, p_code_hash: hashCode(code) });
      if (error) throw fromDbError(error);
      return single(data, code);
    },

    /** Reprograma desde el enlace. Atómico: si el horario nuevo se ocupó, el turno conserva el suyo. */
    async rescheduleByCode(tenantId: string, code: AppointmentCode, input: RescheduleInput): Promise<PublicAppointment> {
      if (!looksLikeCode(code)) throw new ApiError('not_found', 'No encontramos este turno.');
      checkSlot(input.date, input.start);
      const { data, error } = await db.rpc('reschedule_by_code', {
        p_tenant: tenantId, p_code_hash: hashCode(code), p_barber: nullable(barberParam(input.barberId)),
        p_date: input.date, p_start: input.start,
      });
      if (error) throw fromDbError(error);
      return single(data, code);
    },
  };
}

export type BookingService = ReturnType<typeof bookingService>;
