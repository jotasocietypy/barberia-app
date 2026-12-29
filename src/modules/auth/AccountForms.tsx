'use client';

import Link from 'next/link';
import { useActionState, useState } from 'react';
import { activateFromEmail, requestPasswordReset, setNewPassword, signOut, verifyCode, type FormState } from '@/server/auth/actions';
import { FormMessage } from './FormMessage';
import { PasswordInput } from './PasswordInput';

const INITIAL: FormState = { error: '' };

/** "¿Olvidaste tu contraseña?" */
export function RecoverForm() {
  const [state, action, pending] = useActionState(requestPasswordReset, INITIAL);
  const [email, setEmail] = useState('');
  return (
    <form className="ticket login" action={action}>
      <div className="top">
        <h3>Recuperar acceso</h3>
        <div>Te mandamos un enlace para elegir una contraseña nueva.</div>
      </div>
      <div className="aBody">
        <div>
          <label htmlFor="rcMail">Correo de tu cuenta</label>
          <input id="rcMail" name="email" type="email" inputMode="email" autoComplete="username" placeholder="tu@correo.com" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <FormMessage state={state} />
      </div>
      <div className="act">
        <button className="btn" type="submit" disabled={pending}>{pending ? 'Enviando…' : 'Mandarme el enlace'}</button>
        <Link className="lgLink" href="/ingresar">Volver a ingresar</Link>
      </div>
    </form>
  );
}

/** Código de 6 cifras de la app de verificación (verificación en dos pasos). */
export function CodeForm({ next, email }: { next: string; email: string }) {
  const [state, action, pending] = useActionState(verifyCode, INITIAL);
  return (
    <div className="ticket login">
      <div className="top">
        <h3>Código</h3>
        <div>Abrí tu app de verificación y escribí el código de 6 números de {email}.</div>
      </div>
      <form className="aBody" action={action}>
        <input type="hidden" name="next" value={next} />
        <div>
          <label htmlFor="cdCode">Código</label>
          <input id="cdCode" className="otp" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,7}" maxLength={7} placeholder="123456" required autoFocus />
          <p className="note">Cambia cada 30 segundos: escribí el que se ve ahora.</p>
        </div>
        <FormMessage state={state} />
        <button className="btn" type="submit" disabled={pending}>{pending ? 'Verificando…' : 'Continuar'}</button>
      </form>
      <form className="act" action={signOut}>
        <p className="note" style={{ margin: 0 }}>
          ¿Perdiste el celular? Pedile al dueño de la barbería que te quite la verificación desde Equipo.
        </p>
        <button className="lgLink linkBtn" type="submit">Salir</button>
      </form>
    </div>
  );
}

/** Enlace del correo: se confirma con un botón (los antivirus que abren enlaces no lo gastan). */
export function ActivateForm({ tokenHash, type }: { tokenHash: string; type: string }) {
  const [state, action, pending] = useActionState(activateFromEmail, INITIAL);
  const invite = type === 'invite';
  return (
    <form className="ticket login" action={action}>
      <div className="top">
        <h3>{invite ? 'Bienvenido' : 'Contraseña nueva'}</h3>
        <div>{invite ? 'Ya casi: falta elegir tu contraseña.' : 'Vas a elegir una contraseña nueva.'}</div>
      </div>
      <div className="aBody">
        <input type="hidden" name="token_hash" value={tokenHash} />
        <input type="hidden" name="type" value={type} />
        <p>Tocá Continuar para seguir.</p>
        <FormMessage state={state} />
      </div>
      <div className="act">
        <button className="btn" type="submit" disabled={pending}>{pending ? 'Verificando…' : 'Continuar'}</button>
      </div>
    </form>
  );
}

/** Elegir la contraseña (después del enlace del correo). */
export function NewPasswordForm({ email }: { email: string }) {
  const [state, action, pending] = useActionState(setNewPassword, INITIAL);
  return (
    <form className="ticket login" action={action}>
      <div className="top">
        <h3>Tu contraseña</h3>
        <div>{email}</div>
      </div>
      <div className="aBody">
        <input type="email" name="username" autoComplete="username" value={email} readOnly hidden />
        <div>
          <label htmlFor="npPass">Contraseña nueva</label>
          <PasswordInput id="npPass" name="password" autoComplete="new-password" />
          <p className="note">Al menos 10 caracteres. Mejor una frase que te acuerdes.</p>
        </div>
        <div>
          <label htmlFor="npAgain">Repetila</label>
          <PasswordInput id="npAgain" name="again" autoComplete="new-password" />
        </div>
        <FormMessage state={state} />
      </div>
      <div className="act">
        <button className="btn" type="submit" disabled={pending}>{pending ? 'Guardando…' : 'Guardar y entrar'}</button>
      </div>
    </form>
  );
}
