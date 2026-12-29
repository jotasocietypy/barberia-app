-- ════════════════════════════════════════════════════════════════════════════════════════════
-- Paso 4 · Acceso al panel: verificación en dos pasos, modo soporte, cuentas del equipo.
--
--  1. Verificación en dos pasos CON UNA APP (Google Authenticator, Microsoft Authenticator, 2FAS…): se
--     activa escaneando un QR en "Mi cuenta" y al ingresar se escribe el código de 6 cifras de la app. Es la
--     de Supabase Auth (TOTP): gratis, sin correos ni SMS. OPCIONAL para todos: dueños, barberos y admins
--     de plataforma (decisión del usuario: que no sea un impedimento; se recomienda a dueños y admins).
--     Si está activada, la base la hace cumplir: mientras la SESIÓN no pasó el código (el token no dice
--     aal2), la cuenta no tiene permisos ni datos, aunque alguien le hable a la base directo.
--     Aparte, un código por CORREO confirma el cambio del correo de ingreso (se guarda con hash, vence a
--     los 10 minutos y acepta 5 intentos).
--  2. Modo soporte: un admin de plataforma (con el código, si lo activó) LEE cualquier barbería (eso ya
--     estaba en `can_read_tenant`) y puede activar la edición a propósito, por un rato. Cada ingreso queda
--     registrado (quién, cuándo, a qué barbería). No se registran los cambios: no es una auditoría.
--  3. `my_panel_access(slug)`: qué rol y qué permisos ve la pantalla. Solo para mostrar u ocultar.
--  4. Cuentas del equipo: listar, validar altas, activar/desactivar y desactivar un barbero repartiendo
--     sus turnos. Las reglas viven acá.
-- ════════════════════════════════════════════════════════════════════════════════════════════

-- ───────────── 1. Verificación en dos pasos (app) y códigos por correo ─────────────

-- Códigos enviados por correo. Uno vale para UNA sesión (la que lo pidió) y para un fin: hoy solo
-- 'email_change' (confirmar el correo nuevo, que viaja en new_email).
create table public.account_codes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  session_id uuid not null,
  purpose text not null check (purpose in ('email_change')),
  new_email text,
  code_hash text not null,
  attempts smallint not null default 0,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index account_codes_user_idx on public.account_codes (user_id, created_at desc);

-- Sin políticas: nadie la lee ni la escribe directo; solo las funciones de abajo.
alter table public.account_codes enable row level security;

create function public.current_session_id() returns uuid
language sql stable set search_path = '' as $$
  select nullif((select auth.jwt() ->> 'session_id'), '')::uuid
$$;

-- ¿Esta cuenta tiene que pasar el código? Sí, si activó la app (tiene un factor TOTP ya verificado en
-- Auth). Es igual para todos, admins incluidos.
create function public.needs_second_step(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from auth.mfa_factors f
    where f.user_id = p_user and f.status = 'verified'
  )
$$;

-- ¿La sesión actual ya pasó el código? Lo dice Auth en el token (aal2), firmado: no se puede inventar.
-- Vale para esa sesión: al salir se termina, y otro ingreso tiene que poner el código de nuevo.
create function public.session_verified() returns boolean
language sql stable set search_path = '' as $$
  select coalesce((select auth.jwt() ->> 'aal'), '') = 'aal2'
$$;

-- true si la sesión ya pasó el código, o si la cuenta no lo necesita.
create function public.mfa_ok() returns boolean
language sql stable security definer set search_path = '' as $$
  select not public.needs_second_step((select auth.uid())) or public.session_verified()
$$;

-- Admin de plataforma: cuenta como admin si la sesión pasó el código o si no tiene la verificación activada
-- (opcional también para los admins). Antes exigía siempre el segundo paso.
create or replace function public.is_platform_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select public.mfa_ok() and exists (
    select 1 from public.platform_admins pa
    where pa.user_id = (select auth.uid()) and pa.active
  )
$$;

-- Estado del segundo paso de la sesión actual (para la pantalla).
create function public.my_second_step()
returns table (required boolean, verified boolean)
language sql stable security definer set search_path = '' as $$
  select public.needs_second_step((select auth.uid())), public.session_verified()
$$;

