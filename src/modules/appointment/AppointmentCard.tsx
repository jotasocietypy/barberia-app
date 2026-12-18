import { Fragment } from 'react';
import Link from 'next/link';
import type { BookingRules, PublicAppointment } from '@/core/types';
import { capitalize, formatDay, formatMinutes, parseDateKey } from '@/lib/dates';
import { money } from '@/lib/format';
import { rulesText, whyBlocked } from './appointment-text';

interface AppointmentCardProps {
  appointment: PublicAppointment;
  rules: BookingRules;
  /** Enlace "Escribir a la barbería" (WhatsApp). */
  whatsappHref: string;
  /** Mensaje de error de la última acción (cancelar/reprogramar), si lo hubo. */
  error: string;
  onReschedule: () => void;
  onCancel: () => void;
}

export const whenOf = (a: PublicAppointment): string => `${capitalize(formatDay(parseDateKey(a.date)))} a las ${formatMinutes(a.start)}`;

/** Ticket con el detalle del turno y las acciones que corresponden (reprogramar, cancelar, o ninguna). */
export function AppointmentCard({ appointment: a, rules, whatsappHref, error, onReschedule, onCancel }: AppointmentCardProps) {
  const cancelled = a.status === 'cancelled';
  const rows: [string, string][] = [
    [a.lines.length > 1 ? 'Servicios' : 'Servicio', a.lines.map((l) => l.name).join(' + ')],
    ['Barbero', a.barberName],
    ['Día y hora', whenOf(a)],
    ['Duración', `${a.totalMinutes} min`],
    ['Total', money(a.totalPrice)],
    ['A nombre de', a.customerName],
  ];

  let actions;
  if (cancelled || a.isPast) {
    actions = (
      <div className="act">
        <Link className="btn" href="/reservar">
          Reservar otro turno
        </Link>
      </div>
    );
  } else {
    const why = whyBlocked(a, rules);
    actions = (
      <>
        <div className="act">
          <button className="btn" id="tpRe" type="button" disabled={!a.canReschedule} onClick={onReschedule}>
            Reprogramar
          </button>
          <button className="btn ghost" id="tpCn" type="button" disabled={!a.canCancel} onClick={onCancel}>
            Cancelar turno
          </button>
        </div>
        {why.length > 0 && (
          <>
            <p className="why">{why.join(' ')} Escribile a la barbería y te ayudan.</p>
            <div className="act" style={{ paddingTop: 8 }}>
              <a className="btn ghost" target="_blank" rel="noopener" href={whatsappHref}>
                Escribir a la barbería
              </a>
            </div>
          </>
        )}
        <p className="rules">{rulesText(a, rules)}</p>
      </>
    );
  }

  return (
    <div className={`ticket tp${cancelled ? ' cn' : ''}`}>
      <div className="top">
        <h3>{cancelled ? 'Cancelado' : 'Turno reservado'}</h3>
        <span className="tag2">{cancelled ? 'Cancelado' : a.isPast ? 'Ya pasó' : 'Confirmado'}</span>
      </div>
      <dl>
        {rows.map(([label, value]) => (
          <Fragment key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </Fragment>
        ))}
      </dl>
      {error && <p className="why" role="alert">{error}</p>}
      {actions}
    </div>
  );
}
