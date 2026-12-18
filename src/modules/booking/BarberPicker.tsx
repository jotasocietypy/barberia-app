'use client';

import type { BarberChoice, PublicBarber } from '@/core/types';

interface BarberPickerProps {
  barbers: PublicBarber[];
  selected: BarberChoice;
  onSelect: (id: BarberChoice) => void;
}

/** "El primero libre" + un botón por barbero activo. */
export function BarberPicker({ barbers, selected, onSelect }: BarberPickerProps) {
  return (
    <div className="grid" id="barbs">
      <button type="button" className={`opt barb${selected === 'any' ? ' sel' : ''}`} data-b="any" aria-pressed={selected === 'any'} onClick={() => onSelect('any')}>
        <span className="av">★</span>
        <span>
          <b>El primero libre</b>
          <small>Más horarios disponibles</small>
        </span>
      </button>
      {barbers.map((b) => (
        <button key={b.id} type="button" className={`opt barb${selected === b.id ? ' sel' : ''}`} data-b={b.id} aria-pressed={selected === b.id} onClick={() => onSelect(b.id)}>
          <span className="av">{b.name[0]}</span>
          <span>
            <b>{b.name}</b>
            <small>{b.specialty}</small>
          </span>
        </button>
      ))}
    </div>
  );
}
