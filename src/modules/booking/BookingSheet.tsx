'use client';

import type { CSSProperties, ReactNode } from 'react';

interface BookingSheetProps {
  /** Alto de la barra inferior, para apoyar la hoja encima de ella. */
  barHeight: number;
  onClose: () => void;
  children: ReactNode;
}

/** Hoja "Tu turno" con el detalle, que sube desde la barra inferior en pantallas chicas. */
export function BookingSheet({ barHeight, onClose, children }: BookingSheetProps) {
  return (
    <div className="sheet" id="sheet" style={{ '--barH': `${barHeight}px` } as CSSProperties}>
      <div className="sheetBg" data-x onClick={onClose} />
      <div className="sheetP" role="dialog" aria-modal="true" aria-labelledby="shT">
        <div className="tkTop">
          <h3 id="shT">Tu turno</h3>
          <small>Revisá y confirmá</small>
          <button type="button" className="sheetX" data-x aria-label="Cerrar detalle" onClick={onClose}>
            ×
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
