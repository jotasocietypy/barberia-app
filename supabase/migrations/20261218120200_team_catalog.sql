-- ════════════════════════════════════════════════════════════════════════════════════════════
-- Paso 2 · Base de datos · 3/8 · Equipo (barberos y horarios) y catálogo (categorías y servicios)
-- ════════════════════════════════════════════════════════════════════════════════════════════

-- ───────────── Barberos ─────────────
-- Un barbero es una persona que atiende; puede tener o no una cuenta de panel (memberships.barber_id).
-- Se desactiva, no se borra: su historial queda.

create table public.barbers (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  specialty text not null default '',
  commission_pct numeric(5, 2) not null default 0 check (commission_pct between 0 and 100),
  active boolean not null default true,
  -- Orden definido por el dueño (sirve para "el primero libre" con orden propio).
  position integer not null default 0,
  -- Pausa interna al final de cada turno de este barbero; null = vale la de la barbería.
  cleanup_minutes smallint check (cleanup_minutes >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, tenant_id)
);
create index barbers_tenant_idx on public.barbers (tenant_id, active, position);
create trigger barbers_set_updated_at before update on public.barbers
  for each row execute function public.set_updated_at();

-- Ahora que existe `barbers`, la cuenta se vincula a un barbero de SU barbería.
alter table public.memberships
  add constraint memberships_barber_fk foreign key (barber_id, tenant_id)
  references public.barbers (id, tenant_id);

-- Horario semanal: un renglón por día (0 = domingo … 6 = sábado, como `Date.getDay()`).
create table public.barber_hours (
  barber_id uuid not null,
  tenant_id uuid not null,
  weekday smallint not null check (weekday between 0 and 6),
  is_open boolean not null default false,
  open_min smallint not null default 600 check (open_min between 0 and 1440),     -- minutos desde la medianoche
  close_min smallint not null default 1200 check (close_min between 0 and 1440),
  primary key (barber_id, weekday),
  foreign key (barber_id, tenant_id) references public.barbers (id, tenant_id) on delete cascade,
  constraint barber_hours_range check (not is_open or close_min > open_min)
);
create index barber_hours_tenant_idx on public.barber_hours (tenant_id);

-- ───────────── Catálogo ─────────────

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  position integer not null default 0,
  unique (id, tenant_id)
);
create index categories_tenant_idx on public.categories (tenant_id, position);

create table public.services (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  category_id uuid,                                      -- null = servicio suelto (sin categoría)
  name text not null check (length(trim(name)) > 0),
  description text not null default '',
  minutes integer not null check (minutes > 0),
  price bigint not null check (price >= 0),              -- guaraníes
  photo_ids text[] not null default '{}',                -- 'b:corte' = incluida; otro id = foto subida
  active boolean not null default true,                  -- se ofrece a los clientes
  deleted_at timestamptz,                                -- borrado lógico: los turnos viejos conservan su copia
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, tenant_id),
  foreign key (category_id, tenant_id) references public.categories (id, tenant_id) on delete set null (category_id)
);
create index services_tenant_idx on public.services (tenant_id, position) where deleted_at is null;
create trigger services_set_updated_at before update on public.services
  for each row execute function public.set_updated_at();

-- ───────────── RLS y permisos ─────────────
-- Lectura: el equipo de la barbería (si está al día) y los admins. Los clientes NO leen estas tablas
-- directamente: lo público lo sirve el servidor (clave de servicio) y las funciones públicas.
-- Escritura: solo quien tiene el permiso. Los barberos no se borran (se desactivan).

alter table public.barbers enable row level security;
alter table public.barber_hours enable row level security;
alter table public.categories enable row level security;
alter table public.services enable row level security;

grant select, insert, update on public.barbers to authenticated;
create policy barbers_select on public.barbers for select to authenticated
  using (public.can_read_tenant(tenant_id));
create policy barbers_insert on public.barbers for insert to authenticated
  with check (public.has_permission(tenant_id, 'team.manage'));
create policy barbers_update on public.barbers for update to authenticated
  using (public.has_permission(tenant_id, 'team.manage'))
  with check (public.has_permission(tenant_id, 'team.manage'));

grant select, insert, update, delete on public.barber_hours to authenticated;
create policy barber_hours_select on public.barber_hours for select to authenticated
  using (public.can_read_tenant(tenant_id));
create policy barber_hours_write on public.barber_hours for all to authenticated
  using (public.has_permission(tenant_id, 'team.manage'))
  with check (public.has_permission(tenant_id, 'team.manage'));

grant select, insert, update, delete on public.categories to authenticated;
create policy categories_select on public.categories for select to authenticated
  using (public.can_read_tenant(tenant_id));
create policy categories_write on public.categories for all to authenticated
  using (public.has_permission(tenant_id, 'catalog.manage'))
  with check (public.has_permission(tenant_id, 'catalog.manage'));

grant select, insert, update on public.services to authenticated;
create policy services_select on public.services for select to authenticated
  using (public.can_read_tenant(tenant_id));
create policy services_insert on public.services for insert to authenticated
  with check (public.has_permission(tenant_id, 'catalog.manage'));
create policy services_update on public.services for update to authenticated
  using (public.has_permission(tenant_id, 'catalog.manage'))
  with check (public.has_permission(tenant_id, 'catalog.manage'));
