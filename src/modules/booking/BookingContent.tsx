'use client';

import { useMemo, useRef, useState, type RefObject } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { PublicAppointment, PublicSite } from '@/core/types';
import { addDays, dateKey, startOfDay } from '@/lib/dates';
import { countryOf } from '@/lib/phone';
import { BarberPicker } from './BarberPicker';
import { BookingSheet } from './BookingSheet';
import { ConfirmModal } from './ConfirmModal';
import { CustomerForm } from './CustomerForm';
import { DayPicker } from './DayPicker';
import { ServicePhotos } from './ServicePhotos';
import { ServicePicker } from './ServicePicker';
import { SlotGrid } from './SlotGrid';
import { TicketAside } from './TicketAside';
import { TicketRows } from './TicketRows';
import { useBooking } from './BookingProvider';
import { checkCustomer, NO_ERRORS, type CustomerErrors } from './customer';
import { linesOfServices, summarize } from './summary';
import { useAvailability } from './useAvailability';
import { useConfirmFlow } from './useConfirmFlow';
import { useDayCalendar } from './useDayCalendar';
import { useOpenDays } from './useOpenDays';

interface BookingContentProps {
  site: PublicSite;
  step: 1 | 2;
  /** Turno que se está reprogramando (ya cargado) o null en una reserva nueva. */
  appointment: PublicAppointment | null;
  /** Se marca al salir de la reserva para que no se dispare la redirección "sin servicios". */
  leavingRef: RefObject<boolean>;
}

