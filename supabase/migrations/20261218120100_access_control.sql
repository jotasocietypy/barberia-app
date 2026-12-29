-- ════════════════════════════════════════════════════════════════════════════════════════════
-- Paso 2 · Base de datos · 2/8 · Roles, permisos, cuentas y políticas de acceso
--
-- ESCALABILIDAD DE ROLES: un rol es un conjunto de permisos y vive en tablas, no en el código ni en
-- las políticas RLS. Las políticas preguntan "¿tiene este usuario el permiso X?" (has_permission) y
-- nunca "¿es owner?". Agregar el rol "cajero" (u otro) es insertar filas en `roles` y `role_permissions`:
-- no hace falta tocar tablas, políticas ni funciones. Ver docs/MODELO-DE-DATOS.md.
-- ════════════════════════════════════════════════════════════════════════════════════════════

-- ───────────── Roles y permisos (datos de referencia) ─────────────

create table public.roles (
  code text primary key check (code ~ '^[a-z_]+$'),
  name text not null,
  description text not null default '',
  is_system boolean not null default false,
  -- Si el rol atiende clientes, su cuenta tiene que estar vinculada a un barbero (barber).
  requires_barber boolean not null default false
);

create table public.permissions (
  code text primary key check (code ~ '^[a-z_]+\.[a-z_]+$'),
  description text not null,
  -- Si no es null, el permiso solo vale cuando la barbería tiene ese módulo activo.
  module_code text references public.modules (code)
);

create table public.role_permissions (
  role_code text not null references public.roles (code) on delete cascade,
  permission_code text not null references public.permissions (code) on delete cascade,
  primary key (role_code, permission_code)
);

insert into public.roles (code, name, description, is_system, requires_barber) values
  ('owner', 'Dueño', 'Administra su barbería. Puede haber más de uno.', true, false),
  ('barber', 'Barbero', 'Ve su agenda y marca atendido o no se presentó.', true, true);

insert into public.permissions (code, description, module_code) values
  ('agenda.view_all', 'Ver la agenda de todos los barberos', null),
  ('agenda.view_own', 'Ver solo su propia agenda', null),
  ('appointments.mark_attendance', 'Marcar turnos como atendido o no se presentó', null),
  ('appointments.view_phone', 'Ver el teléfono del cliente', null),
  ('appointments.create_counter', 'Cargar turnos de mostrador', null),
  ('appointments.cancel', 'Cancelar turnos desde el panel', null),
  ('catalog.manage', 'Editar servicios y categorías', null),
  ('team.manage', 'Editar barberos y sus horarios', null),
  ('business.manage', 'Editar el negocio y la configuración', null),
  ('closures.manage', 'Editar cierres y días abiertos', null),
  ('users.manage', 'Crear, desactivar y cambiar de rol a las cuentas de su barbería', null),
  ('cash.view_all', 'Ver la caja completa', 'cash'),
  ('cash.view_own', 'Ver solo su propia caja, comisiones y adelantos', 'cash'),
  ('cash.charge', 'Registrar ventas, gastos y adelantos', 'cash'),
  ('cash.void', 'Anular movimientos de caja', 'cash'),
  ('reports.view', 'Ver los reportes', 'cash');

-- El dueño tiene todo.
insert into public.role_permissions (role_code, permission_code)
  select 'owner', code from public.permissions where code <> 'agenda.view_own' and code <> 'cash.view_own';
-- El barbero: lo propio.
insert into public.role_permissions (role_code, permission_code) values
  ('barber', 'agenda.view_own'),
  ('barber', 'appointments.mark_attendance'),
  ('barber', 'appointments.view_phone'),
  ('barber', 'cash.view_own');

-- ───────────── Cuentas del panel ─────────────

-- Una cuenta pertenece a una sola barbería (user_id único). La crea el dueño; nadie se registra solo.
create table public.memberships (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users (id) on delete cascade,
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  role_code text not null references public.roles (code),
  -- Barbero vinculado (obligatorio si el rol lo pide; un dueño que también corta pelo puede tenerlo).
  -- La clave foránea compuesta se agrega en la migración 3, cuando existe `barbers`.
  barber_id uuid,
  active boolean not null default true,      -- se desactiva, no se borra
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, tenant_id)
);
create index memberships_tenant_idx on public.memberships (tenant_id);
create trigger memberships_set_updated_at before update on public.memberships
  for each row execute function public.set_updated_at();