-- Crear un código y devolverlo EN CLARO para mandarlo por correo. Solo el servidor (clave de servicio):
-- si la sesión del usuario pudiera pedirlo, se saltearía el correo.
-- Límites: 1 por minuto y 6 por hora por cuenta. Anula los códigos anteriores de esa sesión y fin.
create function public.issue_account_code(p_user uuid, p_session uuid, p_purpose text, p_new_email text default null)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_code text;
  v_id uuid := gen_random_uuid();
begin
  if p_user is null or p_session is null or p_purpose is distinct from 'email_change' then
    raise exception 'invalid' using detail = 'Pedido de código no válido.';
  end if;
  if p_purpose = 'email_change' then
    if p_new_email is null or p_new_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]{2,}$' then
      raise exception 'invalid' using detail = 'Revisá el correo nuevo.';
    end if;
    if exists (select 1 from auth.users u where lower(u.email) = lower(p_new_email)) then
      raise exception 'invalid' using detail = 'Ese correo ya tiene una cuenta.';
    end if;
  end if;
  if exists (
    select 1 from public.account_codes c
    where c.user_id = p_user and c.created_at > now() - interval '1 minute'
  ) then
    raise exception 'limit_reached' using detail = 'Ya te mandamos un código hace menos de un minuto. Revisá tu correo (y el correo no deseado).';
  end if;
  if (select count(*) from public.account_codes c where c.user_id = p_user and c.created_at > now() - interval '1 hour') >= 6 then
    raise exception 'limit_reached' using detail = 'Pediste muchos códigos seguidos. Probá de nuevo en una hora.';
  end if;

  -- Limpieza de paso: lo viejo no sirve para nada.
  delete from public.account_codes where created_at < now() - interval '1 day';
  update public.account_codes set used_at = now()
   where user_id = p_user and session_id = p_session and purpose = p_purpose and used_at is null;

  -- 6 cifras al azar con el generador seguro (no random()).
  v_code := lpad(((('x' || encode(extensions.gen_random_bytes(4), 'hex'))::bit(32)::bigint) % 1000000)::text, 6, '0');
  insert into public.account_codes (id, user_id, session_id, purpose, new_email, code_hash, expires_at)
  values (v_id, p_user, p_session, p_purpose, lower(p_new_email),
          encode(extensions.digest(v_id::text || v_code, 'sha256'), 'hex'), now() + interval '10 minutes');
  return v_code;
end $$;

-- Comprobar un código con la sesión del usuario. No lanza error si está mal (así el intento fallido
-- queda contado): devuelve 'ok', 'wrong' o 'expired'.
create function public.verify_account_code(p_purpose text, p_code text)
returns table (status text, new_email text)
language plpgsql security definer set search_path = '' as $$
declare c public.account_codes;
begin
  select * into c from public.account_codes ac
   where ac.user_id = (select auth.uid()) and ac.session_id = public.current_session_id()
     and ac.purpose = p_purpose and ac.used_at is null
   order by ac.created_at desc limit 1
   for update;
  if c.id is null or c.expires_at <= now() or c.attempts >= 5 then
    return query select 'expired'::text, null::text; return;
  end if;
  if coalesce(p_code, '') !~ '^[0-9]{6}$'
     or encode(extensions.digest(c.id::text || p_code, 'sha256'), 'hex') <> c.code_hash then
    update public.account_codes set attempts = attempts + 1 where id = c.id;
    return query select case when c.attempts + 1 >= 5 then 'expired' else 'wrong' end, null::text; return;
  end if;
  update public.account_codes set used_at = now() where id = c.id;
  return query select 'ok'::text, c.new_email;
end $$;

-- Límite de correos que cualquiera puede pedir (hoy: "¿Olvidaste tu contraseña?"), para que nadie llene
-- el buzón de otra persona: 1 por minuto y 5 por hora por clave (p. ej. 'recovery:<correo>').
-- Si se puede mandar, lo anota y devuelve true. Solo el servidor.
create table public.mail_sends (
  key text not null,
  sent_at timestamptz not null default now()
);
create index mail_sends_key_idx on public.mail_sends (key, sent_at desc);
alter table public.mail_sends enable row level security;

