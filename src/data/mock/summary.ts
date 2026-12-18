import type { AgendaItem, BarberDayRow, CashMovement, DateKey, DaySummary, MovementType } from '../../core/types';
import { activeAppointmentsOn, endMs, isCharged, validMovementsOn } from './calendar';
import { now } from './clock';
import { capacityMinutes, shopHours, team } from './schedule';
import { getState } from './store';
import type { StoredAppointment } from './store';

export const sumOf = (list: CashMovement[], type: MovementType): number =>
  list.filter((m) => m.type === type).reduce((a, m) => a + m.amount, 0);

export async function getDaySummary(date: DateKey): Promise<DaySummary> {
  const cash = getState().admin.modules.cash;
  const shop = shopHours(date);
  const appts = activeAppointmentsOn(date);
  const moves = cash ? validMovementsOn(date) : [];
  const items: AgendaItem[] = appts.map((a) => {
    const rest: StoredAppointment = { ...(a as StoredAppointment) };
    delete rest.codeHash;
    return { ...rest, charged: cash && isCharged(a) };
  });
  const sales = sumOf(moves, 'sale');
  const expenses = sumOf(moves, 'expense');
  const advances = sumOf(moves, 'advance');
  const minutes = appts.reduce((s, a) => s + a.totalMinutes, 0);
  const capacity = capacityMinutes(date);
  const t = now();
  const isAttended = (a: AgendaItem) => a.status === 'attended';
  const upcoming = items
    .filter((a) => (a.status === 'pending' || a.status === 'confirmed') && endMs(a) > t)
    .slice(0, 5);
  const byBarber: BarberDayRow[] = team()
    .filter((b) => b.active || items.some((a) => a.barberId === b.id))
    .map((b) => {
      const mine = items.filter((a) => a.barberId === b.id);
      const bm = moves.filter((m) => m.barberId === b.id);
      return {
        barberId: b.id, name: b.name, appointments: mine.length, attended: mine.filter(isAttended).length,
        sales: sumOf(bm, 'sale'), advances: sumOf(bm, 'advance'),
      };
    });
  return {
    date, isOpen: shop.on, openMin: shop.open, closeMin: shop.close,
    appointments: items.length, attended: items.filter(isAttended).length,
    salesTotal: sales, salesCount: moves.filter((m) => m.type === 'sale').length,
    expensesTotal: expenses, advancesTotal: advances, cashBalance: sales - expenses - advances,
    occupancyPct: shop.on ? (capacity ? Math.round((minutes / capacity) * 100) : 0) : null,
    upcoming, byBarber,
  };
}
