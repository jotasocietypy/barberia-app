import { DAY_SHORT } from '@/core/constants';
import type { Barber } from '@/core/types';
import { formatMinutes } from '@/lib/dates';

/** Orden de los días en pantalla: lunes a domingo. */
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];

/** "Lun a Sáb · 10:00–20:00" (resumen del desplegable de días y horarios). */
export function hoursSummary(b: Barber): string {
  const on = WEEK_ORDER.filter((d) => b.hours[d].on);
  if (!on.length) return 'No trabaja';
  const first = b.hours[on[0]];
  const same = on.every((d) => b.hours[d].open === first.open && b.hours[d].close === first.close);
  const idx = on.map((d) => (d + 6) % 7);
  const run = idx.every((x, i) => !i || x === idx[i - 1] + 1);
  const days = on.length > 2 && run ? `${DAY_SHORT[on[0]]} a ${DAY_SHORT[on[on.length - 1]]}` : on.map((d) => DAY_SHORT[d]).join(', ');
  return `${days} · ${same ? `${formatMinutes(first.open)}–${formatMinutes(first.close)}` : 'horario variable'}`;
}
