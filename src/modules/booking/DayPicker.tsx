'use client';

import type { DateKey } from '@/core/types';
import { capitalize, dateKey, formatDay, parseDateKey } from '@/lib/dates';
import { MonthCalendar } from '@/modules/shared/MonthCalendar';
import type { DayCalendarState } from './useDayCalendar';

interface DayPickerProps {
  /** Día elegido o null si no hay ningún día abierto (o todavía se están cargando). */
  date: DateKey | null;
  loading: boolean;
  today: Date;
  /** Último día reservable. */
  lastDay: Date;
  /** Días abiertos (la API los responde); el resto se muestra deshabilitado. */
  openDays: DateKey[];
  calendar: DayCalendarState;
  onSelect: (key: DateKey) => void;
}

/** Botón "Día elegido" con el calendario de mes desplegable (el público no muestra tiras de días). */
export function DayPicker({ date, loading, today, lastDay, openDays, calendar, onSelect }: DayPickerProps) {
  const { open, closing, browsedMonth, setBrowsedMonth, toggle, closeSoon } = calendar;
  const selectedDay = date ? parseDateKey(date) : today;
  const month = browsedMonth ?? new Date(selectedDay.getFullYear(), selectedDay.getMonth(), 1);
  const minMonth = new Date(today.getFullYear(), today.getMonth(), 1);
  const maxMonth = new Date(lastDay.getFullYear(), lastDay.getMonth(), 1);
  const openSet = new Set(openDays);
  const label = date ? capitalize(formatDay(selectedDay)) : loading ? 'Cargando días…' : 'Sin días disponibles';

  return (
    <>
      <button type="button" className="calT dayT" id="calT" aria-expanded={open} aria-controls="cal" onClick={toggle}>
        <span>
          <small>Día elegido</small>
          <b>{label}</b>
        </span>
        <span className="chev" aria-hidden="true">
          {open ? '▴' : '▾'}
        </span>
      </button>
      {open && (
        <MonthCalendar
          id="cal"
          closing={closing}
          month={month}
          onMonthChange={setBrowsedMonth}
          selected={date ?? ''}
          today={today}
          minMonth={minMonth}
          maxMonth={maxMonth}
          isDisabled={(d) => d < today || d > lastDay || !openSet.has(dateKey(d))}
          onSelect={(k) => {
            onSelect(k);
            closeSoon();
          }}
        />
      )}
    </>
  );
}
