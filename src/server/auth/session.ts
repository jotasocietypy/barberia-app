import 'server-only';
import { cache } from 'react';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { createServerClient } from '@supabase/ssr';
import type { PanelAccess } from '@/core/types';
import type { Database } from '@/data/supabase/database.types';
import { resolveTenantSlug } from '@/lib/tenant';
import { loadPanelAccess, type UserDb } from './access';
import { authEnv, isLocalHost, sessionCookieOptions } from './config';
import { accountTag } from './tag';

/** Host del pedido (decide la barbería y si la cookie va con Secure). */
export async function requestHost(): Promise<string | null> {
  return (await headers()).get('host');
}

/** Dirección de esta barbería (para los enlaces de los correos): http en la PC propia, https en el resto. */
export async function requestOrigin(): Promise<string> {
  const host = (await requestHost()) ?? 'localhost:3000';
  return `${isLocalHost(host) ? 'http' : 'https'}://${host}`;
}

/** Barbería del pedido (subdominio). */
export async function requestSlug(): Promise<string> {
  return resolveTenantSlug(await requestHost());
}

/**
 * Cliente de Supabase con la sesión de la persona, leída de la cookie HttpOnly.
 * Al renovar o cerrar la sesión escribe la cookie (en acciones del servidor); en una página del servidor
 * no se puede escribir, pero no hace falta: el proxy ya la renovó antes de llegar acá.
 */
export async function createSessionClient(): Promise<UserDb> {
  const env = authEnv();
  if (!env) throw new Error('Faltan SUPABASE_URL y SUPABASE_ANON_KEY: abrí la app con el botón Dev o mirá .env.example.');
  const store = await cookies();
  const opts = sessionCookieOptions(await requestHost());
  return createServerClient<Database>(env.url, env.anonKey, {
    cookieOptions: opts,
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          // `opts` va último: HttpOnly y Secure no se pueden pisar.
          for (const { name, value, options } of list) store.set(name, value, { ...options, ...opts });
        } catch {
          /* Página del servidor: no puede escribir cookies (ver arriba). */
        }
      },
    },
  });
}

export type PanelAccessState =
  | { status: 'not_configured' }
  | { status: 'anon' }
  /** Tiene la verificación en dos pasos (la app) activada y esta sesión todavía no puso el código. */
  | { status: 'needs_code'; email: string }
  | { status: 'no_access'; email: string }
  | { status: 'ok'; access: PanelAccess };

/**
 * ¿Quién es y qué puede hacer en el panel de esta barbería? Se calcula una vez por pedido.
 * `getUser()` le pregunta a Auth (no confía a ciegas en la cookie): una sesión cerrada o revocada no pasa.
 */
export const getPanelAccess = cache(async (): Promise<PanelAccessState> => {
  if (!authEnv()) return { status: 'not_configured' };
  const db = await createSessionClient();
  const { data } = await db.auth.getUser();
  const user = data.user;
  if (!user) return { status: 'anon' };
  const email = user.email ?? '';

  // Verificación en dos pasos: sin el código, no pasa (la base tampoco le daría permisos ni datos).
  const { data: steps } = await db.rpc('my_second_step');
  const step = steps?.[0];
  if (step?.required && !step.verified) return { status: 'needs_code', email };

  const access = await loadPanelAccess(db, await requestSlug(), email, !!step?.required, accountTag(user.id));
  return access ? { status: 'ok', access } : { status: 'no_access', email };
});

/** Para las pantallas de cuenta (código, contraseña nueva, verificación): la persona con sesión, o null. */
export async function currentUser() {
  if (!authEnv()) return null;
  const db = await createSessionClient();
  const { data } = await db.auth.getUser();
  return data.user ? { db, user: data.user } : null;
}

/** Para las páginas del panel: devuelve el acceso o manda a la pantalla de ingreso. */
export async function requirePanelAccess(): Promise<PanelAccess> {
  const state = await getPanelAccess();
  if (state.status === 'ok') return state.access;
  if (state.status === 'needs_code') redirect('/ingresar/codigo');
  redirect(state.status === 'anon' ? '/ingresar?next=%2Fpanel' : '/ingresar');
}
