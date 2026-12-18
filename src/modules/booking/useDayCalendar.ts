'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

/** Cuánto se espera tras elegir un día antes de plegar el calendario, y lo que dura el plegado (ms). */
const CLOSE_DELAY = 380;
const CLOSE_ANIMATION = 200;

/**
 * Estado del calendario desplegable del día: abierto/cerrado, animación de cierre
 * y mes navegado (si la persona no navegó, se muestra el mes del día elegido).
 */
export function useDayCalendar() {
  const [open, setOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  const [browsedMonth, setBrowsedMonth] = useState<Date | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  /** Abre el calendario (y cancela un cierre pendiente). */
  const show = useCallback(() => {
    clearTimeout(timer.current);
    setClosing(false);
    if (!open) setBrowsedMonth(null);
    setOpen(true);
  }, [open]);

  const toggle = useCallback(() => {
    clearTimeout(timer.current);
    setClosing(false);
    if (!open) setBrowsedMonth(null);
    setOpen(!open);
  }, [open]);

  /** Cierra con la animación de la maqueta (tras elegir un día). */
  const closeSoon = useCallback(() => {
    clearTimeout(timer.current);
    setBrowsedMonth(null);
    timer.current = setTimeout(() => {
      setClosing(true);
      timer.current = setTimeout(() => {
        setOpen(false);
        setClosing(false);
      }, CLOSE_ANIMATION);
    }, CLOSE_DELAY);
  }, []);

  return { open, closing, browsedMonth, setBrowsedMonth, show, toggle, closeSoon };
}

export type DayCalendarState = ReturnType<typeof useDayCalendar>;
