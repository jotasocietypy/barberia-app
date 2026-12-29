'use server';

import type { TeamData } from '@/core/types';
import { isValidEmail } from '@/lib/format';
import { getPanelAccess, currentUser, requestOrigin } from '../auth/session';
import { serviceDb } from '../db';
import { fromDbError } from '../errors';
import { tenantBrand } from '../auth/helpers';
import { sendMail } from '../mail/send';
import { inviteMail } from '../mail/templates';

/*
 * Cuentas del panel (pestaña Equipo). Las reglas viven en la base:
 *  · listar y activar/desactivar van con la sesión de quien lo hace (la base controla el permiso);
 *  · crear la cuenta necesita la clave de servicio (Auth), así que primero se comprueba EN LA BASE,
 *    con la sesión de quien invita, que tenga el permiso `users.manage`.
 */

export interface TeamResult {
  error?: string;
  ok?: string;
}

/** Quien invita tiene que tener el permiso (preguntado a la base con SU sesión). Devuelve su barbería. */
async function requireManager() {
  const state = await getPanelAccess();
  const me = await currentUser();
  if (state.status !== 'ok' || !me) return null;
  const { data: allowed } = await me.db.rpc('has_permission', { p_tenant: state.access.tenantId, p_permission: 'users.manage' });
  return allowed ? { access: state.access, me } : null;
}

const message = (e: unknown, fallback: string) => {
  const err = fromDbError(e as Parameters<typeof fromDbError>[0]);
  return err.name === 'ApiError' ? err.message : fallback;
};

/** Correo de invitación con el enlace para elegir la contraseña. */
async function sendInvite(email: string, tokenHash: string, roleName: string): Promise<boolean> {
  const url = `${await requestOrigin()}/cuenta/activar?token_hash=${encodeURIComponent(tokenHash)}&type=invite`;
  const brand = await tenantBrand();
  return sendMail({ to: email, fromName: brand.name, ...inviteMail(brand, roleName, url) });
}

/** Cuentas, barberos y roles de la barbería. */
export async function loadTeam(): Promise<TeamData | { error: string }> {
  const state = await getPanelAccess();
  const me = await currentUser();
  if (state.status !== 'ok' || !me) return { error: 'Tu sesión venció. Volvé a ingresar.' };
  const tenant = state.access.tenantId;
  const [accounts, barbers, roles] = await Promise.all([
    me.db.rpc('team_accounts', { p_tenant: tenant }),
    me.db.from('barbers').select('id, name, active').eq('tenant_id', tenant).order('position'),
    me.db.from('roles').select('code, name, requires_barber').order('code', { ascending: false }),
  ]);
  if (accounts.error) return { error: message(accounts.error, 'No se pudieron cargar las cuentas.') };
  const linked = new Set((accounts.data ?? []).filter((a) => a.active && a.barber_id).map((a) => a.barber_id));
  return {
    accounts: (accounts.data ?? []).map((a) => ({
      membershipId: a.membership_id,
      email: a.email,
      roleCode: a.role_code,
      roleName: a.role_name,
      barberName: a.barber_name ?? null,
      active: a.active,
      pending: a.pending,
      hasMfa: a.has_mfa,
      isMe: a.is_me,
    })),
    barbers: (barbers.data ?? []).filter((b) => b.active).map((b) => ({ id: b.id, name: b.name, hasAccount: linked.has(b.id) })),
    roles: (roles.data ?? []).map((r) => ({ code: r.code, name: r.name, requiresBarber: r.requires_barber })),
  };
}

