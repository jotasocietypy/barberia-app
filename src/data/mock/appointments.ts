import { ApiError } from '../../core/types';
import type {
  Agenda, AgendaItem, Appointment, AppointmentCode, AppointmentLine, CreateBookingInput,
  CreateCounterAppointmentInput, DateKey, PublicAppointment, RescheduleInput,
} from '../../core/types';
import { startMs } from '../../lib/dates';
import { isValidEmail } from '../../lib/format';
import { placeSlot } from './availability';
import { resolveLines, sum } from './catalog';
import { activeAppointmentsOn, endMs, findAppointment, isCharged } from './calendar';
import { now, nowIso } from './clock';
import { hashCode, makeCode } from './hash';
import { MS_MIN, RULES } from './rules';
import { capacityMinutes, findBarber, shopHours } from './schedule';
import { isSampleId } from './sample';
import { getState, saveAppointments, saveSampleAttended, type StoredAppointment } from './store';
import { isPlausiblePhone, normalizePhone, uid } from './util';

const MAX_ACTIVE_PER_PHONE = 2;

/* ───────────── Validaciones compartidas ───────────── */

function cleanName(raw: string): string {
  const name = String(raw ?? '').trim().slice(0, 80);
  if (!name) throw new ApiError('invalid', 'Poné tu nombre.');
  return name;
}


function newRecord(
  source: 'online' | 'counter', input: { date: DateKey; start: number; customerName: string },
  lines: AppointmentLine[], barberId: string, phone: { national: string; whatsapp: string },
): StoredAppointment {
  const t = now();
  return {
    id: uid('t', t), date: input.date, start: input.start, barberId, lines,
    totalPrice: sum(lines, 'price'), totalMinutes: sum(lines, 'minutes'),
    customerName: input.customerName, customerPhone: phone.national, whatsapp: phone.whatsapp,
    source, status: 'confirmed', rescheduleCount: 0, createdAt: new Date(t).toISOString(), isSample: false,
  };
}

/* ───────────── Vista pública (enlace) ───────────── */

const OPEN_STATES = ['confirmed'];

export function toPublic(a: StoredAppointment, code: AppointmentCode): PublicAppointment {
  const t = now();
  const leftMs = startMs(a.date, a.start) - t;
  const past = endMs(a) <= t;
  const open = OPEN_STATES.includes(a.status) && !past;
  const lead = RULES.cancelLeadMinutes * MS_MIN;
  return {
    code, date: a.date, start: a.start, barberId: a.barberId, barberName: findBarber(a.barberId)?.name ?? 'Sin asignar',
    lines: a.lines.map((l) => ({ ...l })), totalPrice: a.totalPrice, totalMinutes: a.totalMinutes,
    customerName: a.customerName, status: a.status, rescheduleCount: a.rescheduleCount,
    isPast: past, minutesLeft: Math.floor(leftMs / MS_MIN),
    canCancel: open && (leftMs >= lead || t - Date.parse(a.createdAt) <= RULES.cancelGraceMinutes * MS_MIN),
    canReschedule: open && leftMs >= lead && a.rescheduleCount < RULES.maxReschedules,
  };
}

export async function idForCode(code: AppointmentCode): Promise<string | undefined> {
  return (await byCode(code))?.id;
}

async function byCode(code: AppointmentCode): Promise<StoredAppointment | null> {
  if (typeof code !== 'string' || !code) return null;
  const h = await hashCode(code);
  return getState().appointments.find((a) => a.codeHash === h) ?? null;
}

export async function getAppointmentByCode(code: AppointmentCode): Promise<PublicAppointment | null> {
  const a = await byCode(code);
  return a ? toPublic(a, code) : null;
}

export async function createBooking(input: CreateBookingInput): Promise<PublicAppointment> {
  const lines = resolveLines(input.serviceIds);
  const customerName = cleanName(input.customerName);
  const phone = normalizePhone(input.countryId, input.phone);
  if (!phone || !isPlausiblePhone(phone.national)) throw new ApiError('invalid', 'Poné un número de teléfono válido.');
  if (input.email && !isValidEmail(input.email.trim())) throw new ApiError('invalid', 'Poné un correo válido.');
  const code = makeCode();
  const codeHash = await hashCode(code);

  // Desde acá todo es síncrono: validar y guardar no se pueden intercalar con otra reserva.
  const t = now();
  const active = getState().appointments.filter(
    (a) => a.whatsapp === phone.whatsapp && OPEN_STATES.includes(a.status) && endMs(a) > t,
  ).length;
  if (active >= MAX_ACTIVE_PER_PHONE) {
    throw new ApiError('limit_reached', `Ya tenés ${MAX_ACTIVE_PER_PHONE} turnos activos con este número. Esperá a que pase alguno o cancelalo.`);
  }
  const barber = placeSlot(input.date, input.barberId, input.start, sum(lines, 'minutes'), 'online');
  const rec = newRecord('online', { ...input, customerName }, lines, barber.id, phone);
  rec.codeHash = codeHash;
  getState().appointments.push(rec);
  saveAppointments();
  return toPublic(rec, code);
}

export async function cancelAppointment(code: AppointmentCode): Promise<PublicAppointment> {
  const a = await byCode(code);
  if (!a) throw new ApiError('not_found', 'No encontramos este turno.');
  if (!toPublic(a, code).canCancel) {
    throw new ApiError('not_allowed', 'Ya no se puede cancelar desde acá. Escribile a la barbería y te ayudan.');
  }
  a.status = 'cancelled';
  a.cancelledAt = nowIso();
  saveAppointments();
  return toPublic(a, code);
}

