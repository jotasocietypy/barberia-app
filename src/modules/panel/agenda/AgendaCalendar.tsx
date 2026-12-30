'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { DateKey } from '@/core/types';
import { addDays, dateKey, parseDateKey, startOfDay } from '@/lib/dates';
import { useSite } from '@/modules/shared/AppProviders';
import { usePanelApi } from '@/modules/panel/PanelDataProvider';
import { MonthCalendar } from '@/modules/shared/MonthCalendar';
import { useLoad } from '../shared/useLoad';

interface AgendaCalendarProps {
  selected: DateKey;
  refreshKey: number;
  onSelect: (key: DateKey) => void;
}

const monthStart = (d: Date) => new Date(d.getFullYear(), d.getMonth(), 1);
const sameMonth = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth();

/**
 * Calendario de mes de la agenda, a todo el ancho y desplegado por defecto (se puede ocultar).
 * Los puntitos marcan días con reservas online. Elegir un día no lo cierra: es la forma de moverse por la agenda.
 */
export function AgendaCalendar({ selected, refreshKey, onSelect }: AgendaCalendarProps) {
  const api = usePanelApi();
  const { site } = useSite();
  const [open, setOpen] = useState(true);
  const [closing, setClosing] = useState(false);
  const [month, setMonth] = useState(() => monthStart(parseDateKey(selected)));
  const [shownSelected, setShownSelected] = useState(selected);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const today = startOfDay();
  const maxDate = addDays(today, site?.rules.maxAdvanceDays ?? 30);

  // Si el día elegido cambia desde afuera (p. ej. al cargar un turno de otro mes), el calendario va a ese mes.
  if (selected !== shownSelected) {
    setShownSelected(selected);
    const sel = parseDateKey(selected);
    if (!sameMonth(sel, month)) setMonth(monthStart(sel));
  }

  useEffect(() => () => clearTimeout(timer.current), []);

  const data = useLoad(
    useCallback(async () => {
      void refreshKey;
      if (!open) return null;
      const from = dateKey(month);
      const to = dateKey(new Date(month.getFullYear(), month.getMonth() + 1, 0));
      const [booked, openDays] = await Promise.all([
        api.getBookedDays(from, to),
        api.getOpenDays({ barberId: 'any', from, to }),
      ]);
      return { booked: new Set(booked), openDays: new Set(openDays) };
    }, [api, open, month, refreshKey]),
  );

  // Ocultar usa la animación de cierre de la maqueta (200 ms); mostrar vuelve al mes del día elegido.
  const toggle = () => {
    clearTimeout(timer.current);
    if (open) {
      setClosing(true);
      timer.current = setTimeout(() => {
        setOpen(false);
        setClosing(false);
      }, 200);
    } else {
      setClosing(false);
      setMonth(monthStart(parseDateKey(selected)));
      setOpen(true);
    }
  };

  return (
    <div className="agCal">
      <button className="calT" id="pCalT" type="button" aria-expanded={open && !closing} aria-controls="pCal" onClick={toggle}>
        {open && !closing ? 'Ocultar calendario' : 'Ver calendario'}
      </button>
      {open && (
        <MonthCalendar
          id="pCal"
          month={month}
          onMonthChange={setMonth}
          selected={selected}
          today={today}
          minMonth={monthStart(today)}
          maxMonth={monthStart(maxDate)}
          isDisabled={(d) => d < today || d > maxDate || (data !== null && !data.openDays.has(dateKey(d)))}
          hasMarker={(k) => !!data?.booked.has(k)}
          onSelect={onSelect}
          closing={closing}
        />
      )}
    </div>
  );
}
