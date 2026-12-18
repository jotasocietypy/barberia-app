-- ════════════════════════════════════════════════════════════════════════════════════════════
-- Paso 2 · Base de datos · 1/8 · Barberías (tenants), módulos y configuración
--
-- Convenciones de TODA la base (ver docs/MODELO-DE-DATOS.md):
--  · Identificadores en inglés; textos y comentarios en español.
--  · `tenant_id` en todas las tablas de una barbería. Las claves foráneas son COMPUESTAS (id, tenant_id):
--    la propia base impide que una fila de una barbería apunte a algo de otra.
--  · RLS activada en TODAS las tablas, y permisos (GRANT) explícitos: nada queda expuesto por defecto.
--  · Dinero: guaraníes enteros (bigint). Horas: timestamptz. Horario semanal: minutos desde la medianoche.
-- ════════════════════════════════════════════════════════════════════════════════════════════

create extension if not exists btree_gist with schema extensions;

-- Nada de permisos automáticos en tablas, secuencias ni funciones nuevas del esquema `public`:
-- cada migración da, a propósito, solo lo que hace falta (el proyecto en la nube tiene la misma regla).
alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated;
alter default privileges for role postgres in schema public revoke execute on functions from public, anon, authenticated;

-- ───────────── Utilidades ─────────────

create function public.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- ───────────── Barberías ─────────────

