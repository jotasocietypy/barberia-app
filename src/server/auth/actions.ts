'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { isValidEmail } from '@/lib/format';
import { STAFF_MARK } from '@/lib/staff-mark';
import { serviceDb } from '../db';
import { sendMail } from '../mail/send';
import { recoveryMail } from '../mail/templates';
import { dbWithToken, isPlatformAdmin, loadPanelAccess, signInErrorMessage } from './access';
import { authEnv, safeNext } from './config';
import {
  appCodeError,
  appFactorId,
  dropPreviousSession,
  enterSupportIfAdmin,
  passwordErrorMessage,
  passwordProblem,
  plainClient,
  setStaffMark,
  tenantBrand,
} from './helpers';
import { createSessionClient, currentUser, requestOrigin, requestSlug } from './session';

/** Estado de los formularios de cuenta: un error para mostrar, o un aviso de que salió bien. */
export interface FormState {
  error: string;
  ok?: string;
}

/**
 * Ingresar al panel con correo y contraseña. Corre en el servidor (acción del servidor de Next, que ya
 * controla que el pedido venga de esta misma página).
 *
 * 1. Se valida la contraseña con Auth SIN escribir todavía la cookie.
 * 2. Se controla que la cuenta tenga acceso a ESTA barbería (la del subdominio) o sea admin de plataforma.
 * 3. Recién entonces se guarda la sesión en la cookie HttpOnly. El navegador nunca ve el token. Si en este
 *    navegador había otra sesión, se cierra (una sola sesión por navegador).
 * 4. Si la cuenta tiene la verificación en dos pasos (la app; opcional para todos, admins incluidos), se
 *    pasa a la pantalla del código. Si no, un admin queda registrado en modo soporte en el momento.
 */
export async function signIn(_prev: FormState, form: FormData): Promise<FormState> {
  const email = String(form.get('email') ?? '').trim().toLowerCase();
  const password = String(form.get('password') ?? '');
  const next = safeNext(form.get('next'));

  if (!isValidEmail(email) || !password || password.length > 200) {
    return { error: 'Escribí tu correo y tu contraseña.' };
  }
  const env = authEnv();
  if (!env) return { error: 'Falta configurar la conexión con la base. Abrí la app con el botón Dev.' };

  // 1) Contraseña, con un cliente que no guarda nada.
  const probe = plainClient(env);
  const { data, error } = await probe.auth.signInWithPassword({ email, password });
  if (error || !data.session) return { error: signInErrorMessage(error) };

  // 2) ¿Tiene acceso al panel de esta barbería? (o es admin de plataforma, que entra en modo soporte)
  const asUser = dbWithToken(env.url, env.anonKey, data.session.access_token);
  const member = await loadPanelAccess(asUser, await requestSlug(), email);
  const admin = !member && (await isPlatformAdmin(asUser, data.user.id));
  if (!member && !admin) {
    await probe.auth.signOut({ scope: 'local' }); // se descarta solo la sesión recién creada
    return { error: 'Esta cuenta no tiene acceso al panel de esta barbería.' };
  }

  // 3) Sesión en la cookie HttpOnly (cerrando la que hubiera en este navegador).
  const session = await createSessionClient();
  await dropPreviousSession(session);
  const { error: setError } = await session.auth.setSession({
    access_token: data.session.access_token,
    refresh_token: data.session.refresh_token,
  });
  if (setError) return { error: signInErrorMessage(setError) };
  await setStaffMark(data.user.id);

  // 4) Verificación en dos pasos: el código de la app.
  const { data: step } = await asUser.rpc('my_second_step');
  if (step?.[0]?.required) redirect(`/ingresar/codigo?next=${encodeURIComponent(next)}`);
  // Sin verificación activada: un admin entra ya en modo soporte (queda registrado el ingreso).
  const failed = await enterSupportIfAdmin(asUser, data.user.id);
  if (failed) return { error: failed };
  redirect(next);
}

/**
 * Paso del código de 6 cifras de la app (verificación en dos pasos). Auth lo comprueba y la sesión pasa a
 * aal2: la cookie se reescribe con el token nuevo (sigue siendo HttpOnly, el navegador no lo ve).
 */
