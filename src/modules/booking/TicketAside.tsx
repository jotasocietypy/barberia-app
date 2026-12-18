'use client';

import type { ReactNode, Ref } from 'react';
import { money } from '@/lib/format';
import { formatDay, formatMinutes, parseDateKey } from '@/lib/dates';
import type { Minutes } from '@/core/types';
import type { Summary } from './summary';
import { TicketRows } from './TicketRows';

interface TicketAsideProps {
  step: 1 | 2;
  rescheduling: boolean;
  summary: Summary;
  barberName: string;
  date: string | null;
  slot: Minutes | null;
  sheetOpen: boolean;
  onToggleSheet: () => void;
  /** Se habilita según el paso: servicios elegidos (paso 1) o horario elegido (paso 2). */
  canContinue: boolean;
  onContinue: () => void;
  barRef: Ref<HTMLDivElement>;
  /** "Tus datos" (solo paso 2 y sin reprogramar). */
  children?: ReactNode;
}

/** Ticket "Tu turno": resumen, datos del cliente y la barra inferior con el botón principal. */
export function TicketAside({
  step, rescheduling, summary, barberName, date, slot, sheetOpen, onToggleSheet, canContinue, onContinue, barRef, children,
}: TicketAsideProps) {
  const has = summary.lines.length > 0;
  const s1 = step === 1;
  const count = summary.lines.length > 1 ? `${summary.lines.length} servicios` : summary.lines[0]?.name ?? '';
  const second = s1
    ? `${summary.totalMinutes} min en total`
    : slot != null && date
      ? `${formatDay(parseDateKey(date))} a las ${formatMinutes(slot)}`
      : 'Elegí un horario';
  const goLabel = s1 ? 'Último paso' : rescheduling ? 'Confirmar nuevo horario' : 'Confirmar turno';
  const sub = s1 ? 'Elegí tus servicios' : rescheduling ? 'Elegí el nuevo horario' : 'Revisá y confirmá';

  return (
    <aside className="tk" aria-label="Resumen del turno">
      <div className="tkTop">
        <h3>Tu turno</h3>
        <small id="tkS">{sub}</small>
      </div>
      <TicketRows id="tkL" summary={summary} step={step} barberName={barberName} date={date} slot={slot} />
      {children}
      <div className="bar" id="bar" ref={barRef}>
        <button type="button" className="sum" id="sum" aria-expanded={sheetOpen} aria-controls="sheet" disabled={!has} onClick={onToggleSheet}>
          {has ? (
            <>
              <span>
                <b>
                  {count} · {money(summary.totalPrice)}
                </b>
                <br />
                {second}
                <span className="more">{sheetOpen ? 'Ocultar detalle' : 'Ver detalle'}</span>
              </span>
              <span className="chev" aria-hidden="true">
                ▴
              </span>
            </>
          ) : (
            'Elegí un servicio para empezar'
          )}
        </button>
        <button type="button" className="btn" id="go" disabled={!canContinue} onClick={onContinue}>
          {goLabel}
        </button>
      </div>
    </aside>
  );
}

