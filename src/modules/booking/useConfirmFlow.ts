'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { BarberChoice, BookingResult, DateKey, Minutes, PublicAppointment, PublicSite } from '@/core/types';
import { capitalize, formatDay, formatMinutes, parseDateKey } from '@/lib/dates';
import { money, whatsappLink } from '@/lib/format';
import { useApi } from '@/modules/shared/AppProviders';
import { CONFIRM_TIMING, describeBookingError, makeConfetti, turnoUrl, type ConfirmMode, type ConfirmView } from './confirm';

export interface NewBookingArgs {
  serviceIds: string[];
  barberId: BarberChoice;
  date: DateKey;
  start: Minutes;
  name: string;
  countryId: string;
  /** Prefijo del país, para el mensaje de WhatsApp. */
  countryPrefix: string;
  /** Teléfono nacional, solo dígitos. */
  phone: string;
  email: string;
}

export interface RescheduleArgs {
  code: string;
  barberId: BarberChoice;
  date: DateKey;
  start: Minutes;
}

interface Options {
  site: PublicSite;
  /** Se llama si la operación falla (el modal ya se cerró). */
  onError: (message: string, reloadSlots: boolean) => void;
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * Secuencia del modal de confirmación: carga (mínimo ~2 s con subtítulos) → tilde verde → resumen.
 * Llama a la API y arma el mensaje de WhatsApp opcional.
 */
export function useConfirmFlow({ site, onError }: Options) {
  const api = useApi();
  const [view, setView] = useState<ConfirmView | null>(null);
  const alive = useRef(true);
  const busy = useRef(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const onErrorRef = useRef(onError);
  useEffect(() => {
    onErrorRef.current = onError;
  });

  const clearTimers = useCallback(() => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  }, []);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      clearTimers();
    };
  }, [clearTimers]);

  const run = useCallback(
    async (mode: ConfirmMode, action: () => Promise<BookingResult>, whatsappText: (a: PublicAppointment, when: string, link: string) => string, email: string | null) => {
      if (busy.current) return;
      busy.current = true;
      clearTimers();
      const timing = CONFIRM_TIMING[mode];
      setView({ mode, phase: 'load', subtitle: timing.first });
      timing.subtitles.forEach(([ms, text]) => {
        timers.current.push(setTimeout(() => setView((v) => (v && v.phase === 'load' ? { ...v, subtitle: text } : v)), ms));
      });
      const t0 = Date.now();
      try {
        const appointment = await action();
        await sleep(Math.max(0, timing.minMs - (Date.now() - t0)));
        if (!alive.current) return;
        clearTimers();
        const when = `${formatDay(parseDateKey(appointment.date))} a las ${formatMinutes(appointment.start)}`;
        const link = turnoUrl(appointment.code);
        setView({
          mode,
          phase: 'ok',
          title: mode === 'new' ? '¡Turno reservado!' : '¡Turno reprogramado!',
          when: capitalize(when),
          appointment,
          link,
          waHref: whatsappLink(site.shopWhatsapp, whatsappText(appointment, when, link)),
          waNumber: site.shopWhatsapp.replace(/\D/g, ''),
          // Si el correo no salió, la ventana ofrece enviarlo de nuevo.
          emailSentTo: appointment.emailSent ? email : null,
          confetti: makeConfetti(),
        });
      } catch (e) {
        if (!alive.current) return;
        clearTimers();
        setView(null);
        const { message, reloadSlots } = describeBookingError(e);
        onErrorRef.current(message, reloadSlots);
      } finally {
        busy.current = false;
      }
    },
    [clearTimers, site.shopWhatsapp],
  );

  const submitNew = useCallback(
    (a: NewBookingArgs) =>
      run(
        'new',
        () =>
          api.createBooking({
            serviceIds: a.serviceIds,
            barberId: a.barberId,
            date: a.date,
            start: a.start,
            customerName: a.name,
            countryId: a.countryId,
            phone: a.phone,
            email: a.email || undefined,
          }),
        (t, when, link) =>
          `Hola ${site.business.name}! Quiero confirmar mi turno:\n${t.lines.map((l) => `• ${l.name} (${money(l.price)})`).join('\n')}\n• Total: ${money(t.totalPrice)} · ${t.totalMinutes} min\n• Barbero: ${t.barberName}\n• Día: ${when}\n• Nombre: ${a.name}\n• WhatsApp: +${a.countryPrefix} ${a.phone}\n• Para cancelar o reprogramar: ${link}`,
        a.email || null,
      ),
    [api, run, site.business.name],
  );

  const submitReschedule = useCallback(
    (a: RescheduleArgs) =>
      run(
        're',
        () => api.rescheduleAppointment(a.code, { barberId: a.barberId, date: a.date, start: a.start }),
        (t, when) =>
          `Hola ${site.business.name}! Reprogramé mi turno:\n• ${t.lines.map((l) => l.name).join(' + ')}\n• Nuevo horario: ${when}\n• Barbero: ${t.barberName}\n• Nombre: ${t.customerName}`,
        null,
      ),
    [api, run, site.business.name],
  );

  const close = useCallback(() => setView(null), []);

  return { view, close, submitNew, submitReschedule };
}
