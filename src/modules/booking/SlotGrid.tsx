'use client';

import type { Minutes, Slot } from '@/core/types';
import { formatMinutes } from '@/lib/dates';

interface SlotGridProps {
  hasServices: boolean;
  /** null = cargando. */
  slots: Slot[] | null;
  selected: Minutes | null;
  onSelect: (start: Minutes) => void;
  /** No se pudieron cargar (conexión). */
  failed: boolean;
  onRetry: () => void;
}

/** Grilla de horarios que responde la API; los ocupados quedan deshabilitados. */
export function SlotGrid({ hasServices, slots, selected, onSelect, failed, onRetry }: SlotGridProps) {
  if (!hasServices) return <div id="slots"><div className="empty">Elegí un servicio para ver los horarios libres.</div></div>;
  if (failed)
    return (
      <div id="slots">
        <div className="empty" role="alert">
          <p>No pudimos cargar los horarios. Revisá tu conexión.</p>
          <button type="button" className="btn ghost" onClick={onRetry}>
            Reintentar
          </button>
        </div>
      </div>
    );
  if (slots === null) return <div id="slots" aria-busy="true"><div className="empty">Buscando horarios…</div></div>;
  const anyFree = slots.some((s) => s.free);
  return (
    <div id="slots">
      {anyFree ? (
        <div className="slots">
          {slots.map((s) => (
            <button key={s.start} type="button" className={`slot${selected === s.start ? ' sel' : ''}`} data-t={s.start} disabled={!s.free} onClick={() => onSelect(s.start)}>
              {formatMinutes(s.start)}
            </button>
          ))}
        </div>
      ) : (
        <div className="empty">No quedan horarios este día. Probá con otro día u otro barbero.</div>
      )}
    </div>
  );
}
