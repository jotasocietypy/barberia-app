import 'server-only';
import { createClient } from '@supabase/supabase-js';
import { cookies } from 'next/headers';
import { STAFF_MARK } from '@/lib/staff-mark';
import { serviceDb } from '../db';
import type { Brand } from '../mail/templates';
import { isPlatformAdmin, type UserDb } from './access';
import { sessionCookieOptions } from './config';
import { requestHost, requestSlug } from './session';
import { accountTag } from './tag';

/*
 * Ayudas de las acciones de cuenta. Viven fuera de los archivos 'use server' a propósito: todo lo que
 * exporta un archivo 'use server' se puede llamar desde el navegador, y estas funciones no deben.
 */

export const MIN_PASSWORD = 10;

/** Marca del equipo (ver src/lib/staff-mark.ts) con la etiqueta de la cuenta que acaba de ingresar. */
export async function setStaffMark(userId: string) {
  (await cookies()).set(STAFF_MARK, accountTag(userId), {
    ...sessionCookieOptions(await requestHost()),
    httpOnly: false,
    maxAge: 400 * 24 * 60 * 60,
  });
}

/** Cliente que no guarda nada (ni cookies ni localStorage). */
export function plainClient(env: { url: string; anonKey: string }) {
  return createClient(env.url, env.anonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, flowType: 'implicit' },
  });
}

/**
 * Una sola sesión por navegador: si ya había alguien con sesión (otra cuenta, u otra sesión de la misma),
 * esa sesión se cierra DE VERDAD en Auth antes de guardar la nueva (no solo se pisa la cookie).
 * Las pestañas que tenían el panel abierto con la otra cuenta lo notan por la marca del equipo.
 */
export async function dropPreviousSession(session: UserDb) {
  const { data } = await session.auth.getUser();
  if (data.user) await session.auth.signOut({ scope: 'local' });
}

/** Id de la sesión de Auth que viene dentro del token (el token lo acaba de dar Auth o ya lo validó getUser). */
export function sessionIdOf(accessToken: string): string | null {
  try {
    const payload = JSON.parse(Buffer.from(accessToken.split('.')[1], 'base64url').toString('utf8'));
    return typeof payload.session_id === 'string' ? payload.session_id : null;
  } catch {
    return null;
  }
}

/** Nombre y color de la barbería del pedido, para los correos. */
export async function tenantBrand(slug?: string): Promise<Brand> {
  const { data } = await serviceDb()
    .from('tenants')
    .select('name, tenant_settings(business_name, primary_color)')
    .eq('slug', slug ?? (await requestSlug()))
    .maybeSingle();
  const settings = Array.isArray(data?.tenant_settings) ? data?.tenant_settings[0] : data?.tenant_settings;
  return { name: settings?.business_name || data?.name || 'Panel', color: settings?.primary_color || '#ff5a1f' };
}

/** Id de la app de verificación (factor TOTP ya activado) de la cuenta con sesión, o null si no tiene. */
export async function appFactorId(db: UserDb): Promise<string | null> {
  const { data } = await db.auth.mfa.listFactors();
  return data?.totp?.[0]?.id ?? null; // `totp` trae solo los factores ya verificados
}

/** Mensaje para un código de la app que Auth rechazó. */
export function appCodeError(error: { status?: number; code?: string }): string {
  if (error.status === 429 || error.code === 'over_request_rate_limit') return 'Demasiados intentos. Esperá unos minutos.';
  return 'El código no es correcto. Escribí el que muestra la app ahora (cambia cada 30 segundos) y fijate que la hora del celular esté en automático.';
}

/**
 * Admin de plataforma (con el código ya puesto, si tiene la verificación activada): deja registrado el ingreso en modo soporte a esta barbería.
 * Devuelve un mensaje si no se pudo (sin registro no se entra).
 */
export async function enterSupportIfAdmin(db: UserDb, userId: string): Promise<string | null> {
  if (!(await isPlatformAdmin(db, userId))) return null;
  const { data: member } = await db.from('memberships').select('id').eq('user_id', userId).maybeSingle();
  if (member) return null;
  const { error } = await db.rpc('support_enter', { p_slug: await requestSlug() });
  return error ? 'No se pudo registrar el ingreso en modo soporte. Probá de nuevo.' : null;
}

/** Problema de la contraseña elegida, o '' si está bien. */
export function passwordProblem(password: string, again: string): string {
  if (password.length < MIN_PASSWORD) return `La contraseña tiene que tener al menos ${MIN_PASSWORD} caracteres.`;
  if (password.length > 72) return 'La contraseña puede tener hasta 72 caracteres.';
  if (password !== again) return 'Las dos contraseñas no coinciden.';
  return '';
}

/** Error de Auth al cambiar la contraseña, en castellano. */
export function passwordErrorMessage(error: { code?: string; status?: number }): string {
  if (error.code === 'same_password') return 'Es la misma contraseña que ya tenías. Elegí otra.';
  if (error.code === 'weak_password') return 'Esa contraseña es muy fácil de adivinar. Elegí otra.';
  return 'No se pudo cambiar la contraseña. Probá de nuevo.';
}
