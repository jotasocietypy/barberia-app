'use server';

import { redirect } from 'next/navigation';
import { isValidEmail } from '@/lib/format';
import { serviceDb } from '../db';
import { sendMail } from '../mail/send';
import { emailChangeCodeMail, emailChangedMail } from '../mail/templates';
import type { FormState } from './actions';
import { authEnv } from './config';
import { appCodeError, appFactorId, passwordErrorMessage, passwordProblem, plainClient, sessionIdOf, tenantBrand } from './helpers';
import { currentUser, getPanelAccess, requestSlug } from './session';

/*
 * "Mi cuenta": contraseña, correo y verificación en dos pasos. Todo con la sesión de la persona (cookie
 * HttpOnly): cada uno solo puede tocar su propia cuenta.
 */

/** Cambiar la contraseña desde el panel. */
export async function changePassword(_prev: FormState, form: FormData): Promise<FormState> {
  const password = String(form.get('password') ?? '');
  const problem = passwordProblem(password, String(form.get('again') ?? ''));
  if (problem) return { error: problem };
  const me = await currentUser();
  if (!me) redirect('/ingresar');
  const { error } = await me.db.auth.updateUser({ password });
  if (error) return { error: passwordErrorMessage(error) };
  return { error: '', ok: 'Listo: tu contraseña cambió.' };
}

export interface AppEnrollStart {
  error?: string;
  factorId?: string;
  /** Código QR (imagen SVG como data URL) para escanear con la app. */
  qr?: string;
  /** El mismo secreto en texto, por si no se puede escanear. */
  secret?: string;
}

/**
 * Verificación en dos pasos con app (opcional para todos), paso 1: crea el QR para escanear.
 * Todavía no queda activada: falta el primer código (paso 2).
 */
export async function startAppEnroll(): Promise<AppEnrollStart> {
  const me = await currentUser();
  if (!me) return { error: 'Tu sesión venció. Volvé a ingresar.' };
  if (await appFactorId(me.db)) return { error: 'Ya tenés la verificación en dos pasos activada.' };

  // Si quedó un intento a medias (QR sin confirmar), se descarta: si no, Auth no deja empezar otro.
  const { data: list } = await me.db.auth.mfa.listFactors();
  for (const f of list?.all ?? []) {
    if (f.status !== 'verified') await me.db.auth.mfa.unenroll({ factorId: f.id });
  }
  const brand = await tenantBrand();
  const { data, error } = await me.db.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'App de códigos', issuer: `${brand.name} · Panel` });
  if (error || !data) return { error: 'No se pudo empezar. Probá de nuevo.' };
  return { factorId: data.id, qr: data.totp.qr_code, secret: data.totp.secret };
}

/** Paso 2: con el primer código de la app queda activada (y esta sesión ya cuenta como verificada). */
export async function confirmAppEnroll(_prev: FormState, form: FormData): Promise<FormState> {
  const factorId = String(form.get('factorId') ?? '');
  const code = String(form.get('code') ?? '').replace(/\s/g, '');
  if (!factorId) return { error: 'Volvé a empezar.' };
  if (!/^\d{6}$/.test(code)) return { error: 'Escribí los 6 números que muestra la app.' };
  const me = await currentUser();
  if (!me) redirect('/ingresar');
  const { error } = await me.db.auth.mfa.challengeAndVerify({ factorId, code });
  if (error) return { error: appCodeError(error) };
  return { error: '', ok: 'Listo: desde ahora, al ingresar te vamos a pedir el código de la app.' };
}

/** Desactivarla. Pide un código vigente de la app: con tener la sesión abierta no alcanza. */
export async function disableApp(_prev: FormState, form: FormData): Promise<FormState> {
  const code = String(form.get('code') ?? '').replace(/\s/g, '');
  if (!/^\d{6}$/.test(code)) return { error: 'Escribí los 6 números que muestra la app.' };
  const me = await currentUser();
  if (!me) redirect('/ingresar');
  const factorId = await appFactorId(me.db);
  if (!factorId) return { error: 'No tenés la verificación activada.' };
  const { error } = await me.db.auth.mfa.challengeAndVerify({ factorId, code });
  if (error) return { error: appCodeError(error) };
  const { error: unError } = await me.db.auth.mfa.unenroll({ factorId });
  if (unError) return { error: 'No se pudo desactivar. Probá de nuevo.' };
  return { error: '', ok: 'La verificación en dos pasos quedó desactivada.' };
}

