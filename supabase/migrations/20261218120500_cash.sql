-- ════════════════════════════════════════════════════════════════════════════════════════════
-- Paso 2 · Base de datos · 6/8 · Caja (módulo extra: solo existe si la barbería lo contrata)
--
-- Los movimientos NO se borran: se anulan (queda fecha y motivo). Un anulado no suma en totales ni reportes.
-- "Cobrado" no es un estado del turno: es una venta vigente vinculada al turno.
-- ════════════════════════════════════════════════════════════════════════════════════════════

create table public.cash_movements (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  type text not null check (type in ('sale', 'expense', 'advance')),
  amount bigint not null check (amount > 0),                       -- guaraníes
  method text not null check (method in ('cash', 'transfer', 'card')),
  barber_id uuid,                                                   -- de quién es la venta o el adelanto
  concept text not null default '',
  appointment_id uuid,                                              -- turno cobrado (solo ventas)
  occurred_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),

  -- Anulación
  voided_at timestamptz,
  voided_by uuid references auth.users (id) on delete set null,
  void_reason text,

  foreign key (barber_id, tenant_id) references public.barbers (id, tenant_id),
  foreign key (appointment_id, tenant_id) references public.appointments (id, tenant_id),
  constraint cash_only_sales_have_appointment check (appointment_id is null or type = 'sale'),
  constraint cash_advance_has_barber check (type <> 'advance' or barber_id is not null),
  constraint cash_void_consistent check (voided_at is not null or (voided_by is null and void_reason is null))
);
create index cash_movements_day_idx on public.cash_movements (tenant_id, occurred_at);
create index cash_movements_barber_idx on public.cash_movements (barber_id, occurred_at);
-- Un turno tiene a lo sumo UNA venta vigente. Anulada la venta, se puede volver a cobrar.
create unique index cash_one_active_sale_per_appointment on public.cash_movements (appointment_id)
  where type = 'sale' and voided_at is null;

-- Nunca se borra; de lo ya guardado solo puede cambiar la anulación (y una sola vez).
create function public.cash_movements_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'Los movimientos de caja no se borran: se anulan.';
  end if;
  if (new.tenant_id, new.type, new.amount, new.method, new.barber_id, new.concept, new.appointment_id, new.occurred_at, new.created_by)
     is distinct from
     (old.tenant_id, old.type, old.amount, old.method, old.barber_id, old.concept, old.appointment_id, old.occurred_at, old.created_by) then
    raise exception 'Un movimiento de caja no se edita: se anula y se carga uno nuevo.';
  end if;
  if old.voided_at is not null then
    raise exception 'El movimiento ya está anulado.';
  end if;
  return new;
end $$;
create trigger cash_movements_guard before update or delete on public.cash_movements
  for each row execute function public.cash_movements_guard();

-- Quién lo registró: siempre la cuenta con sesión (no se confía en lo que mande el cliente).
create function public.cash_movements_stamp() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (select auth.uid()) is not null then
    new.created_by := (select auth.uid());
  end if;
  return new;
end $$;
create trigger cash_movements_stamp before insert on public.cash_movements
  for each row execute function public.cash_movements_stamp();

create function public.cash_movements_void_stamp() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.voided_at is not null and old.voided_at is null and (select auth.uid()) is not null then
    new.voided_by := (select auth.uid());
  end if;
  return new;
end $$;
create trigger cash_movements_void_stamp before update on public.cash_movements
  for each row execute function public.cash_movements_void_stamp();

-- Regla del cobro: solo se cobra un turno confirmado o atendido (no uno cancelado o que no se presentó),
-- y al cobrar un turno confirmado pasa solo a atendido.
create function public.cash_movements_check_sale() returns trigger
language plpgsql security definer set search_path = '' as $$
declare s text;
begin
  if new.appointment_id is not null then
    select status into s from public.appointments where id = new.appointment_id and tenant_id = new.tenant_id;
    if s is null or s not in ('confirmed', 'attended') then
      raise exception 'Solo se puede cobrar un turno confirmado o atendido.';
    end if;
  end if;
  return new;
end $$;
create trigger cash_movements_check_sale before insert on public.cash_movements
  for each row execute function public.cash_movements_check_sale();

create function public.cash_movements_attend_on_sale() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.appointment_id is not null then
    update public.appointments set status = 'attended'
     where id = new.appointment_id and tenant_id = new.tenant_id and status = 'confirmed';
  end if;
  return new;
end $$;
create trigger cash_movements_attend_on_sale after insert on public.cash_movements
  for each row execute function public.cash_movements_attend_on_sale();

-- ───────────── RLS y permisos ─────────────
-- Los permisos de caja valen solo si la barbería tiene el módulo (ver has_permission): sin módulo, ni se ve.
-- El barbero ve SOLO sus ventas y adelantos (los gastos no tienen barbero, así que no los ve).

alter table public.cash_movements enable row level security;

grant select, insert on public.cash_movements to authenticated;
grant update (voided_at, void_reason) on public.cash_movements to authenticated;

create policy cash_select on public.cash_movements for select to authenticated
  using (
    public.is_platform_admin()
    or public.has_permission(tenant_id, 'cash.view_all')
    or (public.has_permission(tenant_id, 'cash.view_own') and barber_id = public.my_barber_id(tenant_id))
  );
create policy cash_insert on public.cash_movements for insert to authenticated
  with check (public.has_permission(tenant_id, 'cash.charge') and voided_at is null);
create policy cash_void on public.cash_movements for update to authenticated
  using (public.has_permission(tenant_id, 'cash.void') and voided_at is null)
  with check (public.has_permission(tenant_id, 'cash.void'));
