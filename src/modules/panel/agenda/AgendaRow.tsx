'use client';

import type { AgendaItem } from '@/core/types';
import { formatMinutes } from '@/lib/dates';
import { money, whatsappLink } from '@/lib/format';
import { CheckIcon, TrashIcon, WhatsappSimpleIcon } from '@/modules/shared/icons';

interface AgendaRowProps {
  item: AgendaItem;
  barberName: string;
  businessName: string;
  /** Texto del día para el recordatorio ("jueves, 17 de diciembre"). */
  dayLabel: string;
  cashEnabled: boolean;
  armed: boolean;
  onCharge: (item: AgendaItem) => void;
  onToggleAttended: (item: AgendaItem) => void;
  onDelete: (item: AgendaItem) => void;
}

/** Número para el recordatorio: el completo, o (turnos de muestra) el nacional con prefijo. */
const reminderNumber = (a: AgendaItem): string =>
  a.whatsapp || (a.customerPhone ? '549' + a.customerPhone.replace(/^0|^54|^549/, '') : '');

export function AgendaRow({ item: a, barberName, businessName, dayLabel, cashEnabled, armed, onCharge, onToggleAttended, onDelete }: AgendaRowProps) {
  const names = a.lines.map((l) => l.name).join(' + ');
  const num = reminderNumber(a);
  const reminder = num
    ? whatsappLink(num, `Hola ${a.customerName}! Te recordamos tu turno en ${businessName}: ${names}, ${dayLabel} a las ${formatMinutes(a.start)}. ¡Te esperamos!`)
    : '';
  const charged = cashEnabled && a.charged;
  const done = a.status === 'attended' || charged;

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
        {cashEnabled && !charged ? (
          <button className="ib cob" type="button" title="Cobrar turno" aria-label="Cobrar turno" onClick={() => onCharge(a)}>₲</button>
        ) : null}
        <button className="ib" type="button" title="Marcar atendido" aria-label="Marcar atendido" onClick={() => onToggleAttended(a)}>
          <CheckIcon />
        </button>
        {a.isSample ? null : (
          <button className={`ib${armed ? ' arm' : ''}`} type="button" title="Eliminar turno" aria-label="Eliminar turno" onClick={() => onDelete(a)}>
            {armed ? '¿Eliminar?' : <TrashIcon />}
          </button>
        )}
      </span>
    </li>
  );
}
