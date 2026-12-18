import { MOVEMENT_LABEL, PAY_METHOD_LABEL } from '../../core/constants';
import type { ActivityItem, ActivityQuery, CashMovement, DateKey } from '../../core/types';
import { dateKey, formatDay, formatMinutes, parseDateKey } from '../../lib/dates';
import { money } from '../../lib/format';
import { validMovementsOn } from './calendar';
import { findBarber } from './schedule';
import { getState } from './store';
import type { StoredAppointment } from './store';

const dayOf = (iso: string): { date: DateKey; minute: number } => {
  const d = new Date(iso);
  return { date: dateKey(d), minute: d.getHours() * 60 + d.getMinutes() };
};

const names = (a: StoredAppointment): string => a.lines.map((l) => l.name).join(' + ');
const when = (a: StoredAppointment): string => `${formatDay(parseDateKey(a.date))} a las ${formatMinutes(a.start)}`;
const nameOf = (id: string): string => findBarber(id)?.name ?? 'Caja';

function movementText(m: CashMovement): string {
  if (m.type === 'sale') return `cobró ${m.concept || MOVEMENT_LABEL.sale} · ${money(m.amount)} (${PAY_METHOD_LABEL[m.method]})`;
  if (m.type === 'expense') return `registró un gasto: ${m.concept} · ${money(m.amount)}`;
  return `recibió un adelanto de ${money(m.amount)}`;
}

/** Feed operativo del día, derivado de turnos y caja (sin tabla de registro propia). */
export async function getActivity(q: ActivityQuery): Promise<ActivityItem[]> {
  const out: ActivityItem[] = [];
  for (const a of getState().appointments) {
    const push = (iso: string | undefined, actor: string, text: string, barberId = a.barberId) => {
      if (!iso) return;
      const at = dayOf(iso);
      if (at.date === q.date) out.push({ minute: at.minute, actor, barberId, text });
    };
    if (a.source === 'counter') push(a.createdAt, 'Recepción', `cargó un turno: ${a.customerName} · ${names(a)} · ${when(a)}`);
    else push(a.createdAt, 'Reserva online', `${a.customerName} reservó ${names(a)} para el ${when(a)}`);
    push(a.cancelledAt, 'Reserva online', `${a.customerName} canceló su turno del ${when(a)}`);
    push(a.rescheduledAt, 'Reserva online', `${a.customerName} reprogramó su turno para el ${when(a)}`);
    push(a.attendedAt, nameOf(a.barberId), `atendió a ${a.customerName} (${names(a)})`);
  }
  if (getState().admin.modules.cash) {
    validMovementsOn(q.date).forEach((m) =>
      out.push({ minute: m.minute, actor: m.barberId ? nameOf(m.barberId) : 'Caja', barberId: m.barberId, text: movementText(m) }),
    );
  }
  return out.filter((x) => !q.barberId || x.barberId === q.barberId).sort((x, y) => y.minute - x.minute);
}
