'use client';

import type { AgendaItem } from '@/core/types';
import { formatMinutes, startMs } from '@/lib/dates';
import { money, whatsappLink } from '@/lib/format';
import { BanIcon, CheckIcon, TrashIcon, WhatsappSimpleIcon } from '@/modules/shared/icons';

/** Qué botones ve la cuenta (según los permisos de su rol). */
export interface AgendaActions {
  /** Cobrar (módulo de caja + permiso). */
  charge: boolean;
  /** Marcar atendido. */
  mark: boolean;
  cancel: boolean;
  /** Eliminar turnos cancelados. */
  remove: boolean;
  /** Ver el teléfono (botón de recordatorio por WhatsApp). */
  phone: boolean;
}

interface AgendaRowProps {
  item: AgendaItem;
  actions: AgendaActions;
  barberName: string;
  businessName: string;
  /** Texto del día para el recordatorio ("jueves, 17 de diciembre"). */
  dayLabel: string;
  cashEnabled: boolean;
  /** Hora de referencia (la de carga de la agenda) para saber si el turno ya empezó. */
  nowMs: number;
  onCharge: (item: AgendaItem) => void;
  onToggleAttended: (item: AgendaItem) => void;
  onCancel: (item: AgendaItem) => void;
  onDelete: (item: AgendaItem) => void;
}

/** Número para el recordatorio: el completo, o (turnos de muestra) el nacional con prefijo. */
const reminderNumber = (a: AgendaItem): string =>
  a.whatsapp || (a.customerPhone ? '549' + a.customerPhone.replace(/^0|^54|^549/, '') : '');

export function AgendaRow({ item: a, actions, barberName, businessName, dayLabel, cashEnabled, nowMs, onCharge, onToggleAttended, onCancel, onDelete }: AgendaRowProps) {
  const names = a.lines.map((l) => l.name).join(' + ');
  const num = actions.phone ? reminderNumber(a) : '';
  const reminder = num
    ? whatsappLink(num, `Hola ${a.customerName}! Te recordamos tu turno en ${businessName}: ${names}, ${dayLabel} a las ${formatMinutes(a.start)}. ¡Te esperamos!`)
    : '';
  const charged = cashEnabled && a.charged;
  const done = a.status === 'attended' || charged;
  const cancelled = a.status === 'cancelled';
  // Cancelar: solo un turno confirmado que todavía no empezó (si ya pasó, se marca "no se presentó").
  const canCancel = actions.cancel && !a.isSample && a.status === 'confirmed' && !charged && startMs(a.date, a.start) > nowMs;

  if (cancelled) {
    return (
      <li className="cancel">
        <span className="t">{formatMinutes(a.start)}</span>
        <span className="who">
          <b>{a.customerName}<span className="tag x">cancelado</span></b>
          <small>{names} · {barberName} · {money(a.totalPrice)}</small>
        </span>
        <span className="acts">
          {a.isSample || !actions.remove ? null : (
            <button className="ib" type="button" title="Eliminar turno" aria-label="Eliminar turno" onClick={() => onDelete(a)}>
              <TrashIcon />
            </button>
          )}
        </span>
      </li>
    );
  }

  return (
    <li className={done ? 'done' : ''}>
      <span className="t">{formatMinutes(a.start)}</span>
      <span className="who">
        <b>
          {a.customerName}
          {a.isSample ? null : a.source === 'counter' ? <span className="tag m">mostrador</span> : <span className="tag">online</span>}
          {charged ? <span className="tag c">cobrado</span> : null}
        </b>
        <small>{names} · {barberName} · {money(a.totalPrice)}</small>
      </span>
      <span className="acts">
        {reminder ? (
          <a className="ib" href={reminder} target="_blank" rel="noopener" title="Recordar por WhatsApp" aria-label="Recordar por WhatsApp">
            <WhatsappSimpleIcon />
          </a>
        ) : null}
        {cashEnabled && actions.charge && !charged ? (
          <button className="ib cob" type="button" title="Cobrar turno" aria-label="Cobrar turno" onClick={() => onCharge(a)}>₲</button>
        ) : null}
        {actions.mark ? (
          <button className="ib" type="button" title="Marcar atendido" aria-label="Marcar atendido" onClick={() => onToggleAttended(a)}>
            <CheckIcon />
          </button>
        ) : null}
        {canCancel ? (
          <button className="ib" type="button" title="Cancelar turno" aria-label="Cancelar turno" onClick={() => onCancel(a)}>
            <BanIcon />
          </button>
        ) : null}
      </span>
    </li>
  );
}
