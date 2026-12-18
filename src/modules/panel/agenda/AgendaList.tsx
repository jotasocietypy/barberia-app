'use client';

import type { Agenda, AgendaItem } from '@/core/types';

type LoadedAgenda = Agenda & { loadedAt: number };
import { AgendaRow } from './AgendaRow';

interface AgendaListProps {
  agenda: LoadedAgenda | null;
  barberName: (id: string) => string;
  businessName: string;
  dayLabel: string;
  cashEnabled: boolean;
  onCharge: (item: AgendaItem) => void;
  onToggleAttended: (item: AgendaItem) => void;
  onCancel: (item: AgendaItem) => void;
  onDelete: (item: AgendaItem) => void;
}

export function AgendaList({ agenda, barberName, businessName, dayLabel, cashEnabled, onCharge, onToggleAttended, onCancel, onDelete }: AgendaListProps) {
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
          nowMs={agenda.loadedAt}
          onCharge={onCharge}
          onToggleAttended={onToggleAttended}
          onCancel={onCancel}
          onDelete={onDelete}
        />
      ))}
    </ul>
  );
}
