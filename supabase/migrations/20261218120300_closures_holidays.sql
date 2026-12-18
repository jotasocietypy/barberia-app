-- ════════════════════════════════════════════════════════════════════════════════════════════
-- Paso 2 · Base de datos · 4/8 · Feriados, cierres y días abiertos
--
-- Cómo se decide si un barbero atiende un día (lo calcula el servidor en el paso 3):
--   1. Un cierre (`closures`) que cubra el día, de toda la barbería o de ese barbero → cerrado.
--   2. Un feriado (`holidays`) → cerrado, salvo que el dueño lo haya abierto (`day_openings`).
--   3. Si no, vale el horario semanal del barbero (`barber_hours`); un día abierto a propósito
--      (`day_openings`) permite trabajar aunque ese día de la semana esté cerrado (por ejemplo un domingo).
-- ════════════════════════════════════════════════════════════════════════════════════════════

-- Lista de referencia de feriados por país. La carga la plataforma una vez; no se mantiene sola cada año.
create table public.holidays (
  country text not null default 'PY',
  date date not null,
  name text not null,
  primary key (country, date)
);

-- Cierres: feriado, vacaciones o un día puntual. De toda la barbería (barber_id null) o de un barbero.
create table public.closures (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  barber_id uuid,
  kind text not null default 'other' check (kind in ('holiday', 'vacation', 'other')),
  starts_on date not null,
  ends_on date not null,
  reason text not null default '',
  created_at timestamptz not null default now(),
  constraint closures_range check (ends_on >= starts_on),
  foreign key (barber_id, tenant_id) references public.barbers (id, tenant_id) on delete cascade
);
create index closures_tenant_idx on public.closures (tenant_id, starts_on, ends_on);

-- Día abierto a propósito: un feriado, Semana Santa o un día que el barbero normalmente no trabaja.
-- Sin horario propio (null) vale el horario habitual; con horario, abre en ese rango.
create table public.day_openings (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  barber_id uuid,
  date date not null,
  open_min smallint check (open_min between 0 and 1440),
  close_min smallint check (close_min between 0 and 1440),
  created_at timestamptz not null default now(),
  constraint day_openings_hours check (
    (open_min is null and close_min is null) or (open_min is not null and close_min is not null and close_min > open_min)
  ),
  foreign key (barber_id, tenant_id) references public.barbers (id, tenant_id) on delete cascade,
  unique nulls not distinct (tenant_id, barber_id, date)
);

-- ───────────── RLS y permisos ─────────────

alter table public.holidays enable row level security;
alter table public.closures enable row level security;
alter table public.day_openings enable row level security;

-- Los feriados son un dato público de referencia: cualquiera puede leerlos; solo la plataforma los edita.
grant select on public.holidays to anon, authenticated;
grant insert, update, delete on public.holidays to authenticated;
create policy holidays_select on public.holidays for select to anon, authenticated using (true);
create policy holidays_admin_write on public.holidays for all to authenticated
  using (public.is_platform_admin()) with check (public.is_platform_admin());

grant select, insert, update, delete on public.closures, public.day_openings to authenticated;
create policy closures_select on public.closures for select to authenticated
  using (public.can_read_tenant(tenant_id));
create policy closures_write on public.closures for all to authenticated
  using (public.has_permission(tenant_id, 'closures.manage'))
  with check (public.has_permission(tenant_id, 'closures.manage'));
create policy day_openings_select on public.day_openings for select to authenticated
  using (public.can_read_tenant(tenant_id));
create policy day_openings_write on public.day_openings for all to authenticated
  using (public.has_permission(tenant_id, 'closures.manage'))
  with check (public.has_permission(tenant_id, 'closures.manage'));
