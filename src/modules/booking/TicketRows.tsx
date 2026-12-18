import { Fragment } from 'react';
import type { Minutes } from '@/core/types';
import { capitalize, formatDay, formatMinutes, parseDateKey } from '@/lib/dates';
import { money } from '@/lib/format';
import type { Summary } from './summary';

interface TicketRowsProps {
  id: string;
  summary: Summary;
  /** En el paso 1 solo se ven los servicios, la duración y el total. */
  step: 1 | 2;
  barberName: string;
  date: string | null;
  slot: Minutes | null;
}

function Row({ label, value, className }: { label: string; value: string | null; className?: string }) {
  return (
    <>
      <dt>{label}</dt>
      <dd className={value == null ? 'no' : className || ''}>{value == null ? '—' : value}</dd>
    </>
  );
}

/** Lista `dl.tkL` del resumen del turno (se usa en el ticket lateral y en la hoja de detalle). */
export function TicketRows({ id, summary, step, barberName, date, slot }: TicketRowsProps) {
  const has = summary.lines.length > 0;
  return (
    <dl className="tkL" id={id}>
      {has ? (
        <>
          <dt className="hd">{summary.lines.length > 1 ? 'Servicios' : 'Servicio'}</dt>
          {summary.lines.map((l) => (
            <Fragment key={l.serviceId}>
              <dt className="sv">{l.name}</dt>
              <dd className="sv">{money(l.price)}</dd>
            </Fragment>
          ))}
          <span className="sep" />
        </>
      ) : (
        <Row label="Servicio" value={null} />
      )}
      {step === 2 && (
        <>
          <Row label="Barbero" value={barberName} />
          <Row label="Día" value={date ? capitalize(formatDay(parseDateKey(date))) : null} />
          <Row label="Hora" value={slot != null ? formatMinutes(slot) + ' hs' : null} />
        </>
      )}
      <Row label="Duración" value={has ? summary.totalMinutes + ' min' : null} />
      <Row label="Total" value={has ? money(summary.totalPrice) : null} className="tot" />
    </dl>
  );
}