/** Invitar: crea la cuenta y le manda el correo para elegir su contraseña. */
export async function inviteMember(input: { email: string; role: string; barberId: string | null }): Promise<TeamResult> {
  const ctx = await requireManager();
  if (!ctx) return { error: 'Solo el dueño puede invitar.' };
  const email = String(input.email ?? '').trim().toLowerCase();
  const role = String(input.role ?? '');
  const barberId = input.barberId || null;
  if (!isValidEmail(email)) return { error: 'Revisá el correo.' };

  const admin = serviceDb();
  const tenant = ctx.access.tenantId;
  // 1) Validar ANTES de mandar el correo (si no, saldría una invitación que no sirve).
  const check = await admin.rpc('validate_new_member', { p_tenant: tenant, p_email: email, p_role: role, p_barber: barberId as string });
  if (check.error) return { error: message(check.error, 'No se pudo invitar.') };
  const { data: roleRow } = await admin.from('roles').select('name').eq('code', role).single();

  // 2) Crear la cuenta y el enlace (Auth no manda nada: el correo lo mandamos nosotros, con el diseño de la barbería).
  const { data, error } = await admin.auth.admin.generateLink({ type: 'invite', email });
  if (error || !data.user || !data.properties?.hashed_token) return { error: 'No se pudo crear la cuenta. Probá de nuevo.' };

  // 3) Vincularla a la barbería y mandar el correo. Si algo falla, se borra la cuenta (no queda nada a medias).
  const { error: insError } = await admin.from('memberships').insert({ user_id: data.user.id, tenant_id: tenant, role_code: role, barber_id: barberId });
  const sent = !insError && (await sendInvite(email, data.properties.hashed_token, roleRow?.name ?? ''));
  if (!sent) {
    await admin.auth.admin.deleteUser(data.user.id);
    return { error: insError ? 'No se pudo crear la cuenta. Probá de nuevo.' : 'No se pudo mandar el correo. Probá de nuevo en un momento.' };
  }
  return { ok: `Listo: le mandamos la invitación a ${email}.` };
}

/** Reenviar la invitación a una cuenta que todavía no eligió su contraseña. */
export async function resendInvite(membershipId: string): Promise<TeamResult> {
  const ctx = await requireManager();
  if (!ctx) return { error: 'Solo el dueño puede reenviar invitaciones.' };
  const { data, error } = await ctx.me.db.rpc('team_accounts', { p_tenant: ctx.access.tenantId });
  if (error) return { error: message(error, 'No se pudo reenviar.') };
  const account = (data ?? []).find((a) => a.membership_id === membershipId);
  if (!account) return { error: 'No encontramos esa cuenta.' };
  if (!account.active) return { error: 'La cuenta está desactivada. Reactivala primero.' };
  const admin = serviceDb();
  const { data: allowed } = await admin.rpc('mail_allowed', { p_key: `invite:${account.email}` });
  if (!allowed) return { error: 'Ya se mandó hace poco. Esperá un minuto.' };
  // Enlace nuevo (el anterior deja de servir).
  const { data: link, error: linkError } = await admin.auth.admin.generateLink({ type: 'invite', email: account.email });
  if (linkError || !link.properties?.hashed_token) return { error: 'No se pudo reenviar. Probá de nuevo.' };
  const sent = await sendInvite(account.email, link.properties.hashed_token, account.role_name);
  return sent ? { ok: `Le reenviamos la invitación a ${account.email}.` } : { error: 'No se pudo mandar el correo. Probá de nuevo en un momento.' };
}

/**
 * Quitar la verificación con app de una cuenta (perdió el celular). El permiso lo decide la base con la
 * sesión de quien lo pide (`mfa_reset_target`); recién después se borra el factor en Auth con la clave de
 * servicio. La persona vuelve a ingresar solo con la contraseña y, si quiere, la activa de nuevo.
 */
export async function resetMemberApp(membershipId: string): Promise<TeamResult> {
  const me = await currentUser();
  if (!me) return { error: 'Tu sesión venció. Volvé a ingresar.' };
  const { data: userId, error } = await me.db.rpc('mfa_reset_target', { p_membership: membershipId });
  if (error || !userId) return { error: message(error, 'No se pudo quitar la verificación.') };
  const admin = serviceDb();
  const { data: list, error: listError } = await admin.auth.admin.mfa.listFactors({ userId });
  if (listError) return { error: 'No se pudo quitar la verificación. Probá de nuevo.' };
  for (const f of list?.factors ?? []) {
    const { error: delError } = await admin.auth.admin.mfa.deleteFactor({ id: f.id, userId });
    if (delError) return { error: 'No se pudo quitar la verificación. Probá de nuevo.' };
  }
  return { ok: 'Listo: ya puede ingresar solo con su contraseña. Si quiere, la vuelve a activar en Mi cuenta.' };
}

/** Desactivar (no se borra: el historial queda) o reactivar una cuenta. */
export async function setMemberActive(membershipId: string, active: boolean): Promise<TeamResult> {
  const me = await currentUser();
  if (!me) return { error: 'Tu sesión venció. Volvé a ingresar.' };
  const { error } = await me.db.rpc('set_membership_active', { p_membership: membershipId, p_active: active });
  if (error) return { error: message(error, 'No se pudo cambiar la cuenta.') };
  return { ok: active ? 'La cuenta quedó activa.' : 'La cuenta quedó desactivada: ya no puede ingresar.' };
}
