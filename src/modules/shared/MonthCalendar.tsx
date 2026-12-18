'use client';

import { dateKey, formatDay, formatMonthYear } from '@/lib/dates';
import type { DateKey } from '@/core/types';

interface MonthCalendarProps {
  /** Primer día del mes que se muestra. */
  month: Date;
  onMonthChange: (month: Date) => void;
  selected: DateKey;
  today: Date;
  /** Meses navegables (primer día de cada uno). */
  minMonth: Date;
  maxMonth: Date;
  isDisabled: (day: Date) => boolean;
  /** Días con puntito (reservas online en el panel). */
  hasMarker?: (key: DateKey) => boolean;
  onSelect: (key: DateKey) => void;
  /** Agrega la clase `clo` (animación de cierre). */
  closing?: boolean;
  id?: string;
}

const WEEK = ['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'];

/** Calendario de mes clásico (público y panel). Semana desde el lunes. */
export function MonthCalendar({
  month, onMonthChange, selected, today, minMonth, maxMonth, isDisabled, hasMarker, onSelect, closing, id,
}: MonthCalendarProps) {
  const y = month.getFullYear();
  const mo = month.getMonth();
  const firstOffset = (new Date(y, mo, 1).getDay() + 6) % 7;
  const daysInMonth = new Date(y, mo + 1, 0).getDate();
  const todayKey = dateKey(today);

  const cells = [];
  for (let d = 1; d <= daysInMonth; d++) {
    const dt = new Date(y, mo, d);
    const k = dateKey(dt);
    const off = isDisabled(dt);
    const has = !!hasMarker?.(k);
    const label = formatDay(dt) + (off && dt >= today ? ' (cerrado)' : '') + (has ? ' · con reservas online' : '');
    cells.push(
      <button
        key={k}
        type="button"
        className={`${k === selected ? 'sel' : ''}${k === todayKey ? ' hoy' : ''}${has ? ' has' : ''}`.trim()}
        disabled={off}
        aria-label={label}
        onClick={() => onSelect(k)}
      >
        {d}
      </button>,
    );
  }

  return (
    <div className={`cal${closing ? ' clo' : ''}`} id={id}>
      <div className="calH">
        <button type="button" aria-label="Mes anterior" disabled={month <= minMonth} onClick={() => onMonthChange(new Date(y, mo - 1, 1))}>‹</button>
        <b>{formatMonthYear(month)}</b>
        <button type="button" aria-label="Mes siguiente" disabled={month >= maxMonth} onClick={() => onMonthChange(new Date(y, mo + 1, 1))}>›</button>
      </div>
      <div className="calG">
        {WEEK.map((w) => <span key={w}>{w}</span>)}
        {Array.from({ length: firstOffset }, (_, i) => <i key={`e${i}`} />)}
        {cells}
      </div>
    </div>
  );
}
