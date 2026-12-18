'use client';

import { Modal } from '@/modules/shared/Modal';

interface CancelModalProps {
  open: boolean;
  /** "Corte + Barba · Jueves, 17 de diciembre a las 10:00". */
  summary: string;
  busy: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

/** "¿Cancelar tu turno?" con confirmación. El foco arranca en "No, mantener mi turno". */
export function CancelModal({ open, summary, busy, onConfirm, onClose }: CancelModalProps) {
  return (
    <Modal open={open} onClose={onClose} id="mCan" labelledBy="cnT">
      <div className="ticket aForm">
        <div className="top">
          <h3 id="cnT">¿Cancelar tu turno?</h3>
          <div id="cnS">{summary}</div>
        </div>
        <div className="act">
          <button type="button" className="btn danger" id="cnYes" disabled={busy} onClick={onConfirm}>
            Sí, cancelar turno
          </button>
          <button type="button" className="btn ghost" id="cnNo" autoFocus onClick={onClose}>
            No, mantener mi turno
          </button>
        </div>
      </div>
    </Modal>
  );
}