export async function verifyCode(_prev: FormState, form: FormData): Promise<FormState> {
  const code = String(form.get('code') ?? '').replace(/\s/g, '');
  const next = safeNext(form.get('next'));
  if (!/^\d{6}$/.test(code)) return { error: 'Escribí los 6 números que muestra la app.' };

  const me = await currentUser();
  if (!me) redirect('/ingresar');
  const factorId = await appFactorId(me.db);
  if (factorId) {
    const { error } = await me.db.auth.mfa.challengeAndVerify({ factorId, code });
    if (error) return { error: appCodeError(error) };
  }

  const failed = await enterSupportIfAdmin(me.db, me.user.id);
  if (failed) return { error: failed };
  redirect(next);
}

/** Salir: cierra la sesión de este dispositivo y borra la cookie (y la marca del equipo). */
export async function signOut(): Promise<void> {
  if (authEnv()) {
    const session = await createSessionClient();
    await session.auth.signOut({ scope: 'local' });
  }
  (await cookies()).delete(STAFF_MARK);
  redirect('/ingresar');
}

/**
 * "¿Olvidaste tu contraseña?": manda el correo para elegir una nueva. La respuesta es siempre la misma,
 * exista o no la cuenta (para no revelar qué correos tienen cuenta).
 */
export async function requestPasswordReset(_prev: FormState, form: FormData): Promise<FormState> {
  const email = String(form.get('email') ?? '').trim().toLowerCase();
  if (!isValidEmail(email)) return { error: 'Revisá el correo.' };
  const env = authEnv();
  if (!env) return { error: 'Falta configurar la conexión con la base. Abrí la app con el botón Dev.' };
  const done: FormState = {
    error: '',
    ok: 'Si ese correo tiene una cuenta, te mandamos un enlace para elegir una contraseña nueva. Revisá tu bandeja (y el correo no deseado).',
  };
  const admin = serviceDb();
  // Límite por correo (1 por minuto, 5 por hora). Pasado el límite se responde lo mismo, sin mandar nada.
  const { data: allowed } = await admin.rpc('mail_allowed', { p_key: `recovery:${email}` });
  if (!allowed) return done;
  // El enlace lo arma Auth (sin mandar correo); el correo lo mandamos nosotros, con el diseño de la barbería.
  const { data, error } = await admin.auth.admin.generateLink({ type: 'recovery', email });
  if (error || !data.properties?.hashed_token) return done; // correo sin cuenta: misma respuesta
  const url = `${await requestOrigin()}/cuenta/activar?token_hash=${encodeURIComponent(data.properties.hashed_token)}&type=recovery`;
  const brand = await tenantBrand();
  await sendMail({ to: email, fromName: brand.name, ...recoveryMail(brand, url) });
  return done;
}

/**
 * Enlace del correo (invitación o recuperar contraseña). Se confirma con un botón y no al abrir el enlace,
 * para que los antivirus de correo que abren los enlaces no gasten el enlace de un solo uso.
 */
export async function activateFromEmail(_prev: FormState, form: FormData): Promise<FormState> {
  const tokenHash = String(form.get('token_hash') ?? '');
  const type = String(form.get('type') ?? '');
  if (!/^[A-Za-z0-9_-]{10,200}$/.test(tokenHash) || (type !== 'invite' && type !== 'recovery')) {
    return { error: 'El enlace no es válido. Pedí uno nuevo.' };
  }
  if (!authEnv()) return { error: 'Falta configurar la conexión con la base. Abrí la app con el botón Dev.' };
  const session = await createSessionClient();
  await dropPreviousSession(session);
  const { data, error } = await session.auth.verifyOtp({ type, token_hash: tokenHash });
  if (error || !data.user) {
    return { error: 'El enlace ya se usó o venció. Pedile al dueño que te reenvíe la invitación, o usá "¿Olvidaste tu contraseña?".' };
  }
  await setStaffMark(data.user.id);
  redirect('/cuenta/clave');
}

/** Elegir la contraseña (después de la invitación o de recuperar). La persona ya tiene sesión por el enlace. */
export async function setNewPassword(_prev: FormState, form: FormData): Promise<FormState> {
  const password = String(form.get('password') ?? '');
  const again = String(form.get('again') ?? '');
  const problem = passwordProblem(password, again);
  if (problem) return { error: problem };
  const me = await currentUser();
  if (!me) return { error: 'Tu sesión venció. Abrí de nuevo el enlace del correo.' };
  const { error } = await me.db.auth.updateUser({ password });
  if (error) return { error: passwordErrorMessage(error) };
  redirect('/panel');
}
