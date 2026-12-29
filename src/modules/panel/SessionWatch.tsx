'use client';

import { useEffect, useState } from 'react';
import { readStaffMark } from '@/lib/staff-mark';
import { Modal } from '@/modules/shared/Modal';

/**
 * Una sola sesión por navegador: si en otra pestaña se ingresó con OTRA cuenta (o se salió), esta pestaña
 * ya no tiene su sesión. Se da cuenta mirando la marca del equipo (que lleva una etiqueta de la cuenta) al
 * volver a la pestaña y cada pocos segundos, y avisa. Al tocar "Entendido" vuelve a la bienvenida.
 */
export function SessionWatch({ tag, paused }: { tag: string; paused: boolean }) {
  const [lost, setLost] = useState<'other' | 'out' | null>(null);

  useEffect(() => {
    if (!tag || paused) return;
    const check = () => {
      const now = readStaffMark(document.cookie);
      if (now !== tag) setLost(now ? 'other' : 'out');
    };
    const id = window.setInterval(check, 2000);
    window.addEventListener('focus', check);
    document.addEventListener('visibilitychange', check);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('focus', check);
      document.removeEventListener('visibilitychange', check);
    };
  }, [tag, paused]);

  if (!lost || paused) return null;
  return (
    <Modal open onClose={() => undefined} id="mSession" labelledBy="ssT" closeOnBackdrop={false} closeOnEscape={false}>
      <div className="ticket">
        <div className="top">
          <h3 id="ssT">Se cerró tu sesión</h3>
        </div>
        <div className="aBody">
          <p>
            {lost === 'other'
              ? 'En este navegador se ingresó con otra cuenta, y se puede tener una sola cuenta abierta a la vez. Por eso se cerró la tuya.'
              : 'Se salió del panel desde otra pestaña de este navegador.'}
          </p>
          <p className="note">Para usar dos cuentas a la vez, abrí la otra en una ventana de incógnito o en otro navegador.</p>
        </div>
        <div className="act">
          {/* Recarga completa a propósito: no tiene que quedar nada en memoria de la cuenta anterior. */}
          {/* eslint-disable-next-line @next/next/no-location-assign-relative-destination */}
          <button className="btn" type="button" autoFocus onClick={() => window.location.assign('/')}>Entendido</button>
        </div>
      </div>
    </Modal>
  );
}
