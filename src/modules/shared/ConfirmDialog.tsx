'use client';

import { useState, type ReactNode } from 'react';
import { Modal } from './Modal';

interface ConfirmDialogProps {
  title: string;
  children: ReactNode;
  /** Texto del botón que confirma (rojo). */
  confirmLabel: string;
  /** Texto del botón que no hace nada. */
  backLabel?: string;
  /** Si devuelve un texto, se muestra como error y la ventana queda abierta. */
  onConfirm: () => Promise<string | void>;
  onClose: () => void;
}

/**
 * Ventana de confirmación para acciones delicadas (cancelar o eliminar un turno), con el estilo de las
 * ventanas de la maqueta: el botón rojo confirma y el otro vuelve sin hacer nada.
 */
export function ConfirmDialog({ title, children, confirmLabel, backLabel = 'Volver', onConfirm, onClose }: ConfirmDialogProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const confirm = async () => {
    setBusy(true);
    setError('');
    const problem = await onConfirm();
    if (problem) {
      setError(problem);
      setBusy(false);
    }
  };

  return (
    <Modal open onClose={busy ? () => undefined : onClose} labelledBy="cfT">
      <div className="ticket">
        <div className="top">
          <h3 id="cfT">{title}</h3>
        </div>
        <div className="aBody">
          <div>{children}</div>
          {error ? <div className="err" role="alert">{error}</div> : null}
        </div>
        <div className="act">
          <button className="btn danger" type="button" disabled={busy} autoFocus onClick={() => void confirm()}>
            {confirmLabel}
          </button>
          <button className="btn ghost" type="button" disabled={busy} onClick={onClose}>{backLabel}</button>
        </div>
      </div>
    </Modal>
  );
}
