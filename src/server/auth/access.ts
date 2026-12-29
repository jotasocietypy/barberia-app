import 'server-only';
import { createClient, type AuthError, type SupabaseClient } from '@supabase/supabase-js';
import type { PanelAccess, Permission } from '@/core/types';
import type { Database } from '@/data/supabase/database.types';

/** Cliente de la base con la sesión de una cuenta (lo que ve esa cuenta según RLS). */
export type UserDb = SupabaseClient<Database>;

/**
 * Cliente que actúa con el token de acceso recién emitido, sin guardar nada (ni cookies ni localStorage).
 * Se usa al ingresar para comprobar el acceso ANTES de escribir la cookie de sesión.
 */
export function dbWithToken(url: string, anonKey: string, accessToken: string): UserDb {
  return createClient<Database>(url, anonKey, {
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

/** Rol y permisos de la cuenta en la barbería `slug`. null = esa cuenta no tiene acceso a ese panel. */
export async function loadPanelAccess(db: UserDb, slug: string, email: string, hasMfa = false, tag = ''): Promise<PanelAccess | null> {
  const { data, error } = await db.rpc('my_panel_access', { p_slug: slug });
  if (error) throw new Error(`No se pudo leer el acceso al panel: ${error.message}`);
  const row = data?.[0];
  if (!row) return null;
  return {
    email,
    tenantId: row.tenant_id,
    tenantName: row.tenant_name,
    tenantUsable: row.tenant_usable,
    roleCode: row.role_code,
    roleName: row.role_name,
    barberId: row.barber_id ?? null,
    barberName: row.barber_name ?? null,
    permissions: (row.permissions ?? []) as Permission[],
    hasMfa,
    accountTag: tag,
    isSupport: row.is_support,
    supportEditUntil: row.support_edit_until ?? null,
  };
}

/** ¿Es admin de plataforma (activo)? La cuenta puede leer su propia fila aunque todavía no haya puesto el código. */
export async function isPlatformAdmin(db: UserDb, userId: string): Promise<boolean> {
  const { data, error } = await db.from('platform_admins').select('active').eq('user_id', userId).maybeSingle();
  if (error) throw new Error(`No se pudo leer la cuenta: ${error.message}`);
  return !!data?.active;
}

/** Mensaje para la pantalla de ingreso. Nunca dice si el correo existe (para no regalar esa información). */
export function signInErrorMessage(error: Pick<AuthError, 'status' | 'code'> | null): string {
  if (error?.status === 429 || error?.code === 'over_request_rate_limit') {
    return 'Demasiados intentos. Esperá unos minutos y probá de nuevo.';
  }
  if (error?.code === 'user_banned') return 'Esta cuenta está bloqueada. Hablá con el dueño de la barbería.';
  if (error?.code === 'invalid_credentials' || error?.code === 'email_not_confirmed' || error?.status === 400) {
    return 'Correo o contraseña incorrectos.';
  }
  return 'No pudimos conectar con el servidor. Probá de nuevo en un momento.';
}
