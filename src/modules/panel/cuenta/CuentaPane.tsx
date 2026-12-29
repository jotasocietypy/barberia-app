'use client';

import { useActionState, useEffect, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import {
  changePassword,
  confirmAppEnroll,
  confirmEmailChange,
  disableApp,
  requestEmailChange,
  startAppEnroll,
  type AppEnrollStart,
} from '@/server/auth/account-actions';
import type { FormState } from '@/server/auth/actions';
import { FormMessage } from '@/modules/auth/FormMessage';
import { PasswordInput } from '@/modules/auth/PasswordInput';
import { usePanel, usePanelSubtitle } from '../PanelProvider';

const INITIAL: FormState = { error: '' };

/** "Mi cuenta": correo, contraseña y verificación en dos pasos. La ve todo el equipo. */
export function CuentaPane() {
  const { access } = usePanel();
  usePanelSubtitle('Tu correo, tu contraseña y la verificación en dos pasos');
  return (
    <div className="adm2 cardsEq" style={{ marginTop: 0 }}>
      <EmailCard />
      <PasswordCard />
      <TwoStepCard />
      <section className="card">
        <h3>Tu lugar en el equipo</h3>
        <dl className="acDl">
          <div><dt>Rol</dt><dd>{access.roleName}{access.barberName ? ` · ${access.barberName}` : ''}</dd></div>
          <div><dt>Barbería</dt><dd>{access.tenantName}</dd></div>
        </dl>
        <p className="note">Para cambiar el rol, hablá con el dueño de la barbería.</p>
      </section>
    </div>
  );
}

/** Correo de ingreso: se cambia con la contraseña actual y un código que llega al correo nuevo. */
function EmailCard() {
  const { access } = usePanel();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [asked, ask, asking] = useActionState(requestEmailChange, INITIAL);
  const [done, confirm, confirming] = useActionState(confirmEmailChange, INITIAL);
  useEffect(() => {
    if (done.ok) router.refresh(); // el panel vuelve a leer la cuenta, con el correo nuevo
  }, [done.ok, router]);

  return (
    <section className="card">
      <h3>Correo de ingreso</h3>
      <dl className="acDl">
        <div><dt>Ingresás con</dt><dd>{access.email}</dd></div>
      </dl>
      {done.ok ? (
        <FormMessage state={done} />
      ) : !open ? (
        <button className="btn ghost" type="button" onClick={() => setOpen(true)}>Cambiar correo</button>
      ) : !asked.ok ? (
        <form className="aBody" style={{ padding: 0 }} action={ask}>
          <div>
            <label htmlFor="emNew">Correo nuevo</label>
            <input id="emNew" name="newEmail" type="email" inputMode="email" autoComplete="email" required />
          </div>
          <div>
            <label htmlFor="emPass">Tu contraseña actual</label>
            <PasswordInput id="emPass" name="password" autoComplete="current-password" />
          </div>
          <FormMessage state={asked} />
          <div className="acRow">
            <button className="btn" type="submit" disabled={asking}>{asking ? 'Enviando…' : 'Mandar código al correo nuevo'}</button>
            <button className="btn ghost" type="button" onClick={() => setOpen(false)}>Cancelar</button>
          </div>
        </form>
      ) : (
        <form className="aBody" style={{ padding: 0 }} action={confirm}>
          <FormMessage state={asked} />
          <div>
            <label htmlFor="emCode">Código</label>
            <input id="emCode" className="otp" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={7} placeholder="123456" required />
          </div>
          <FormMessage state={done} />
          <div>
            <button className="btn" type="submit" disabled={confirming}>{confirming ? 'Confirmando…' : 'Confirmar correo nuevo'}</button>
          </div>
        </form>
      )}
    </section>
  );
}

function PasswordCard() {
  const { access } = usePanel();
  const [state, action, pending] = useActionState(changePassword, INITIAL);
  return (
    <section className="card">
      <h3>Contraseña</h3>
      <form className="aBody" style={{ padding: 0 }} action={action}>
        <input type="email" name="username" autoComplete="username" value={access.email} readOnly hidden />
        <div>
          <label htmlFor="acPass">Contraseña nueva</label>
          <PasswordInput id="acPass" name="password" autoComplete="new-password" />
          <p className="note">Al menos 10 caracteres.</p>
        </div>
        <div>
          <label htmlFor="acAgain">Repetila</label>
          <PasswordInput id="acAgain" name="again" autoComplete="new-password" />
        </div>
        <FormMessage state={state} />
        <div>
          <button className="btn" type="submit" disabled={pending}>{pending ? 'Guardando…' : 'Cambiar contraseña'}</button>
        </div>
      </form>
    </section>
  );
}

/**
 * Verificación en dos pasos con una app (Google Authenticator, Microsoft Authenticator, 2FAS…). Opcional
 * para todos. Activar: QR + primer código. Desactivar: pide un código vigente de la app.
 */
function TwoStepCard() {
  const { access } = usePanel();
  const router = useRouter();
  const [setup, setSetup] = useState<AppEnrollStart | null>(null);
  const [starting, start] = useTransition();
  const [turningOff, setTurningOff] = useState(false);
  const [enrolled, confirm, confirming] = useActionState(confirmAppEnroll, INITIAL);
  const [disabled, disable, disabling] = useActionState(disableApp, INITIAL);
  const ok = enrolled.ok || disabled.ok;
  useEffect(() => {
    if (ok) router.refresh(); // el panel vuelve a leer la cuenta (activada / desactivada)
  }, [ok, router]);
  const begin = () =>
    start(async () => {
      setSetup(await startAppEnroll());
    });
  const recommended = !access.hasMfa && (access.isSupport || access.roleCode === 'owner');

  return (
    <section className="card">
      <h3>
        Verificación en dos pasos
        <span className={`tag ${access.hasMfa ? 'c' : 'ej'}`}>{access.hasMfa ? 'activada' : 'desactivada'}</span>
      </h3>
      <p className="note" style={{ marginTop: 0 }}>
        Además de la contraseña, al ingresar te pedimos el código de 6 números de una app en tu celular. Si alguien
        consigue tu contraseña, sin tu celular igual no puede entrar. Es opcional y gratis.
      </p>
      {recommended ? (
        <p className="note">
          {access.isSupport ? 'Recomendada para los admins de plataforma: tu cuenta puede ver todas las barberías.' : 'Recomendada para el dueño: tu cuenta maneja todo el panel.'}
        </p>
      ) : null}

      {ok ? (
        <FormMessage state={enrolled.ok ? enrolled : disabled} />
      ) : access.hasMfa ? (
        !turningOff ? (
          <div>
            <button className="btn ghost" type="button" onClick={() => setTurningOff(true)}>Desactivar</button>
          </div>
        ) : (
          <form className="aBody" style={{ padding: 0 }} action={disable}>
            <div>
              <label htmlFor="tfOff">Código de la app</label>
              <input id="tfOff" className="otp" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={7} placeholder="123456" required autoFocus />
              <p className="note">Para desactivarla, escribí el código que muestra la app ahora.</p>
            </div>
            <FormMessage state={disabled} />
            <div className="acRow">
              <button className="btn" type="submit" disabled={disabling}>{disabling ? 'Desactivando…' : 'Desactivar'}</button>
              <button className="btn ghost" type="button" onClick={() => setTurningOff(false)}>Cancelar</button>
            </div>
          </form>
        )
      ) : !setup?.factorId ? (
        <>
          {setup?.error ? <p className="err" role="alert">{setup.error}</p> : null}
          <div>
            <button className="btn" type="button" onClick={begin} disabled={starting}>{starting ? 'Preparando…' : 'Activar'}</button>
          </div>
        </>
      ) : (
        <form className="aBody tfSetup" style={{ padding: 0 }} action={confirm}>
          <input type="hidden" name="factorId" value={setup.factorId} />
          <ol className="tfSteps">
            <li>Instalá una app de verificación en tu celular: Google Authenticator, Microsoft Authenticator o 2FAS (son gratis).</li>
            <li>En la app, tocá &quot;Agregar&quot; y escaneá este código QR.</li>
          </ol>
          {/* El QR es una imagen SVG que arma Auth (data URL): no pasa por el optimizador de imágenes. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="tfQr" src={setup.qr} alt="Código QR para la app de verificación" width={180} height={180} />
          <p className="note">
            ¿No podés escanear? Escribí esta clave en la app: <code className="tfKey">{setup.secret}</code>
          </p>
          <div>
            <label htmlFor="tfCode">3. Escribí el código de 6 números que muestra la app</label>
            <input id="tfCode" className="otp" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={7} placeholder="123456" required />
          </div>
          <FormMessage state={enrolled} />
          <div className="acRow">
            <button className="btn" type="submit" disabled={confirming}>{confirming ? 'Activando…' : 'Activar'}</button>
            <button className="btn ghost" type="button" onClick={() => setSetup(null)}>Cancelar</button>
          </div>
        </form>
      )}
    </section>
  );
}