create function public.mail_allowed(p_key text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.mail_sends where sent_at < now() - interval '1 day';
  if exists (select 1 from public.mail_sends m where m.key = p_key and m.sent_at > now() - interval '1 minute')
     or (select count(*) from public.mail_sends m where m.key = p_key and m.sent_at > now() - interval '1 hour') >= 5 then
    return false;
  end if;
  insert into public.mail_sends (key) values (p_key);
  return true;
end $$;

-- Activar o desactivar la app de la propia cuenta lo hace Auth (enroll / verify / unenroll), no la base.
-- Auth exige una sesión aal2 para quitar un factor ya verificado: con solo la contraseña no se apaga.

-- ───────────── 2. Modo soporte ─────────────

-- Hasta cuándo el admin tiene la edición activada en esa barbería (null = solo lectura).
alter table public.support_sessions add column edit_until timestamptz;

create function public.support_can_edit(p_tenant uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_platform_admin() and exists (
    select 1 from public.support_sessions s
    where s.tenant_id = p_tenant and s.admin_user_id = (select auth.uid()) and s.edit_until > now()
  )
$$;

-- Miembro activo: ahora también exige la verificación en dos pasos si la cuenta la activó.
create or replace function public.is_active_member(p_tenant uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.mfa_ok() and exists (
    select 1 from public.memberships m
    where m.user_id = (select auth.uid()) and m.tenant_id = p_tenant and m.active
  )
$$;

-- La pregunta central de toda la seguridad, con dos cambios del paso 4:
--  · el miembro necesita la verificación en dos pasos si la activó;
--  · el admin de plataforma tiene todos los permisos SOLO mientras tenga la edición de soporte activada.
create or replace function public.has_permission(p_tenant uuid, p_permission text) returns boolean
language sql stable security definer set search_path = '' as $$
  select (
    public.mfa_ok() and exists (
      select 1
      from public.memberships m
      join public.role_permissions rp on rp.role_code = m.role_code
      join public.permissions p on p.code = rp.permission_code
      where m.user_id = (select auth.uid())
        and m.tenant_id = p_tenant
        and m.active
        and p.code = p_permission
        and public.tenant_is_usable(p_tenant)
        and (p.module_code is null or public.tenant_has_module(p_tenant, p.module_code))
    )
  ) or (
    public.support_can_edit(p_tenant) and exists (
      select 1 from public.permissions p
      where p.code = p_permission
        and (p.module_code is null or public.tenant_has_module(p_tenant, p.module_code))
    )
  )
$$;

-- Entrar en modo soporte: deja el registro del ingreso. Devuelve el id de la barbería.
create function public.support_enter(p_slug text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_tenant uuid;
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using detail = 'Solo un admin de plataforma, con la verificación en dos pasos hecha.';
  end if;
  select id into v_tenant from public.tenants where slug = p_slug;
  if v_tenant is null then
    raise exception 'not_found' using detail = 'No encontramos esta barbería.';
  end if;
  insert into public.support_sessions (admin_user_id, tenant_id) values ((select auth.uid()), v_tenant);
  return v_tenant;
end $$;

-- Activar (p_minutes > 0) o terminar (0) la edición en modo soporte. Máximo 60 minutos por vez.
create function public.support_set_edit(p_slug text, p_minutes integer) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare
  v_tenant uuid;
  v_session uuid;
  v_until timestamptz;
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using detail = 'Solo un admin de plataforma, con la verificación en dos pasos hecha.';
  end if;
  if p_minutes is null or p_minutes < 0 or p_minutes > 60 then
    raise exception 'invalid' using detail = 'La edición se activa por 60 minutos como máximo.';
  end if;
  select id into v_tenant from public.tenants where slug = p_slug;
  if v_tenant is null then
    raise exception 'not_found' using detail = 'No encontramos esta barbería.';
  end if;
  select id into v_session from public.support_sessions
   where tenant_id = v_tenant and admin_user_id = (select auth.uid())
   order by started_at desc limit 1;
  if v_session is null then
    raise exception 'not_allowed' using detail = 'Primero hay que entrar en modo soporte.';
  end if;
  v_until := case when p_minutes = 0 then null else now() + make_interval(mins => p_minutes) end;
  update public.support_sessions set edit_until = v_until where id = v_session;
  return v_until;
end $$;

-- ───────────── 3. Lo que ve la pantalla ─────────────

-- Rol, barbero vinculado y permisos vigentes de la cuenta con sesión en la barbería del slug.
-- Sin fila = sin acceso. Un admin de plataforma (con el código, si lo activó) aparece como "Soporte".
create function public.my_panel_access(p_slug text)
returns table (
  tenant_id uuid,
  tenant_name text,
  tenant_usable boolean,
  role_code text,
  role_name text,
  barber_id uuid,
  barber_name text,
  permissions text[],
  is_support boolean,
  support_edit_until timestamptz
)
language sql stable security definer set search_path = '' as $$
  select
    t.id, t.name, public.tenant_is_usable(t.id), m.role_code, r.name, m.barber_id, b.name,
    array(
      select p.code
      from public.role_permissions rp
      join public.permissions p on p.code = rp.permission_code
      where rp.role_code = m.role_code
        and public.tenant_is_usable(t.id)
        and (p.module_code is null or public.tenant_has_module(t.id, p.module_code))
      order by p.code
    ),
    false, null::timestamptz
  from public.tenants t
  join public.memberships m on m.tenant_id = t.id
  join public.roles r on r.code = m.role_code
  left join public.barbers b on b.id = m.barber_id and b.tenant_id = t.id
  where t.slug = p_slug
    and m.user_id = (select auth.uid())
    and m.active
  union all
  -- Admin de plataforma en modo soporte: lectura; con la edición activada, todo (según módulos).
  select
    t.id, t.name, public.tenant_is_usable(t.id), 'support', 'Soporte', null, null,
    array(
      select p.code from public.permissions p
      where (p.module_code is null or public.tenant_has_module(t.id, p.module_code))
        and (public.support_can_edit(t.id)
             or p.code in ('agenda.view_all', 'appointments.view_phone', 'cash.view_all', 'reports.view'))
      order by p.code
    ),
    true,
    (select max(s.edit_until) from public.support_sessions s
      where s.tenant_id = t.id and s.admin_user_id = (select auth.uid()) and s.edit_until > now())
  from public.tenants t
  where t.slug = p_slug
    and public.is_platform_admin()
    and not exists (select 1 from public.memberships m where m.user_id = (select auth.uid()))
$$;

-- ───────────── 4. Cuentas del equipo ─────────────

-- Lista de cuentas de la barbería, con su correo (que vive en auth.users). Solo quien gestiona
-- cuentas (el dueño) o un admin de plataforma.
create function public.team_accounts(p_tenant uuid)
returns table (
  membership_id uuid,
  email text,
  role_code text,
  role_name text,
  barber_id uuid,
  barber_name text,
  active boolean,
  -- Todavía no eligió su contraseña (nunca ingresó).
  pending boolean,
  last_sign_in_at timestamptz,
  has_mfa boolean,
  is_me boolean
)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (public.has_permission(p_tenant, 'users.manage') or public.is_platform_admin()) then
    raise exception 'not_allowed' using detail = 'Solo el dueño puede ver las cuentas del equipo.';
  end if;
  return query
    select m.id, u.email::text, m.role_code, r.name, m.barber_id, b.name, m.active,
           u.last_sign_in_at is null, u.last_sign_in_at,
           public.needs_second_step(m.user_id),
           m.user_id = (select auth.uid())
    from public.memberships m
    join auth.users u on u.id = m.user_id
    join public.roles r on r.code = m.role_code
    left join public.barbers b on b.id = m.barber_id and b.tenant_id = m.tenant_id
    where m.tenant_id = p_tenant
    order by m.active desc, m.role_code <> 'owner', u.email;
end $$;

-- Valida un alta ANTES de mandar la invitación (para no mandar un correo que después no sirve).
-- La usa el servidor con la clave de servicio, después de comprobar el permiso de quien invita.
create function public.validate_new_member(p_tenant uuid, p_email text, p_role text, p_barber uuid)
returns void
language plpgsql stable security definer set search_path = '' as $$
declare v_role public.roles;
begin
  if p_email is null or p_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]{2,}$' then
    raise exception 'invalid' using detail = 'Revisá el correo.';
  end if;
  if exists (select 1 from auth.users u where lower(u.email) = lower(p_email)) then
    raise exception 'invalid' using detail = 'Ese correo ya tiene una cuenta. Cada cuenta es de una sola barbería.';
  end if;
  select * into v_role from public.roles where code = p_role;
  if v_role.code is null then
    raise exception 'invalid' using detail = 'Elegí un rol.';
  end if;
  if p_barber is not null and not exists (
    select 1 from public.barbers b where b.id = p_barber and b.tenant_id = p_tenant and b.active
  ) then
    raise exception 'invalid' using detail = 'Ese barbero no es de esta barbería o está inactivo.';
  end if;
  if v_role.requires_barber and p_barber is null then
    raise exception 'invalid' using detail = 'Elegí qué barbero es.';
  end if;
  if p_barber is not null and exists (
    select 1 from public.memberships m where m.barber_id = p_barber and m.active
  ) then
    raise exception 'invalid' using detail = 'Ese barbero ya tiene una cuenta.';
  end if;
end $$;

-- Activar o desactivar una cuenta (se desactiva, no se borra). Con la sesión de quien lo hace.
create function public.set_membership_active(p_membership uuid, p_active boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare m public.memberships;
begin
  select * into m from public.memberships where id = p_membership for update;
  if m.id is null or not public.has_permission(m.tenant_id, 'users.manage') then
    raise exception 'not_found' using detail = 'No encontramos esa cuenta.';
  end if;
  if m.user_id = (select auth.uid()) then
    raise exception 'not_allowed' using detail = 'No podés desactivar tu propia cuenta.';
  end if;
  if not p_active and m.active and m.role_code = 'owner' and not exists (
    select 1 from public.memberships o
    where o.tenant_id = m.tenant_id and o.role_code = 'owner' and o.active and o.id <> m.id
  ) then
    raise exception 'not_allowed' using detail = 'Tiene que quedar al menos un dueño activo.';
  end if;
  if p_active and m.barber_id is not null and exists (
    select 1 from public.memberships o where o.barber_id = m.barber_id and o.active and o.id <> m.id
  ) then
    raise exception 'not_allowed' using detail = 'Ese barbero ya tiene otra cuenta activa.';
  end if;
  update public.memberships set active = p_active where id = m.id;
end $$;

-- Quitar la verificación con app de una cuenta del equipo (perdió el celular): lo pide quien gestiona
-- cuentas (el dueño, o un admin en soporte con la edición activada), nunca para sí mismo. Esta función
-- solo controla el permiso y devuelve la cuenta; el servidor borra el factor en Auth con la clave de
-- servicio. Para un admin de plataforma (no tiene membresía): desde el panel de plataforma (paso 6).
create function public.mfa_reset_target(p_membership uuid) returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare m public.memberships;
begin
  select * into m from public.memberships where id = p_membership;
  if m.id is null or not public.has_permission(m.tenant_id, 'users.manage') then
    raise exception 'not_found' using detail = 'No encontramos esa cuenta.';
  end if;
  if m.user_id = (select auth.uid()) then
    raise exception 'not_allowed' using detail = 'La tuya se desactiva en Mi cuenta.';
  end if;
  return m.user_id;
end $$;

-- Desactivar un barbero (se va): sus turnos futuros se reparten AL AZAR entre los barberos activos que
-- atienden ese día y tienen libre ese horario completo (decisión del usuario: simple y automático).
-- Los que no entran en nadie quedan a su nombre, en la lista que devuelve (new_barber_id null), para que el
-- dueño avise al cliente. Su cuenta del panel (si es de barbero) también se desactiva. Todo o nada.
-- La garantía contra turnos encimados sigue siendo la restricción de exclusión: se prueba de a uno.
create function public.deactivate_barber(p_barber uuid)
returns table (
  appointment_id uuid,
  starts_at timestamptz,
  customer_name text,
  customer_whatsapp text,
  new_barber_id uuid,
  new_barber_name text
)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v_tenant uuid; v_tz text; v_cleanup integer;
  a record; c record; v_date date; v_start integer; v_done uuid; v_name text;
begin
  select b.tenant_id into v_tenant from public.barbers b where b.id = p_barber for update;
  if v_tenant is null or not public.has_permission(v_tenant, 'team.manage') then
    raise exception 'not_found' using detail = 'No encontramos ese barbero.';
  end if;
  select t.timezone, s.cleanup_minutes into v_tz, v_cleanup
    from public.tenants t join public.tenant_settings s on s.tenant_id = t.id where t.id = v_tenant;

  -- Primero se desactiva: así ya no aparece como candidato ni recibe reservas nuevas.
  update public.barbers set active = false where id = p_barber;
  update public.memberships m set active = false
   where m.barber_id = p_barber and m.active
     and exists (select 1 from public.roles r where r.code = m.role_code and r.requires_barber);

  for a in
    select ap.id, ap.starts_at, ap.total_minutes, ap.customer_name, ap.customer_whatsapp
      from public.appointments ap
     where ap.barber_id = p_barber and ap.status = 'confirmed' and ap.starts_at > now()
     order by ap.starts_at
     for update
  loop
    v_date := (a.starts_at at time zone v_tz)::date;
    v_start := extract(epoch from (a.starts_at at time zone v_tz) - v_date::timestamp)::integer / 60;
    v_done := null; v_name := null;
    for c in
      select b.id, b.name, coalesce(b.cleanup_minutes, v_cleanup)::integer as cleanup
        from public.barbers b cross join lateral public.barber_day_window(b.id, v_date) w
       where b.tenant_id = v_tenant and b.active and b.id <> p_barber
         and v_start >= w.open_min and v_start + a.total_minutes <= w.close_min
       order by random()
    loop
      begin
        update public.appointments
           set barber_id = c.id,
               blocked_until = a.starts_at + make_interval(mins => a.total_minutes + c.cleanup)
         where id = a.id;
        v_done := c.id; v_name := c.name;
        exit;
      exception when exclusion_violation then
        -- Ese barbero tiene el horario ocupado: probar con el siguiente.
      end;
    end loop;
    return query select a.id, a.starts_at, a.customer_name, a.customer_whatsapp, v_done, v_name;
  end loop;
end $$;

-- ───────────── Permisos de ejecución ─────────────

revoke all on function public.mfa_ok() from public, anon;
grant execute on function public.mfa_ok() to authenticated, service_role;
revoke all on function public.current_session_id() from public, anon;
grant execute on function public.current_session_id() to authenticated, service_role;
revoke all on function public.needs_second_step(uuid) from public, anon;
grant execute on function public.needs_second_step(uuid) to authenticated, service_role;
revoke all on function public.session_verified() from public, anon;
grant execute on function public.session_verified() to authenticated, service_role;
revoke all on function public.my_second_step() from public, anon;
grant execute on function public.my_second_step() to authenticated;
revoke all on function public.issue_account_code(uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.issue_account_code(uuid, uuid, text, text) to service_role;
revoke all on function public.verify_account_code(text, text) from public, anon;
grant execute on function public.verify_account_code(text, text) to authenticated;
revoke all on function public.mail_allowed(text) from public, anon, authenticated;
grant execute on function public.mail_allowed(text) to service_role;
revoke all on function public.support_can_edit(uuid) from public, anon;
grant execute on function public.support_can_edit(uuid) to authenticated, service_role;

revoke all on function public.support_enter(text) from public, anon;
grant execute on function public.support_enter(text) to authenticated;
revoke all on function public.support_set_edit(text, integer) from public, anon;
grant execute on function public.support_set_edit(text, integer) to authenticated;

revoke all on function public.my_panel_access(text) from public, anon;
grant execute on function public.my_panel_access(text) to authenticated, service_role;
comment on function public.my_panel_access(text) is
  'Rol, barbero vinculado y permisos vigentes de la cuenta con sesión en la barbería del slug. Sin fila = sin acceso.';

revoke all on function public.team_accounts(uuid) from public, anon;
grant execute on function public.team_accounts(uuid) to authenticated;
revoke all on function public.validate_new_member(uuid, text, text, uuid) from public, anon, authenticated;
grant execute on function public.validate_new_member(uuid, text, text, uuid) to service_role;
revoke all on function public.set_membership_active(uuid, boolean) from public, anon;
grant execute on function public.set_membership_active(uuid, boolean) to authenticated;
revoke all on function public.mfa_reset_target(uuid) from public, anon;
grant execute on function public.mfa_reset_target(uuid) to authenticated;
revoke all on function public.deactivate_barber(uuid) from public, anon;
grant execute on function public.deactivate_barber(uuid) to authenticated;