/** Cuerpo de la reserva: los dos pasos, el ticket y la ventana de confirmación. */
export function BookingContent({ site, step, appointment, leavingRef }: BookingContentProps) {
  const router = useRouter();
  const booking = useBooking();
  const rescheduling = appointment !== null;

  const today = useMemo(() => startOfDay(), []);
  const lastDay = useMemo(() => addDays(today, site.rules.maxAdvanceDays), [today, site.rules.maxAdvanceDays]);

  /* ───── Elecciones ───── */
  const selectedServices = site.services.filter((s) => booking.serviceIds.includes(s.id));
  const summary = summarize(appointment ? appointment.lines : linesOfServices(selectedServices));
  const barberId = booking.barberId === 'any' || site.barbers.some((b) => b.id === booking.barberId) ? booking.barberId : 'any';
  const barberName = barberId === 'any' ? 'El primero libre' : (site.barbers.find((b) => b.id === barberId)?.name ?? 'Sin asignar');

  const { days: openDays, failed: daysFailed, retry: retryDays } = useOpenDays(barberId, dateKey(today), dateKey(lastDay));
  const date = openDays === null ? null : booking.date && openDays.includes(booking.date) ? booking.date : (openDays[0] ?? null);
  const noOpenDays = openDays !== null && date === null;

  const { slots, failed: slotsFailed, refresh } = useAvailability({
    date: step === 2 ? date : null,
    barberId,
    serviceIds: summary.lines.map((l) => l.serviceId).filter(Boolean),
    ignoreAppointmentCode: appointment?.code,
  });
  const visibleSlots = noOpenDays ? [] : slots;
  // Un horario elegido que ya no figura libre (cambió la lista) no cuenta como elegido.
  const slot = booking.slot !== null && slots?.some((s) => s.start === booking.slot && s.free) ? booking.slot : null;

  const calendar = useDayCalendar();

  /* ───── Hoja de detalle y barra inferior ───── */
  const barRef = useRef<HTMLDivElement>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [barHeight, setBarHeight] = useState(100);
  const sheetVisible = sheetOpen && summary.lines.length > 0;
  const toggleSheet = () => {
    if (!sheetOpen) setBarHeight(barRef.current?.offsetHeight ?? 100);
    setSheetOpen(!sheetOpen);
  };

  /* ───── Datos del cliente y confirmación ───── */
  const [errors, setErrors] = useState<CustomerErrors>(NO_ERRORS);
  const [notice, setNotice] = useState('');
  const flow = useConfirmFlow({
    site,
    onError: (message, reloadSlots) => {
      setNotice(message);
      if (reloadSlots) {
        booking.setSlot(null);
        refresh();
      }
    },
  });

  const onContinue = () => {
    if (step === 1) {
      if (booking.serviceIds.length) router.push('/reservar/ultimo-paso');
      return;
    }
    if (flow.view || date === null || slot === null) return;
    if (appointment) {
      setSheetOpen(false);
      setNotice('');
      void flow.submitReschedule({ code: appointment.code, barberId, date, start: slot });
      return;
    }
    const check = checkCustomer(booking.customer);
    setErrors(check.errors);
    if (!check.ok) {
      if (check.focusId) document.getElementById(check.focusId)?.focus();
      return;
    }
    setSheetOpen(false);
    setNotice('');
    void flow.submitNew({
      serviceIds: summary.lines.map((l) => l.serviceId),
      barberId,
      date,
      start: slot,
      name: check.name,
      countryId: booking.customer.countryId,
      countryPrefix: countryOf(booking.customer.countryId).prefix,
      phone: check.phoneDigits,
      email: check.email,
    });
  };

  const onFinish = (next: string) => {
    leavingRef.current = true;
    flow.close();
    booking.reset();
    router.push(next);
  };

  const rows = (id: string) => <TicketRows id={id} summary={summary} step={step} barberName={barberName} date={date} slot={slot} />;

  return (
    <>
      {step === 1 && (
        <div className="selArea s1">
          <div className="selR">
            <ServicePhotos selected={selectedServices} />
          </div>
          <div className="selL">
            <div className="step stSvc">
              <h2>
                <i aria-hidden="true"></i>Servicios<span className="multi">Podés elegir más de uno</span>
              </h2>
              <ServicePicker
                categories={site.categories}
                services={site.services}
                selectedIds={booking.serviceIds}
                openCategories={booking.openCategories}
                onToggleService={booking.toggleService}
                onOpenCategories={booking.setOpenCategories}
              />
            </div>
          </div>
        </div>
      )}

      {step === 2 && (
        <>
          <div className="full s2">
            <Link className="back" href={appointment ? `/turno/${appointment.code}` : '/reservar'}>
              {appointment ? '← Volver a mi turno' : '← Cambiar servicios'}
            </Link>
          </div>
          <div className="step full s2 stBarb">
            <h2>
              <i aria-hidden="true"></i>Barbero
            </h2>
            <BarberPicker
              barbers={site.barbers}
              selected={barberId}
              onSelect={(id) => {
                booking.setBarber(id);
                calendar.show();
              }}
            />
          </div>
          <div className="step full s2">
            <h2>
              <i aria-hidden="true"></i>Día
            </h2>
            <DayPicker
              date={date}
              loading={openDays === null}
              today={today}
              lastDay={lastDay}
              openDays={openDays ?? []}
              calendar={calendar}
              onSelect={booking.setDate}
            />
          </div>
          <div className="step full s2">
            <h2>
              <i aria-hidden="true"></i>Horario
            </h2>
            <SlotGrid
              hasServices={summary.lines.length > 0}
              slots={visibleSlots}
              selected={slot}
              failed={daysFailed || slotsFailed}
              onRetry={daysFailed ? retryDays : refresh}
              onSelect={(start) => {
                setNotice('');
                booking.setSlot(start);
              }}
            />
            {notice && (
              <div className="err" role="alert">
                {notice}
              </div>
            )}
          </div>
        </>
      )}

      <TicketAside
        step={step}
        rescheduling={rescheduling}
        summary={summary}
        barberName={barberName}
        date={date}
        slot={slot}
        sheetOpen={sheetVisible}
        onToggleSheet={toggleSheet}
        canContinue={step === 1 ? summary.lines.length > 0 : slot !== null && flow.view === null}
        onContinue={onContinue}
        barRef={barRef}
      >
        {step === 2 && !rescheduling && <CustomerForm value={booking.customer} errors={errors} onChange={booking.setCustomerField} />}
      </TicketAside>

      {sheetVisible && (
        <BookingSheet barHeight={barHeight} onClose={() => setSheetOpen(false)}>
          {rows('tkL2')}
        </BookingSheet>
      )}

      <ConfirmModal view={flow.view} onFinish={onFinish} />
    </>
  );
}
