'use client';

import { DAY_NAMES, DAY_SHORT, HOUR_OPTIONS } from '@/core/constants';
import type { Barber, DayHours } from '@/core/types';
import { formatMinutes } from '@/lib/dates';
import { hoursSummary, WEEK_ORDER } from './hoursSummary';

interface HoursEditorProps {
  barber: Barber;
  onChange: (day: number, apply: (h: DayHours) => void) => void;
}

/** Cambia un campo del horario y mantiene que la salida sea posterior a la entrada. */
function applyHour(h: DayHours, field: 'on' | 'open' | 'close', value: boolean | number) {
  if (field === 'on') h.on = value as boolean;
  else h[field] = value as number;
  if (h.close <= h.open) {
    if (field === 'open') h.close = Math.min(h.open + 60, HOUR_OPTIONS[HOUR_OPTIONS.length - 1]);
    if (h.close <= h.open) h.open = h.close - 60;
  }
}

export function HoursEditor({ barber: b, onChange }: HoursEditorProps) {
  return (
    <details className="eqHr">
      <summary>
        Días y horarios · <span className="hsum">{hoursSummary(b)}</span>
      </summary>
      {WEEK_ORDER.map((d) => {
        const h = b.hours[d];
        return (
          <div key={d} className={`hr2${h.on ? '' : ' off'}`} data-d={d}>
            <label className="hd2">
              <input type="checkbox" data-h="on" checked={h.on} onChange={(e) => onChange(d, (x) => applyHour(x, 'on', e.target.checked))} />
              {DAY_SHORT[d]}
            </label>
            <select data-h="o" aria-label={`Entrada del ${DAY_NAMES[d].toLowerCase()}`} disabled={!h.on} value={h.open} onChange={(e) => onChange(d, (x) => applyHour(x, 'open', +e.target.value))}>
              {HOUR_OPTIONS.map((m) => (
                <option key={m} value={m}>{formatMinutes(m)}</option>
              ))}
            </select>
            <span>a</span>
            <select data-h="c" aria-label={`Salida del ${DAY_NAMES[d].toLowerCase()}`} disabled={!h.on} value={h.close} onChange={(e) => onChange(d, (x) => applyHour(x, 'close', +e.target.value))}>
              {HOUR_OPTIONS.map((m) => (
                <option key={m} value={m}>{formatMinutes(m)}</option>
              ))}
            </select>
          </div>
        );
      })}
    </details>
  );
}
