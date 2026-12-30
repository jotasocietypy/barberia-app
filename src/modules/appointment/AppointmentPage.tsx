'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ApiError, type PublicAppointment } from '@/core/types';
import { whatsappLink } from '@/lib/format';
import { useBooking } from '@/modules/booking/BookingProvider';
import { useApi, useSite } from '@/modules/shared/AppProviders';
import { SiteFooter } from '@/modules/shared/SiteFooter';
import { AppointmentCard, whenOf } from './AppointmentCard';
import { CancelModal } from './CancelModal';

type Loaded = { code: string; appointment: PublicAppointment | null; failed?: boolean };

/** Página del enlace del turno (`/turno/<código>`): detalle, cancelar y reprogramar. */
export function AppointmentPage({ code }: { code: string }) {
  const api = useApi();
  const router = useRouter();
  const { site } = useSite();
  const { startReschedule } = useBooking();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    api
      .getAppointmentByCode(code)
      .then((appointment) => alive && setLoaded({ code, appointment }))
      .catch(() => alive && setLoaded({ code, appointment: null, failed: true }));
    return () => {
      alive = false;
    };
  }, [api, code, attempt]);

  const current = loaded?.code === code ? loaded : null;
  const appointment = current?.appointment ?? null;
  const shopName = site?.business.name ?? '';
  const whatsappHref = site ? whatsappLink(site.shopWhatsapp, `Hola ${shopName}! Te escribo por mi turno.`) : '#';

  const reschedule = () => {
    if (!appointment) return;
    startReschedule(appointment);
    router.push(`/reservar/ultimo-paso?reprogramar=${encodeURIComponent(appointment.code)}`);
  };

  const cancel = async () => {
    if (!appointment || busy) return;
    setBusy(true);
    setError('');
    try {
      const updated = await api.cancelAppointment(appointment.code);
      setLoaded({ code, appointment: updated });
      setCancelOpen(false);
      window.scrollTo(0, 0);
    } catch (e) {
      setCancelOpen(false);
      // Puede que el turno haya cambiado mientras tanto: se vuelve a pedir y se avisa.
      const fresh = await api.getAppointmentByCode(code).catch(() => appointment);
      setLoaded({ code, appointment: fresh });
      setError(e instanceof ApiError && e.code === 'not_allowed' ? 'Ya no se puede cancelar desde acá.' : 'No pudimos cancelar el turno. Probá de nuevo.');
    } finally {
      setBusy(false);
    }
  };

  const cancelled = appointment?.status === 'cancelled';
  let title = 'Tu turno';
  let text = '';
  if (current?.failed) text = 'No pudimos cargar tu turno.';
  else if (current && !appointment) title = 'Turno no encontrado';
  else if (appointment) {
    title = cancelled ? 'Turno cancelado' : 'Tu turno';
    text = cancelled ? 'Liberamos el horario. ¡Gracias por avisar!' : appointment.isPast ? 'Este turno ya pasó.' : 'Desde acá podés cancelarlo o cambiarlo de horario.';
  }

  return (
    <section id="vTurno">
      <div className="hero">
        <h1 id="tpH">{title}</h1>
        <p id="tpP">{text}</p>
      </div>
      <main>
        <div className="tpW" id="tpBody">
          {current?.failed && (
            <div className="ticket">
              <div className="top">
                <h3>Problema de conexión</h3>
                <div>Tu turno no cambió. Revisá tu conexión y probá de nuevo.</div>
              </div>
              <div className="act">
                <button className="btn" type="button" onClick={() => setAttempt((n) => n + 1)}>
                  Reintentar
                </button>
              </div>
            </div>
          )}
          {current && !current.failed && !appointment && (
            <div className="ticket">
              <div className="top">
                <h3>No encontramos este turno</h3>
                <div>El enlace no es válido o el turno ya pasó.</div>
              </div>
              <div className="act">
                <a className="btn ghost" target="_blank" rel="noopener" href={whatsappHref}>
                  Escribir a la barbería
                </a>
                <Link className="btn" href="/reservar">
                  Reservar un turno
                </Link>
              </div>
            </div>
          )}
          {appointment && site && (
            <AppointmentCard
              appointment={appointment}
              rules={site.rules}
              whatsappHref={whatsappHref}
              error={error}
              onReschedule={reschedule}
              onCancel={() => setCancelOpen(true)}
            />
          )}
        </div>
      </main>
      <SiteFooter site={site} />
      <CancelModal
        open={cancelOpen && !!appointment}
        summary={appointment ? `${appointment.lines.map((l) => l.name).join(' + ')} · ${whenOf(appointment)}` : ''}
        busy={busy}
        onConfirm={cancel}
        onClose={() => setCancelOpen(false)}
      />
    </section>
  );
}
