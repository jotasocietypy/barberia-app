import type { Appointment, AppointmentLine, CashMovement, DateKey } from '../../core/types';
import { parseDateKey } from '../../lib/dates';
import { nowMinutes, today } from './clock';
import { SAMPLE_STEP } from './rules';
import { findBarber, inBarberHours, shopHours } from './schedule';
import { SEED_SERVICES, SEED_TEAM } from './seed';
import { getState } from './store';
import { MET_MAP } from './util';

/**
 * Datos de relleno de la demo: turnos y movimientos pseudoaleatorios pero deterministas por día
 * (el mismo día siempre da lo mismo). No se guardan en ningún lado: se calculan cuando se piden.
 */
const NAMES = ['Martín', 'Lucas', 'Diego', 'Tomás', 'Facundo', 'Gonzalo', 'Pablo', 'Santi', 'Ramiro', 'Bruno', 'Óscar', 'Derlis', 'Hugo', 'Iván', 'Matías'];
const EXPENSES = ['Insumos (gel, cera)', 'Productos de limpieza', 'Café y agua', 'Lavado de toallas', 'Hojas de navaja'];

const rng = (date: DateKey, mul: number, init: number) => {
  let s = [...date].reduce((a, c) => (a * mul + c.charCodeAt(0)) >>> 0, init);
  return () => (s = (s * 1103515245 + 12345) >>> 0) / 4294967296;
};

const lineOf = (serviceId: string): AppointmentLine => {
  const s = SEED_SERVICES.find((x) => x.id === serviceId)!;
  return { serviceId: s.id, name: s.name, price: s.price, minutes: s.minutes };
};

/** ¿Ya terminó (según la hora actual) un turno de relleno que termina a `end` minutos? */
const endedByNow = (date: DateKey, end: number): boolean => {
  const t = today();
  return date < t || (date === t && end <= nowMinutes());
};

export function sampleAppointments(date: DateKey): Appointment[] {
  const shop = shopHours(date);
  if (!shop.on) return [];
  const r = rng(date, 31, 7);
  const raw: { start: number; line: AppointmentLine; barberId: string; name: string }[] = [];
  for (let m = shop.open; m < shop.close; m += SAMPLE_STEP) {
    if (r() < 0.32) {
      const line = lineOf(SEED_SERVICES[Math.floor(r() * SEED_SERVICES.length)].id);
      const barberId = SEED_TEAM[Math.floor(r() * SEED_TEAM.length)].id;
      const name = NAMES[Math.floor(r() * NAMES.length)];
      const clash = raw.some((u) => u.barberId === barberId && m < u.start + u.line.minutes && u.start < m + line.minutes);
      if (!clash) raw.push({ start: m, line, barberId, name });
    }
  }
  const { sampleAttended } = getState();
  const created = parseDateKey(date).toISOString();
  return raw
    .filter((t) => {
      const b = findBarber(t.barberId);
      return !!b && inBarberHours(b, date, t.start, t.line.minutes);
    })
    .map((t) => {
      const id = 's' + date + t.start;
      const attended = sampleAttended[id] ?? endedByNow(date, t.start + t.line.minutes);
      return {
        id, date, start: t.start, barberId: t.barberId, lines: [t.line],
        totalPrice: t.line.price, totalMinutes: t.line.minutes,
        customerName: t.name, customerPhone: '', whatsapp: '',
        source: 'online', status: attended ? 'attended' : 'confirmed', rescheduleCount: 0,
        createdAt: created, isSample: true,
      } satisfies Appointment;
    });
}

/** Ventas de los turnos de relleno ya terminados, más algún gasto y adelanto. Solo hasta hoy. */
export function sampleMovements(date: DateKey): CashMovement[] {
  const t = today();
  if (date > t || !shopHours(date).on) return [];
  const r = rng(date, 17, 3);
  const limit = date === t ? nowMinutes() : Infinity;
  const out: CashMovement[] = [];
  sampleAppointments(date).forEach((a) => {
    const method = MET_MAP[(['ef', 'ef', 'tr', 'ta'] as const)[Math.floor(r() * 4)]];
    const end = a.start + a.totalMinutes;
    if (end <= limit) {
      out.push({
        id: 'x' + a.id, date, minute: end, type: 'sale', amount: a.totalPrice, method, barberId: a.barberId,
        concept: `${a.lines[0].name} · ${a.customerName}`, appointmentId: a.id, isSample: true,
      });
    }
  });
  if (r() < 0.55 && limit >= 720) {
    out.push({
      id: 'xg' + date, date, minute: 735, type: 'expense', amount: [25000, 40000, 60000, 85000][Math.floor(r() * 4)],
      method: 'cash', barberId: '', concept: EXPENSES[Math.floor(r() * EXPENSES.length)], appointmentId: null, isSample: true,
    });
  }
  if (r() < 0.3 && limit >= 1080) {
    out.push({
      id: 'xa' + date, date, minute: 1080, type: 'advance', amount: [100000, 150000, 200000][Math.floor(r() * 3)],
      method: 'cash', barberId: SEED_TEAM[Math.floor(r() * SEED_TEAM.length)].id, concept: 'Adelanto de comisión',
      appointmentId: null, isSample: true,
    });
  }
  return out.sort((a, b) => a.minute - b.minute);
}

/** ¿Es un id de turno o movimiento de relleno? */
export const isSampleId = (id: string): boolean => /^(s|xs|xg|xa)\d{4}-\d{2}-\d{2}/.test(id);
