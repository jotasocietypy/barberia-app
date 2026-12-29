'use client';

import Link from 'next/link';
import { useActionState, useState } from 'react';
import { signIn, signOut, type FormState } from '@/server/auth/actions';
import { useSite } from '@/modules/shared/AppProviders';
import { AuthShell } from './AuthShell';
import { FormMessage } from './FormMessage';
import { PasswordInput } from './PasswordInput';

interface LoginPageProps {
  /** Adónde ir después de ingresar (siempre una ruta del panel). */
  next: string;
  /** Falta la conexión con la base (.env.local). */
  notConfigured: boolean;
  /** Hay sesión, pero esa cuenta no tiene acceso a esta barbería. */
  noAccessEmail: string | null;
}

const INITIAL: FormState = { error: '' };

/**
 * Pantalla de ingreso al panel. Usa la tarjeta (.ticket) y los botones de la maqueta, así toma los
 * colores y las letras que el dueño elige en Configuración, igual que el resto de la app.
 * El formulario lo procesa el servidor (`signIn`): la contraseña y la sesión no pasan por el JavaScript de la página.
 */
export function LoginPage({ next, notConfigured, noAccessEmail }: LoginPageProps) {
  const { site } = useSite();
  const name = site?.business.name.trim() || 'la barbería';
  const [state, action, pending] = useActionState(signIn, INITIAL);
  // El correo queda escrito si la contraseña falla (React vacía los campos al terminar la acción).
  const [email, setEmail] = useState('');

  return (
    <AuthShell title="Panel" subtitle={`Ingresá con tu cuenta para ver la agenda y administrar ${name}.`}>
        {noAccessEmail !== null ? (
          <div className="ticket login">
            <div className="top">
              <h3>Sin acceso</h3>
              <div>Ingresaste como {noAccessEmail || 'una cuenta sin correo'}.</div>
            </div>
            <div className="aBody">
              <p>Esta cuenta no tiene acceso al panel de {name}. Si creés que es un error, hablá con el dueño de la barbería.</p>
            </div>
            <form className="act" action={signOut}>
              <button className="btn" type="submit">Salir y entrar con otra cuenta</button>
            </form>
          </div>
        ) : (
          <form className="ticket login" action={action}>
            <div className="top">
              <h3>Ingresar</h3>
              <div>Con el correo y la contraseña de tu cuenta.</div>
            </div>
            <div className="aBody">
              <input type="hidden" name="next" value={next} />
              <div>
                <label htmlFor="lgMail">Correo</label>
                <input
                  id="lgMail"
                  name="email"
                  type="email"
                  inputMode="email"
                  autoComplete="username"
                  placeholder="tu@correo.com"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
              <div>
                <label htmlFor="lgPass">Contraseña</label>
                <PasswordInput id="lgPass" name="password" autoComplete="current-password" />
              </div>
              {notConfigured ? (
                <p className="err">Falta la conexión con la base. Abrí la app con el botón Dev (completa .env.local solo).</p>
              ) : null}
              <FormMessage state={state} />
            </div>
            <div className="act">
              <button className="btn" type="submit" disabled={pending}>
                {pending ? 'Ingresando…' : 'Ingresar'}
              </button>
              <Link className="lgLink" href="/ingresar/recuperar">¿Olvidaste tu contraseña?</Link>
            </div>
          </form>
        )}
    </AuthShell>
  );
}