/**
 * Cambiar el correo, paso 1: pide la contraseña actual (con la sesión abierta no alcanza) y manda un código
 * al correo NUEVO, para comprobar que es de la persona.
 */
export async function requestEmailChange(_prev: FormState, form: FormData): Promise<FormState> {
  const newEmail = String(form.get('newEmail') ?? '').trim().toLowerCase();
  const password = String(form.get('password') ?? '');
  if (!isValidEmail(newEmail)) return { error: 'Revisá el correo nuevo.' };
  const me = await currentUser();
  const env = authEnv();
  if (!me || !env) redirect('/ingresar');
  if (newEmail === me.user.email) return { error: 'Es el mismo correo que ya usás.' };

  // La contraseña se comprueba con un cliente aparte; la sesión de prueba se descarta enseguida.
  const probe = plainClient(env);
  const { error: pwError } = await probe.auth.signInWithPassword({ email: me.user.email ?? '', password });
  if (pwError) return { error: pwError.status === 429 ? 'Demasiados intentos. Esperá unos minutos.' : 'La contraseña no es correcta.' };
  await probe.auth.signOut({ scope: 'local' });

  const { data: session } = await me.db.auth.getSession();
  const sessionId = session.session ? sessionIdOf(session.session.access_token) : null;
  if (!sessionId) return { error: 'Tu sesión venció. Volvé a ingresar.' };
  const { data: code, error } = await serviceDb().rpc('issue_account_code', {
    p_user: me.user.id, p_session: sessionId, p_purpose: 'email_change', p_new_email: newEmail,
  });
  if (error || !code) return { error: error?.details || 'No se pudo mandar el código. Probá de nuevo.' };
  const brand = await tenantBrand();
  const sent = await sendMail({ to: newEmail, fromName: brand.name, ...emailChangeCodeMail(brand, code) });
  if (!sent) return { error: 'No se pudo mandar el correo. Probá de nuevo en un momento.' };
  return { error: '', ok: `Te mandamos un código a ${newEmail}. Escribilo abajo para confirmar.` };
}

/** Cambiar el correo, paso 2: con el código del correo nuevo, se cambia y se avisa al correo viejo. */
export async function confirmEmailChange(_prev: FormState, form: FormData): Promise<FormState> {
  const code = String(form.get('code') ?? '').replace(/\s/g, '');
  if (!/^\d{6}$/.test(code)) return { error: 'Escribí los 6 números del código.' };
  const me = await currentUser();
  if (!me) redirect('/ingresar');
  const { data, error } = await me.db.rpc('verify_account_code', { p_purpose: 'email_change', p_code: code });
  const row = data?.[0];
  if (error) return { error: 'No se pudo comprobar el código. Probá de nuevo.' };
  if (row?.status === 'wrong') return { error: 'El código no es correcto.' };
  if (row?.status !== 'ok' || !row.new_email) return { error: 'El código venció. Pedí uno nuevo.' };

  const oldEmail = me.user.email ?? '';
  const { error: upError } = await serviceDb().auth.admin.updateUserById(me.user.id, { email: row.new_email, email_confirm: true });
  if (upError) return { error: 'No se pudo cambiar el correo (¿ya lo usa otra cuenta?).' };
  await me.db.auth.refreshSession(); // para que la sesión ya tenga el correo nuevo
  if (oldEmail) {
    const brand = await tenantBrand();
    await sendMail({ to: oldEmail, fromName: brand.name, ...emailChangedMail(brand, row.new_email) });
  }
  return { error: '', ok: `Listo: desde ahora ingresás con ${row.new_email}.` };
}

/** Modo soporte: activar la edición por 30 minutos (o terminarla con 0). */
export async function setSupportEdit(minutes: 0 | 30): Promise<FormState> {
  const state = await getPanelAccess();
  if (state.status !== 'ok' || !state.access.isSupport) return { error: 'Solo en modo soporte.' };
  const me = await currentUser();
  if (!me) redirect('/ingresar');
  const { error } = await me.db.rpc('support_set_edit', { p_slug: await requestSlug(), p_minutes: minutes });
  if (error) return { error: 'No se pudo cambiar el modo de edición.' };
  return { error: '' };
}