create function public.memberships_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op in ('INSERT', 'UPDATE') then
    if new.barber_id is null and exists (select 1 from public.roles r where r.code = new.role_code and r.requires_barber) then
      raise exception 'El rol "%" necesita un barbero vinculado.', new.role_code;
    end if;
  end if;
  -- Nunca puede quedar una barbería sin dueño activo.
  if tg_op in ('UPDATE', 'DELETE') and old.role_code = 'owner' and old.active
     and (tg_op = 'DELETE' or new.role_code <> 'owner' or not new.active or new.tenant_id <> old.tenant_id)
     and exists (select 1 from public.tenants t where t.id = old.tenant_id)
     and not exists (
       select 1 from public.memberships m
       where m.tenant_id = old.tenant_id and m.role_code = 'owner' and m.active and m.id <> old.id
     ) then
    raise exception 'No se puede quitar ni desactivar al último dueño de la barbería.';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
create trigger memberships_guard before insert or update or delete on public.memberships
  for each row execute function public.memberships_guard();

-- Admins de la plataforma (3 personas). Siempre al menos 2 activos. La verificación en dos pasos se
-- redefine en 20261218150000_panel_access (app con QR, opcional también para los admins).
create table public.platform_admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create function public.platform_admins_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.active and (tg_op = 'DELETE' or not new.active)
     and (select count(*) from public.platform_admins where active) <= 2 then
    raise exception 'Tiene que haber siempre al menos 2 admins de plataforma activos.';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
create trigger platform_admins_guard before update or delete on public.platform_admins
  for each row execute function public.platform_admins_guard();

-- Registro mínimo de ingresos en modo soporte: quién, cuándo y a qué barbería. NO guarda cambios.
create table public.support_sessions (
  id uuid primary key default gen_random_uuid(),
  admin_user_id uuid not null references auth.users (id) on delete cascade,
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  started_at timestamptz not null default now()
);
create index support_sessions_tenant_idx on public.support_sessions (tenant_id, started_at desc);

-- ───────────── Funciones que usan las políticas ─────────────
-- SECURITY DEFINER: leen las tablas de cuentas sin pasar por su propia RLS (evita recursión).
-- `search_path` vacío y nombres completos: así nadie puede desviarlas con objetos propios.

create function public.is_platform_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select auth.jwt() ->> 'aal'), '') = 'aal2'   -- verificación en dos pasos hecha
     and exists (
       select 1 from public.platform_admins pa
       where pa.user_id = (select auth.uid()) and pa.active
     )
$$;

create function public.tenant_is_usable(p_tenant uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.tenants t where t.id = p_tenant and t.status in ('active', 'grace'))
$$;

create function public.tenant_has_module(p_tenant uuid, p_module text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.tenant_modules tm
    where tm.tenant_id = p_tenant and tm.module_code = p_module and tm.enabled
  )
$$;

create function public.is_active_member(p_tenant uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.memberships m
    where m.user_id = (select auth.uid()) and m.tenant_id = p_tenant and m.active
  )
$$;

