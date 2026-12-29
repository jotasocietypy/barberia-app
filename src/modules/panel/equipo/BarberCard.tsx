'use client';

import type { Barber, BarberDayRow, DayHours } from '@/core/types';
import { money } from '@/lib/format';
import { TrashIcon } from '@/modules/shared/icons';
import { HoursEditor } from './HoursEditor';

interface BarberCardProps {
  barber: Barber;
  /** Resumen de hoy (null si todavía no hay datos). */
  today: BarberDayRow | null;
  onPatch: (apply: (b: Barber) => void) => void;
  /** Pide eliminarlo (la confirmación la muestra la pestaña). */
  onDelete: () => void;
}

export function BarberCard({ barber: b, today, onPatch, onDelete }: BarberCardProps) {
  const advances = today?.advances ?? 0;
  return (
    <div className={`eq${b.active ? '' : ' off'}`} data-b={b.id}>
      <div className="eqH">
        <span className="av">{(b.name.trim() || '?')[0].toUpperCase()}</span>
        <div>
          <input
            data-f="n"
            value={b.name}
            aria-label="Nombre"
            onChange={(e) => onPatch((x) => { x.name = e.target.value; })}
            onBlur={() => { if (!b.name.trim()) onPatch((x) => { x.name = 'Sin nombre'; }); }}
          />
          <input
            data-f="d"
            value={b.specialty}
            aria-label="Especialidad"
            placeholder="Especialidad"
            onChange={(e) => onPatch((x) => { x.specialty = e.target.value; })}
          />
        </div>
      </div>
      <div className="eqF">
        <label>
          Comisión %
          <input
            data-f="com"
            type="number"
            min={0}
            max={100}
            step={5}
            value={b.commissionPct}
            onChange={(e) => { const v = Math.max(0, Math.min(100, +e.target.value || 0)); onPatch((x) => { x.commissionPct = v; }); }}
          />
        </label>
        <label className="chk">
          <input data-f="on" type="checkbox" checked={b.active} onChange={(e) => { const v = e.target.checked; onPatch((x) => { x.active = v; }); }} />
          Activo
        </label>
      </div>
      <HoursEditor barber={b} onChange={(day, apply) => onPatch((x) => apply(x.hours[day] as DayHours))} />
      <div className="eqS">
        <span>
          Hoy: <b>{today?.appointments ?? 0}</b> turnos · <b>{money(today?.sales ?? 0)}</b> en ventas
          {advances > 0 && (
            <>
              {' '}· adelanto <b>{money(advances)}</b>
            </>
          )}
        </span>
        <button className="ib eqDel" type="button" title="Eliminar barbero" aria-label={`Eliminar a ${b.name}`} onClick={onDelete}>
          <TrashIcon />
        </button>
      </div>
    </div>
  );
}
