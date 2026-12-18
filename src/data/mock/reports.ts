import type { DateKey, PayrollRow, Report } from '../../core/types';
import { addDays, dateKey, parseDateKey } from '../../lib/dates';
import { ApiError } from '../../core/types';
import { activeAppointmentsOn, endMs, validMovementsOn } from './calendar';
import { now, today } from './clock';
import { shopHours, team } from './schedule';
import { getState } from './store';
import { sumOf } from './summary';

export async function getReport(days: number): Promise<Report> {
  if (!getState().admin.modules.cash) throw new ApiError('not_allowed', 'Tu plan no incluye reportes.');
  const n = Math.max(1, Math.min(90, Math.round(days) || 7));
  const to = today();
  const dates: DateKey[] = Array.from({ length: n }, (_, i) => dateKey(addDays(parseDateKey(to), -(n - 1 - i))));
  const perDayMoves = dates.map((d) => ({ date: d, moves: validMovementsOn(d) }));
  const moves = perDayMoves.flatMap((p) => p.moves);
  const sales = moves.filter((m) => m.type === 'sale');
  const income = sumOf(moves, 'sale');
  const expenses = sumOf(moves, 'expense');
  const advances = sumOf(moves, 'advance');

  // Servicios más pedidos: solo turnos que ya terminaron y se hicieron.
  const counts = new Map<string, { name: string; count: number }>();
  const t = now();
  dates.forEach((d) => {
    if (!shopHours(d).on) return;
    activeAppointmentsOn(d)
      .filter((a) => a.status !== 'no_show' && endMs(a) <= t)
      .forEach((a) =>
        a.lines.forEach((l) => {
          const c = counts.get(l.serviceId) ?? { name: l.name, count: 0 };
          c.count += 1;
          counts.set(l.serviceId, c);
        }),
      );
  });

  const payroll: PayrollRow[] = team()
    .map((b) => {
      const mine = moves.filter((m) => m.barberId === b.id);
      const s = sumOf(mine, 'sale');
      const commission = Math.round((s * b.commissionPct) / 100);
      const adv = sumOf(mine, 'advance');
      return {
        barberId: b.id, name: b.name, active: b.active, commissionPct: b.commissionPct,
        sales: s, commission, advances: adv, payable: commission - adv,
      };
    })
    .filter((r) => r.active || r.sales || r.advances);

  return {
    days: n, from: dates[0], to, income, expenses, advances, result: income - expenses,
    salesCount: sales.length, chargedAppointments: sales.filter((m) => m.appointmentId).length,
    averageTicket: sales.length ? Math.round(income / sales.length) : 0,
    perDay: perDayMoves.map((p) => ({ date: p.date, sales: sumOf(p.moves, 'sale') })),
    topServices: [...counts.entries()]
      .map(([serviceId, c]) => ({ serviceId, name: c.name, count: c.count }))
      .sort((a, b) => b.count - a.count),
    payroll,
  };
}