-- ¿Puede esta cuenta ver los datos de la barbería? Admin de plataforma, o miembro activo con la barbería al día.
create function public.can_read_tenant(p_tenant uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_platform_admin()
      or (public.is_active_member(p_tenant) and public.tenant_is_usable(p_tenant))
$$;

-- La pregunta central de toda la seguridad: ¿tiene esta cuenta ese permiso en esa barbería?
-- Cuenta el rol, que la cuenta esté activa, que la barbería esté al día y que tenga el módulo del permiso.
create function public.has_permission(p_tenant uuid, p_permission text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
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
$$;

-- Barbero vinculado a la cuenta (para "solo lo propio").
create function public.my_barber_id(p_tenant uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select m.barber_id from public.memberships m
  where m.user_id = (select auth.uid()) and m.tenant_id = p_tenant and m.active
$$;

do $$
declare f text;
begin
  foreach f in array array[
    'public.is_platform_admin()', 'public.tenant_is_usable(uuid)', 'public.tenant_has_module(uuid, text)',
    'public.is_active_member(uuid)', 'public.can_read_tenant(uuid)', 'public.has_permission(uuid, text)',
    'public.my_barber_id(uuid)'
  ] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated, service_role', f);
  end loop;
end $$;

-- ───────────── RLS y permisos de las tablas de las migraciones 1 y 2 ─────────────

alter table public.roles enable row level security;
alter table public.permissions enable row level security;
alter table public.role_permissions enable row level security;
alter table public.memberships enable row level security;
alter table public.platform_admins enable row level security;
alter table public.support_sessions enable row level security;

-- Datos de referencia: cualquier cuenta con sesión los puede leer. Cambian solo con migraciones.
grant select on public.roles, public.permissions, public.role_permissions to authenticated;
create policy roles_select on public.roles for select to authenticated using (true);
create policy permissions_select on public.permissions for select to authenticated using (true);
create policy role_permissions_select on public.role_permissions for select to authenticated using (true);

-- Barberías: la cuenta ve la suya (incluso suspendida, para mostrar el aviso de pago); el admin ve todas.
grant select, insert, update, delete on public.tenants to authenticated;
create policy tenants_select on public.tenants for select to authenticated
  using (public.is_platform_admin() or public.is_active_member(id));
create policy tenants_admin_write on public.tenants for all to authenticated
  using (public.is_platform_admin()) with check (public.is_platform_admin());

grant select, insert, update, delete on public.reserved_slugs, public.platform_settings to authenticated;
create policy reserved_slugs_admin on public.reserved_slugs for all to authenticated
  using (public.is_platform_admin()) with check (public.is_platform_admin());
create policy platform_settings_admin on public.platform_settings for all to authenticated
  using (public.is_platform_admin()) with check (public.is_platform_admin());

-- Módulos: el dueño y el equipo ven los de su barbería; solo la plataforma los activa.
grant select on public.modules to authenticated;
create policy modules_select on public.modules for select to authenticated using (true);
grant select, insert, update, delete on public.tenant_modules to authenticated;
create policy tenant_modules_select on public.tenant_modules for select to authenticated
  using (public.is_platform_admin() or public.is_active_member(tenant_id));
create policy tenant_modules_admin_write on public.tenant_modules for all to authenticated
  using (public.is_platform_admin()) with check (public.is_platform_admin());

-- Configuración: el equipo la lee; solo quien tiene `business.manage` edita, y solo las columnas del dueño.
-- (Las reglas que fija la plataforma —límites, cancelación— solo las cambia el servidor con clave de servicio.)
grant select on public.tenant_settings to authenticated;
grant update (
  business_name, tagline, address, instagram, footer_show_address, footer_show_today,
  footer_show_instagram, footer_show_whatsapp, footer_text, shop_whatsapp,
  primary_color, dark_color, heading_font, body_font, landing_mode, cover_enabled, cover_photo_ids,
  grid_minutes, min_lead_minutes, max_advance_days, cleanup_minutes, first_free_mode
) on public.tenant_settings to authenticated;
create policy tenant_settings_select on public.tenant_settings for select to authenticated
  using (public.can_read_tenant(tenant_id));
create policy tenant_settings_update on public.tenant_settings for update to authenticated
  using (public.has_permission(tenant_id, 'business.manage'))
  with check (public.has_permission(tenant_id, 'business.manage'));

-- Cuentas: cada una ve la suya; quien administra usuarios ve las de su barbería; el admin ve todas.
-- Las altas, bajas y cambios de rol los hace el servidor (con clave de servicio) después de comprobar
-- `has_permission(..., 'users.manage')`: crear un usuario de Auth exige la clave de servicio de todos modos.
grant select on public.memberships to authenticated;
create policy memberships_select on public.memberships for select to authenticated
  using (
    user_id = (select auth.uid())
    or public.is_platform_admin()
    or public.has_permission(tenant_id, 'users.manage')
  );

grant select on public.platform_admins to authenticated;
create policy platform_admins_select on public.platform_admins for select to authenticated
  using (user_id = (select auth.uid()) or public.is_platform_admin());

grant select, insert on public.support_sessions to authenticated;
create policy support_sessions_select on public.support_sessions for select to authenticated
  using (public.is_platform_admin());
create policy support_sessions_insert on public.support_sessions for insert to authenticated
  with check (public.is_platform_admin() and admin_user_id = (select auth.uid()));