export async function rescheduleAppointment(code: AppointmentCode, input: RescheduleInput): Promise<PublicAppointment> {
  const a = await byCode(code);
  if (!a) throw new ApiError('not_found', 'No encontramos este turno.');
  if (!toPublic(a, code).canReschedule) {
    throw new ApiError('not_allowed', 'Ya no se puede reprogramar desde acá. Escribile a la barbería y te ayudan.');
  }
  // Primero se verifica el horario nuevo (ignorando el propio turno); recién después se mueve.
  const barber = placeSlot(input.date, input.barberId, input.start, a.totalMinutes, 'online', a.id);
  a.date = input.date;
  a.start = input.start;
  a.barberId = barber.id;
  a.rescheduleCount += 1;
  a.rescheduledAt = nowIso();
  saveAppointments();
  return toPublic(a, code);
}

export async function sendLinkByEmail(_code: AppointmentCode, email: string): Promise<void> {
  if (!isValidEmail(String(email ?? '').trim())) throw new ApiError('invalid', 'Poné un correo válido.');
  // El mock no envía nada y el correo no se guarda.
}

/* ───────────── Panel ───────────── */

const strip = (a: StoredAppointment): Appointment => {
  const copy: StoredAppointment = { ...a };
  delete copy.codeHash;
  return copy;
};
const cashOn = (): boolean => getState().admin.modules.cash;

export async function createCounterAppointment(input: CreateCounterAppointmentInput): Promise<Appointment> {
  const lines = resolveLines(input.serviceIds);
  const customerName = cleanName(input.customerName);
  const phone = normalizePhone(input.countryId, input.phone ?? '');
  if (!phone || (phone.national && !isPlausiblePhone(phone.national))) {
    throw new ApiError('invalid', 'Poné un número válido o dejalo vacío.');
  }
  const barber = placeSlot(input.date, input.barberId, input.start, sum(lines, 'minutes'), 'counter');
  const rec = newRecord('counter', { ...input, customerName }, lines, barber.id, phone);
  getState().appointments.push(rec);
  saveAppointments();
  return strip(rec);
}

/** Cancela desde el panel: solo turnos confirmados que todavía no empezaron. El horario queda libre. */
export async function cancelAgendaAppointment(id: string): Promise<void> {
  const a = getState().appointments.find((x) => x.id === id);
  if (!a) {
    if (isSampleId(id)) throw new ApiError('not_allowed', 'Los turnos de ejemplo no se pueden cancelar.');
    throw new ApiError('not_found', 'No encontramos ese turno.');
  }
  if (a.status !== 'confirmed') throw new ApiError('not_allowed', 'Solo se pueden cancelar turnos confirmados.');
  if (startMs(a.date, a.start) <= now()) {
    throw new ApiError('not_allowed', 'Ese turno ya pasó. Si no vino, marcalo como "no se presentó".');
  }
  a.status = 'cancelled';
  a.cancelledAt = nowIso();
  saveAppointments();
}

/** Elimina un turno CANCELADO (no se puede deshacer; la pantalla pide confirmación antes). */
export async function deleteAppointment(id: string): Promise<void> {
  const st = getState();
  const i = st.appointments.findIndex((a) => a.id === id);
  if (i < 0) {
    if (isSampleId(id)) throw new ApiError('not_allowed', 'Los turnos de ejemplo no se pueden eliminar.');
    throw new ApiError('not_found', 'No encontramos ese turno.');
  }
  if (st.appointments[i].status !== 'cancelled') {
    throw new ApiError('not_allowed', 'Solo se pueden eliminar turnos cancelados. Cancelalo primero.');
  }
  st.appointments.splice(i, 1);
  saveAppointments();
}

export async function setAttended(id: string, attended: boolean): Promise<void> {
  const a = findAppointment(id);
  if (!a) throw new ApiError('not_found', 'No encontramos ese turno.');
  if (a.status === 'cancelled') throw new ApiError('not_allowed', 'Ese turno está cancelado.');
  if (!attended && cashOn() && isCharged(a)) {
    throw new ApiError('not_allowed', 'Ese turno tiene un cobro vigente. Anulá la venta primero.');
  }
  if (a.isSample) {
    getState().sampleAttended[id] = attended;
    saveSampleAttended();
    return;
  }
  const rec = a as StoredAppointment;
  if (attended) {
    rec.status = 'attended';
    rec.attendedAt = nowIso();
  } else {
    rec.status = 'confirmed';
    delete rec.attendedAt;
  }
  saveAppointments();
}

export async function getAgenda(date: DateKey): Promise<Agenda> {
  const shop = shopHours(date);
  const charged = cashOn();
  // Los cancelados también se muestran (tachados), para poder eliminarlos. No cuentan para nada más.
  const cancelled = getState().appointments.filter((a) => a.date === date && a.status === 'cancelled');
  const items: AgendaItem[] = [...activeAppointmentsOn(date), ...cancelled]
    .sort((x, y) => x.start - y.start)
    .map((a) => ({ ...strip(a as StoredAppointment), charged: charged && isCharged(a) }));
  return { date, isOpen: shop.on, openMin: shop.open, closeMin: shop.close, capacityMinutes: capacityMinutes(date), items };
}

export async function getBookedDays(from: DateKey, to: DateKey): Promise<DateKey[]> {
  const days = new Set(
    getState().appointments.filter((a) => a.source === 'online' && a.status !== 'cancelled' && a.date >= from && a.date <= to).map((a) => a.date),
  );
  return [...days].sort();
}
