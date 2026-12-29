'use client';

import type { CashMovement, MovementType } from '@/core/types';
import { MOVEMENT_LABEL, PAY_METHOD_LABEL } from '@/core/constants';
import { formatMinutes } from '@/lib/dates';
import { money } from '@/lib/format';
import { TrashIcon } from '@/modules/shared/icons';

/** Clase CSS de la etiqueta de cada tipo (la maqueta usa venta/gasto/adel). */
const TAG_CLASS: Record<MovementType, string> = { sale: 'venta', expense: 'gasto', advance: 'adel' };

interface MovementListProps {
  /** null mientras carga por primera vez. */
  movements: CashMovement[] | null;
  barberName: (id: string) => string;
  armedId: string | null;
  /** Sin esto (sin permiso de anular), no se muestra el botón. */
  onVoid?: (m: CashMovement) => void;
}

export function MovementList({ movements, barberName, armedId, onVoid }: MovementListProps) {
  if (!movements) return <ul className="agenda mvL" id="cL"></ul>;
  if (!movements.length) {
    return (
      <ul className="agenda mvL" id="cL">
        <li>
          <span></span>
          <span className="empty" style={{ gridColumn: '2/-1' }}>No hay movimientos este día.</span>
        </li>
      </ul>
    );
  }
  // Lo más reciente arriba.
  const rows = [...movements].sort((a, b) => b.minute - a.minute);
  return (
    <ul className="agenda mvL" id="cL">
      {rows.map((m) => {
        const negative = m.type !== 'sale';
        const sub = [m.barberId ? barberName(m.barberId) : '', m.type !== 'advance' ? PAY_METHOD_LABEL[m.method] : '']
          .filter(Boolean)
          .join(' · ');
        const armed = armedId === m.id;
        return (
          <li key={m.id}>
            <span className="t">{formatMinutes(m.minute)}</span>
            <span className="who">
              <b>
                {m.concept || MOVEMENT_LABEL[m.type]}
                <span className={`tag ${TAG_CLASS[m.type]}`}>{MOVEMENT_LABEL[m.type]}</span>
                {m.isSample ? <span className="tag ej">ejemplo</span> : null}
              </b>
              <small>{sub || '—'}</small>
            </span>
            <span className="acts">
              <span className={`amt${negative ? ' neg' : ''}`}>{negative ? '−' : '+'}{money(m.amount)}</span>
              {m.isSample || !onVoid ? null : (
                <button className={`ib${armed ? ' arm' : ''}`} type="button" title="Eliminar movimiento" aria-label="Eliminar movimiento" onClick={() => onVoid(m)}>
                  {armed ? '¿Eliminar?' : <TrashIcon />}
                </button>
              )}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