create table public.tenants (
  id uuid primary key default gen_random_uuid(),
  -- Nombre en la dirección (filo.dominio). Minúsculas, números y guiones, de 3 a 30 caracteres. Definitivo.
  slug text not null unique
    constraint tenants_slug_format check (slug ~ '^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$'),
  -- Nombre interno para la plataforma (el nombre público lo edita el dueño en tenant_settings).
  name text not null check (length(trim(name)) > 0),
  country text not null default 'PY',
  timezone text not null default 'America/Asuncion',
  -- Estado de pago: lo cambia la plataforma (a mano o por la tarea diaria), nunca el dueño.
  status text not null default 'active' check (status in ('active', 'grace', 'suspended')),
  -- "Activa hasta": null = sin vencimiento (por ejemplo la barbería demo).
  active_until date,
  -- Días de gracia propios de esta barbería; null = vale el valor general de platform_settings.
  grace_days_override smallint check (grace_days_override between 0 and 30),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.tenants is 'Una fila por barbería. La administra solo la plataforma.';
create trigger tenants_set_updated_at before update on public.tenants
  for each row execute function public.set_updated_at();

-- Nombres que no se pueden usar como dirección.
create table public.reserved_slugs (slug text primary key);
insert into public.reserved_slugs (slug) values
  ('www'), ('admin'), ('api'), ('app'), ('soporte'), ('staging'), ('mail'), ('plataforma'), ('login'),
  ('panel'), ('status'), ('ayuda'), ('help'), ('support'), ('blog'), ('docs'), ('ftp'), ('smtp'),
  ('imap'), ('pop'), ('ns1'), ('ns2'), ('root'), ('cdn'), ('static'), ('assets'), ('auth'),
  ('billing'), ('pagos'), ('sistema'), ('dashboard'), ('localhost');

create function public.tenants_guard_slug() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.slug is distinct from old.slug then
    raise exception 'El nombre (slug) de la barbería es definitivo y no se puede cambiar.';
  end if;
  if tg_op = 'INSERT' and exists (select 1 from public.reserved_slugs r where r.slug = new.slug) then
    raise exception 'El nombre "%" está reservado.', new.slug;
  end if;
  return new;
end $$;
create trigger tenants_guard_slug before insert or update on public.tenants
  for each row execute function public.tenants_guard_slug();

-- Valores generales de la plataforma (una sola fila).
create table public.platform_settings (
  id boolean primary key default true check (id),
  default_grace_days smallint not null default 2 check (default_grace_days between 0 and 30)
);
insert into public.platform_settings (id) values (true);

-- ───────────── Módulos (lo que cada barbería contrata) ─────────────

create table public.modules (
  code text primary key check (code ~ '^[a-z_]+$'),
  name text not null,
  description text not null default ''
);
insert into public.modules (code, name, description) values
  ('cash', 'Caja, comisiones, adelantos y reportes', 'Módulo extra de pago. No viene en el plan base.');

create table public.tenant_modules (
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  module_code text not null references public.modules (code),
  enabled boolean not null default true,
  primary key (tenant_id, module_code)
);

-- ───────────── Configuración de cada barbería (la edita el dueño) ─────────────
-- Reúne lo que en la maqueta eran `Business`, `SiteConfig`, el WhatsApp y las reglas de reserva.

create table public.tenant_settings (
  tenant_id uuid primary key references public.tenants (id) on delete cascade,

  -- Negocio (pie de página y datos públicos)
  business_name text not null default '',
  tagline text not null default '',
  address text not null default '',
  instagram text not null default '',               -- usuario sin @
  footer_show_address boolean not null default true,
  footer_show_today boolean not null default true,
  footer_show_instagram boolean not null default true,
  footer_show_whatsapp boolean not null default true,
  footer_text text not null default '',
  shop_whatsapp text not null default '' check (shop_whatsapp ~ '^[0-9]{0,15}$'),  -- con código de país

  -- Apariencia
  primary_color text not null default '#ff5a1f' check (primary_color ~ '^#[0-9a-fA-F]{6}$'),
  dark_color text not null default '#0b0b0b' check (dark_color ~ '^#[0-9a-fA-F]{6}$'),
  heading_font text not null default 'Oswald',
  body_font text not null default 'Inter',
  landing_mode text not null default 'dark' check (landing_mode in ('dark', 'light')),
  cover_enabled boolean not null default true,
  cover_photo_ids text[] not null default array['b:corte', 'b:barba', 'b:fade', 'b:afeitado']
    check (cardinality(cover_photo_ids) = 4),

  -- Reglas de reserva que configura el dueño
  grid_minutes smallint not null default 15 check (grid_minutes in (5, 10, 15, 20, 30, 60)),
  min_lead_minutes smallint not null default 45 check (min_lead_minutes >= 0),
  max_advance_days smallint not null default 30 check (max_advance_days between 30 and 60),
  cleanup_minutes smallint not null default 0 check (cleanup_minutes >= 0),   -- pausa interna entre turnos
  first_free_mode text not null default 'least_loaded' check (first_free_mode in ('least_loaded', 'custom_order')),

  -- Reglas que fija la plataforma (el dueño no las toca)
  max_reschedules smallint not null default 2 check (max_reschedules >= 0),
  cancel_lead_minutes smallint not null default 60 check (cancel_lead_minutes >= 0),
  cancel_grace_minutes smallint not null default 10 check (cancel_grace_minutes >= 0),
  max_active_per_phone smallint not null default 2 check (max_active_per_phone >= 1),

  updated_at timestamptz not null default now()
);
create trigger tenant_settings_set_updated_at before update on public.tenant_settings
  for each row execute function public.set_updated_at();

-- Al crear una barbería se crea su configuración con los valores de fábrica.
create function public.tenants_create_settings() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.tenant_settings (tenant_id, business_name) values (new.id, new.name);
  return new;
end $$;
create trigger tenants_create_settings after insert on public.tenants
  for each row execute function public.tenants_create_settings();

-- RLS activada desde ya: sin políticas no entra nadie. Las políticas se escriben en la migración 2,
-- cuando existen las funciones de permisos.
alter table public.tenants enable row level security;
alter table public.reserved_slugs enable row level security;
alter table public.platform_settings enable row level security;
alter table public.modules enable row level security;
alter table public.tenant_modules enable row level security;
alter table public.tenant_settings enable row level security;
