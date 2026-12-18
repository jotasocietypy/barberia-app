'use client';

import { useEffect, type ReactNode } from 'react';

interface ModalProps {
  open: boolean;
  /** Se llama con Escape y al tocar el fondo (si `closeOnBackdrop`). */
  onClose: () => void;
  /** id del contenedor `.modal` (algunos estilos dependen de él, p. ej. `modal`). */
  id?: string;
  labelledBy: string;
  closeOnBackdrop?: boolean;
  closeOnEscape?: boolean;
  children: ReactNode;
}

/**
 * Ventana emergente de la maqueta: `.modal.on` con un `.ticket` adentro (el contenido lo pone quien la usa).
 * Solo se monta cuando está abierta, así la animación de entrada corre cada vez.
 */
export function Modal({ open, onClose, id, labelledBy, closeOnBackdrop = true, closeOnEscape = true, children }: ModalProps) {
  useEffect(() => {
    if (!open || !closeOnEscape) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, closeOnEscape, onClose]);

  if (!open) return null;
  return (
    <div
      className="modal on"
      id={id}
      role="dialog"
      aria-modal="true"
      aria-labelledby={labelledBy}
      onClick={(e) => {
        if (closeOnBackdrop && e.target === e.currentTarget) onClose();
      }}
    >
      {children}
    </div>
  );
}
