'use client';

import { useState } from 'react';
import { ApiError } from '@/core/types';
import { isValidEmail } from '@/lib/format';
import { useApi } from '@/modules/shared/AppProviders';

interface MailBoxProps {
  code: string;
  /** Correo que se ingresó al reservar (ya se envió), o null. */
  initialEmail: string | null;
}

/** Dentro de la caja del enlace: confirma el envío, o pide el correo para enviarlo ahora. */
export function MailBox({ code, initialEmail }: MailBoxProps) {
  const api = useApi();
  const [sentTo, setSentTo] = useState<string | null>(initialEmail);
  const [value, setValue] = useState('');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);

  const send = async () => {
    const email = value.trim();
    if (!isValidEmail(email)) {
      setError('Poné un correo válido');
      document.getElementById('mMail')?.focus();
      return;
    }
    setError('');
    setSending(true);
    try {
      await api.sendLinkByEmail(code, email);
      setSentTo(email);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'No pudimos enviar el correo. Probá de nuevo.');
    } finally {
      setSending(false);
    }
  };

  if (sentTo) {
    return (
      <div id="mMailBox">
        <p className="lnkOk">
          ✓ Te enviamos el enlace a {sentTo}
        </p>
      </div>
    );
  }
  return (
    <div id="mMailBox">
      <label htmlFor="mMail" className="note">
        ¿Querés recibirlo por correo?
      </label>
      <div className="lnkMail">
        <input id="mMail" type="email" inputMode="email" autoComplete="email" placeholder="Tu correo" value={value} onChange={(e) => setValue(e.target.value)} />
        <button type="button" className="btn ghost" id="mSend" disabled={sending} onClick={send}>
          Enviar
        </button>
      </div>
      <div className="err" id="eMM">{error}</div>
    </div>
  );
}
