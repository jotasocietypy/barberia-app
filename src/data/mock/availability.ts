import { ApiError } from '../../core/types';
import type {
  Availability, AvailabilityQuery, Barber, BarberChoice, DateKey, Minutes, OpenDaysQuery, Slot,
} from '../../core/types';
import { addDays, dateKey, parseDateKey, startMs } from '../../lib/dates';
import { activeAppointmentsOn } from './calendar';
import { lastBookableDay, now, today } from './clock';
import { CLEANUP_MINUTES, MS_MIN, RULES } from './rules';
import { findBarber, inBarberHours, shopHours, workingBarbers } from './schedule';

export type Channel = 'online' | 'counter';

/** ¿Puede el barbero tomar un turno de `len` minutos a esa hora? (horario propio + sin solapamientos) */
export function isBarberFree(b: Barber, date: DateKey, start: Minutes, len: Minutes, ignoreId?: string): boolean {
  if (!b.active || !inBarberHours(b, date, start, len)) return false;
  const block = len + CLEANUP_MINUTES;
  return !activeAppointmentsOn(date).some(
    (t) =>
      t.barberId === b.id &&
      t.id !== ignoreId &&
      start < t.start + t.totalMinutes + CLEANUP_MINUTES &&
      t.start < start + block,
  );
}

/** Error si el inicio está fuera de la ventana de reserva del canal; null si está bien. */
export function windowError(date: DateKey, start: Minutes, channel: Channel): ApiError | null {
  if (date > lastBookableDay(RULES.maxAdvanceDays)) {
    return new ApiError('too_far', `Solo se puede reservar hasta ${RULES.maxAdvanceDays} días adelante.`);
  }
  const at = startMs(date, start);
  if (channel === 'counter') {
    return at > now() ? null : new ApiError('too_soon', 'Ese horario ya pasó.');
  }
  return at >= now() + RULES.minLeadMinutes * MS_MIN
    ? null
    : new ApiError('too_soon', `Ese horario ya no se puede reservar: hace falta al menos ${RULES.minLeadMinutes} minutos de anticipación.`);
}

/** Inicios de la grilla del día para esa duración, según el horario del local. */
export function gridStarts(date: DateKey, len: Minutes): Minutes[] {
  const shop = shopHours(date);
  const out: Minutes[] = [];
  if (!shop.on) return out;
  for (let m = shop.open; m + len <= shop.close; m += RULES.gridMinutes) out.push(m);
  return out;
}

/** Barberos a probar, en orden: el elegido, o los activos menos cargados del día ("el primero libre"). */
function candidates(date: DateKey, choice: BarberChoice): Barber[] {
  if (choice !== 'any') {
    const b = findBarber(choice);
    return b && b.active ? [b] : [];
  }
  const load = (b: Barber) => activeAppointmentsOn(date).filter((t) => t.barberId === b.id).length;
  return workingBarbers(date)
    .map((b, i) => ({ b, i, n: load(b) }))
    .sort((x, y) => x.n - y.n || x.i - y.i)
    .map((x) => x.b);
}

export function getAvailability(q: AvailabilityQuery, len: Minutes, ignoreId?: string): Availability {
  const channel = q.channel ?? 'online';
  const list = candidates(q.date, q.barberId);
  return { date: q.date, slots: slotsFor(q.date, len, ignoreId, channel, list) };
}

function slotsFor(
  date: DateKey, len: Minutes, ignoreId: string | undefined, channel: Channel, list: Barber[],
): Slot[] {
  const starts = gridStarts(date, len);
  const working = workingBarbers(date);
  const worksToday = list.some((b) => working.some((w) => w.id === b.id));
  if (!starts.length || !worksToday) return [];
  if (date > lastBookableDay(RULES.maxAdvanceDays)) return [];
  return starts.map((start) => ({
    start,
    free: !windowError(date, start, channel) && list.some((b) => isBarberFree(b, date, start, len, ignoreId)),
  }));
}

/**
 * Valida y elige el barbero para un turno nuevo (o movido). Lanza `ApiError` con el motivo.
 * Es síncrono a propósito: validar y guardar ocurren sin interrupciones (atómico).
 */
export function placeSlot(
  date: DateKey, choice: BarberChoice, start: Minutes, len: Minutes, channel: Channel, ignoreId?: string,
): Barber {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isInteger(start) || len <= 0) {
    throw new ApiError('invalid', 'Los datos del horario no son válidos.');
  }
  if (choice !== 'any' && !findBarber(choice)) throw new ApiError('invalid', 'Ese barbero no existe.');
  const works = choice === 'any' ? workingBarbers(date) : workingBarbers(date).filter((b) => b.id === choice);
  if (!works.length) throw new ApiError('closed', 'Ese día no hay atención.');
  const err = windowError(date, start, channel);
  if (err) throw err;
  if (!gridStarts(date, len).includes(start)) throw new ApiError('invalid', 'Ese horario no es válido.');
  const found = candidates(date, choice).find((b) => isBarberFree(b, date, start, len, ignoreId));
  if (!found) throw new ApiError('slot_taken', 'Ese horario ya no está disponible.');
  return found;
}

export function getOpenDays(q: OpenDaysQuery): DateKey[] {
  const out: DateKey[] = [];
  const first = q.from < today() ? today() : q.from;
  const last = q.to > lastBookableDay(RULES.maxAdvanceDays) ? lastBookableDay(RULES.maxAdvanceDays) : q.to;
  for (let d = parseDateKey(first); dateKey(d) <= last; d = addDays(d, 1)) {
    const k = dateKey(d);
    const works = workingBarbers(k);
    if (q.barberId === 'any' ? works.length : works.some((b) => b.id === q.barberId)) out.push(k);
  }
  return out;
}
