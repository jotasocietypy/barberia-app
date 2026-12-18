import { addDays, dateKey } from '../../lib/dates';
import { isBarberFree } from './availability';
import { now } from './clock';
import { RULES } from './rules';
import { findBarber, shopHours } from './schedule';
import { SEED_APPOINTMENTS } from './seed';
import type { State } from './store';
import { normalizePhone } from './util';

/**
 * Turnos fijos de la demo. Como en la maqueta: se corren al primer hueco libre del barbero
 * y se omiten si el día está cerrado. Se siembran una sola vez.
 */
export function seedAppointments(st: State): void {
  const catalog = st.admin.services;
  SEED_APPOINTMENTS.forEach(([offset, preferred, ids, barberId, name, phone, source], i) => {
    const date = dateKey(addDays(new Date(now()), offset));
    const shop = shopHours(date);
    const barber = findBarber(barberId);
    const lines = ids.flatMap((id) => {
      const s = catalog.find((x) => x.id === id);
      return s ? [{ serviceId: s.id, name: s.name, price: s.price, minutes: s.minutes }] : [];
    });
    if (!shop.on || !barber || lines.length !== ids.length) return;
    const len = lines.reduce((a, l) => a + l.minutes, 0);
    let start = preferred;
    while (start + len <= shop.close && !isBarberFree(barber, date, start, len)) start += RULES.gridMinutes;
    if (start + len > shop.close) return;
    const p = normalizePhone('PY', phone) ?? { national: '', whatsapp: '' };
    st.appointments.push({
      id: 'd' + i + date, date, start, barberId, lines,
      totalPrice: lines.reduce((a, l) => a + l.price, 0), totalMinutes: len,
      customerName: name, customerPhone: p.national, whatsapp: p.whatsapp,
      source, status: 'confirmed', rescheduleCount: 0, createdAt: new Date(now() - 24 * 3_600_000).toISOString(), isSample: false,
    });
  });
}
