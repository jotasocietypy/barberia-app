'use client';

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import type { BarberChoice, DateKey, Minutes, PublicAppointment } from '@/core/types';
import { loadCustomerDraft, rememberCustomerField, type CustomerDraft } from './customer';

interface BookingState {
  serviceIds: string[];
  barberId: BarberChoice;
  /** Día elegido por la persona; null = "el primer día abierto" (lo resuelve la pantalla con la API). */
  date: DateKey | null;
  slot: Minutes | null;
  /** null = todavía no se tocó ningún desplegable (se abre el que corresponda). */
  openCategories: string[] | null;
  /** Turno que se está reprogramando (modo reprogramación) o null. */
  reschedule: PublicAppointment | null;
  customer: CustomerDraft;
}

interface BookingActions {
  toggleService: (id: string) => void;
  setBarber: (id: BarberChoice) => void;
  setDate: (date: DateKey) => void;
  setSlot: (slot: Minutes | null) => void;
  setOpenCategories: (ids: string[]) => void;
  setCustomerField: <K extends keyof CustomerDraft>(field: K, value: CustomerDraft[K]) => void;
  /** Entra en modo reprogramación con los servicios y el barbero del turno. */
  startReschedule: (appointment: PublicAppointment) => void;
  /** Vuelve la reserva al estado inicial (conserva los datos recordados del cliente). */
  reset: () => void;
}

export type BookingContextValue = BookingState & BookingActions;

const BookingContext = createContext<BookingContextValue | null>(null);

export function useBooking(): BookingContextValue {
  const ctx = useContext(BookingContext);
  if (!ctx) throw new Error('useBooking debe usarse dentro de <BookingProvider>');
  return ctx;
}

const INITIAL: Omit<BookingState, 'customer'> = {
  serviceIds: [],
  barberId: 'any',
  date: null,
  slot: null,
  openCategories: null,
  reschedule: null,
};

/**
 * Estado de la reserva en curso. Vive por encima de las rutas para que sobreviva
 * al pasar de `/reservar` (servicios) a `/reservar/ultimo-paso`.
 */
export function BookingProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<BookingState>(() => ({ ...INITIAL, customer: loadCustomerDraft() }));

  const toggleService = useCallback((id: string) => {
    setState((s) => ({
      ...s,
      serviceIds: s.serviceIds.includes(id) ? s.serviceIds.filter((x) => x !== id) : [...s.serviceIds, id],
      slot: null,
    }));
  }, []);
  const setBarber = useCallback((barberId: BarberChoice) => setState((s) => ({ ...s, barberId, slot: null })), []);
  const setDate = useCallback((date: DateKey) => setState((s) => ({ ...s, date, slot: null })), []);
  const setSlot = useCallback((slot: Minutes | null) => setState((s) => ({ ...s, slot })), []);
  const setOpenCategories = useCallback((ids: string[]) => setState((s) => ({ ...s, openCategories: ids })), []);
  const setCustomerField = useCallback(<K extends keyof CustomerDraft>(field: K, value: CustomerDraft[K]) => {
    if (field !== 'email') rememberCustomerField(field, value);
    setState((s) => ({ ...s, customer: { ...s.customer, [field]: value } }));
  }, []);
  const startReschedule = useCallback((appointment: PublicAppointment) => {
    setState((s) => ({
      ...s,
      serviceIds: appointment.lines.map((l) => l.serviceId),
      barberId: appointment.barberId,
      date: null,
      slot: null,
      reschedule: appointment,
    }));
  }, []);
  const reset = useCallback(() => setState((s) => ({ ...INITIAL, customer: { ...s.customer, email: '' } })), []);

  const value = useMemo<BookingContextValue>(
    () => ({ ...state, toggleService, setBarber, setDate, setSlot, setOpenCategories, setCustomerField, startReschedule, reset }),
    [state, toggleService, setBarber, setDate, setSlot, setOpenCategories, setCustomerField, startReschedule, reset],
  );
  return <BookingContext.Provider value={value}>{children}</BookingContext.Provider>;
}
