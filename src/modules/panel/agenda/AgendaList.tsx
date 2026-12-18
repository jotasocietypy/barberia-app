'use client';

import type { Agenda, AgendaItem } from '@/core/types';
import { AgendaRow } from './AgendaRow';

interface AgendaListProps {
  agenda: Agenda | null;
  barberName: (id: string) => string;
  businessName: string;
  dayLabel: string;
  cashEnabled: boolean;
  armedId: string | null;
  onCharge: (item: AgendaItem) => void;
  onToggleAttended: (item: AgendaItem) => void;
  onDelete: (item: AgendaItem) => void;
}

export function AgendaList({ agenda, barberName, businessName, dayLabel, cashEnabled, armedId, onCharge, onToggleAttended, onDelete }: AgendaListProps) {
  if (!agenda) return <ul className="agenda" id="agenda"></ul>;
  if (!agenda.items.length || !agenda.isOpen) {
    return (
      <ul className="agenda" id="agenda">
        <li>
          <span></span>
          <span className="empty" style={{ gridColumn: '1/-1' }}>No hay turnos este día.</span>
        </li>
      </ul>
    );
  }
  return (
    <ul className="agenda" id="agenda">
      {agenda.items.map((a) => (
        <AgendaRow
          key={a.id}
          item={a}
          barberName={barberName(a.barberId)}
          businessName={businessName}
          dayLabel={dayLabel}
          cashEnabled={cashEnabled}
          armed={armedId === a.id}
          onCharge={onCharge}
          onToggleAttended={onToggleAttended}
          onDelete={onDelete}
        />
      ))}
    </ul>
  );
}
