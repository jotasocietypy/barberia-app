'use client';

import { useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { SiteFooter } from '@/modules/shared/SiteFooter';
import { useApi, useSite } from '@/modules/shared/AppProviders';
import { BookingContent } from './BookingContent';
import { useBooking } from './BookingProvider';

interface BookingPageProps {
  step: 1 | 2;
  /** Código del turno que se reprograma (`?reprogramar=<código>` en el último paso). */
  rescheduleCode?: string;
}

const HEADINGS = {
  rescheduling: {
    title: 'Reprogramá tu turno',
    text: 'Elegí el nuevo día y horario. Tu turno actual se libera recién cuando confirmes.',
  },
  step2: {
    title: 'Último paso',
    text: 'Elegí barbero, día y horario, y dejanos tus datos. La reserva llega directo al WhatsApp de la barbería.',
  },
  step1: {
    title: 'Reservá tu turno',
    text: 'Elegí uno o más servicios. En el último paso elegís barbero, día y horario.',
  },
} as const;

/** Reserva en dos pasos (`/reservar` y `/reservar/ultimo-paso`) y modo reprogramación. */
export function BookingPage({ step, rescheduleCode }: BookingPageProps) {
  const api = useApi();
  const router = useRouter();
  const { site } = useSite();
  const { serviceIds, reschedule, reset, startReschedule } = useBooking();
  // Se marca al terminar ("Listo" / "Ver mi turno") para que la limpieza no dispare redirecciones.
  const leaving = useRef(false);

  const rescheduling = !!rescheduleCode;
  const effectiveStep = rescheduling ? 2 : step;
  const appointment = rescheduleCode && reschedule?.code === rescheduleCode ? reschedule : null;

  // Fuera del modo reprogramación no debe quedar nada de una reprogramación anterior.
  useEffect(() => {
    if (!rescheduleCode && reschedule) reset();
  }, [rescheduleCode, reschedule, reset]);

  // Reprogramación: si se entró por enlace o se recargó la página, se vuelve a pedir el turno.
  useEffect(() => {
    if (!rescheduleCode || reschedule?.code === rescheduleCode) return;
    let alive = true;
    api
      .getAppointmentByCode(rescheduleCode)
      .then((a) => {
        if (!alive || leaving.current) return;
        if (!a || !a.canReschedule || a.status === 'cancelled') router.replace(`/turno/${rescheduleCode}`);
        else startReschedule(a);
      })
      .catch(() => alive && router.replace(`/turno/${rescheduleCode}`));
    return () => {
      alive = false;
    };
  }, [api, rescheduleCode, reschedule, router, startReschedule]);

  // Sin servicios elegidos no hay último paso: se vuelve a los servicios (como la maqueta).
  useEffect(() => {
    if (step === 2 && !rescheduleCode && serviceIds.length === 0 && !leaving.current) router.replace('/reservar');
  }, [step, rescheduleCode, serviceIds.length, router]);

  const h = rescheduling ? HEADINGS.rescheduling : effectiveStep === 2 ? HEADINGS.step2 : HEADINGS.step1;
  const ready = !!site && (!rescheduling || appointment !== null) && (effectiveStep === 1 || rescheduling || serviceIds.length > 0);

  return (
    <section id="vReservar" data-st={effectiveStep} data-rp={rescheduling ? '1' : undefined}>
      <div className="hero">
        <h1 id="rH">{h.title}</h1>
        <p id="rP">{h.text}</p>
      </div>
      <main>
        {ready && site && <BookingContent site={site} step={effectiveStep} appointment={appointment} leavingRef={leaving} />}
        <p className="note">Prototipo con datos de ejemplo: los turnos se guardan solo en este navegador.</p>
      </main>
      <SiteFooter site={site} />
    </section>
  );
}
