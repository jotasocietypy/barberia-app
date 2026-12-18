-- ════════════════════════════════════════════════════════════════════════════════════════════
-- Paso 2 · Base de datos · 5/8 · Turnos
--
-- La garantía contra solapamientos y reservas simultáneas vive ACÁ, en la base, no en el código:
-- una restricción de exclusión impide que dos turnos activos del mismo barbero se pisen. Si 5 personas
-- piden el mismo horario, la base acepta una sola; las otras reciben un error (sqlstate 23P01).
-- ════════════════════════════════════════════════════════════════════════════════════════════

create table public.appointments (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  barber_id uuid not null,

  -- Horas con zona horaria. `ends_at` = fin del servicio; `blocked_until` = fin + pausa interna de limpieza.
  -- El rango que bloquea la base es [starts_at, blocked_until).
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  blocked_until timestamptz not null,

  -- 'expired' = espera que venció sin confirmarse (libera el horario). 'cancelled' también lo libera.
  status text not null default 'confirmed'
    check (status in ('pending', 'confirmed', 'attended', 'no_show', 'cancelled', 'expired')),
  source text not null default 'online' check (source in ('online', 'counter')),
  hold_expires_at timestamptz,                         -- solo en espera: a los 5 minutos se libera

  -- Totales y copia de los servicios (ver appointment_lines): los cambios del catálogo no alteran el turno.
  total_price bigint not null default 0 check (total_price >= 0),
  total_minutes integer not null check (total_minutes > 0),

  customer_name text not null check (length(trim(customer_name)) > 0),
  customer_phone text not null default '' check (customer_phone ~ '^[0-9]*$'),        -- nacional, solo dígitos
  customer_whatsapp text not null default '' check (customer_whatsapp ~ '^[0-9]*$'),  -- con código de país (para contar el límite)

  -- Hash (sha-256 en hex) del código del enlace /turno/<código>. El código en sí no se guarda.
  -- El enlace apunta al turno, no a la fecha: se conserva al reprogramar.
  code_hash text unique,
  reschedule_count smallint not null default 0 check (reschedule_count >= 0),

  created_by uuid references auth.users (id) on delete set null,   -- quién lo cargó en el mostrador
  created_at timestamptz not null default now(),
  attended_at timestamptz,
  cancelled_at timestamptz,
  rescheduled_at timestamptz,
  updated_at timestamptz not null default now(),

  unique (id, tenant_id),
  foreign key (barber_id, tenant_id) references public.barbers (id, tenant_id),
  constraint appointments_valid_range check (ends_at > starts_at and blocked_until >= ends_at),
  constraint appointments_pending_has_hold check (status <> 'pending' or hold_expires_at is not null),

  -- Solo cuentan los turnos activos. Atendido sigue contando; cancelado, no se presentó y espera vencida liberan.
  constraint appointments_no_overlap exclude using gist (
    barber_id with =,
    tstzrange(starts_at, blocked_until) with &&
  ) where (status in ('pending', 'confirmed', 'attended'))
);
comment on constraint appointments_no_overlap on public.appointments is
  'Un barbero no puede tener dos turnos activos que se pisen (incluida la pausa de limpieza).';

create index appointments_agenda_idx on public.appointments (tenant_id, starts_at);
-- Para el límite de turnos activos por teléfono (dentro de cada barbería).
create index appointments_phone_idx on public.appointments (tenant_id, customer_whatsapp)
  where status in ('pending', 'confirmed') and customer_whatsapp <> '';
create index appointments_holds_idx on public.appointments (hold_expires_at) where status = 'pending';

create trigger appointments_set_updated_at before update on public.appointments
  for each row execute function public.set_updated_at();

-- Marca de hora de cada cambio de estado (alimenta el feed de actividad del panel).
create function public.appointments_status_timestamps() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.status is distinct from old.status then
    if new.status = 'attended' then new.attended_at := now();
    elsif old.status = 'attended' then new.attended_at := null;
    end if;
    if new.status = 'cancelled' then new.cancelled_at := now(); end if;
    if new.status <> 'pending' and old.status = 'pending' then new.hold_expires_at := null; end if;
  end if;
  return new;
end $$;
create trigger appointments_status_timestamps before update on public.appointments
  for each row execute function public.appointments_status_timestamps();

-- Servicios del turno, copiados al reservar (nombre, precio y duración de ese momento).
create table public.appointment_lines (
  id uuid primary key default gen_random_uuid(),
  appointment_id uuid not null,
  tenant_id uuid not null,
  service_id uuid,                                      -- null si el servicio se borró después
  name text not null,
  price bigint not null check (price >= 0),
  minutes integer not null check (minutes > 0),
  position smallint not null default 0,
  foreign key (appointment_id, tenant_id) references public.appointments (id, tenant_id) on delete cascade,
  foreign key (service_id, tenant_id) references public.services (id, tenant_id) on delete set null (service_id)
);
create index appointment_lines_appointment_idx on public.appointment_lines (appointment_id);

-- ───────────── Reserva temporal ─────────────
-- Una restricción de exclusión no puede depender de la hora actual. Por eso, ANTES de intentar tomar un
-- horario, el servidor llama a esta función (en la misma transacción) para marcar como vencidas las
-- esperas que ya pasaron. La limpieza periódica (pg_cron, cada minuto) se agrega en el paso 3.
create function public.expire_pending_holds(p_barber_id uuid default null) returns integer
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  update public.appointments
     set status = 'expired'
   where status = 'pending'
     and hold_expires_at <= now()
     and (p_barber_id is null or barber_id = p_barber_id);
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.expire_pending_holds(uuid) from public, anon, authenticated;
grant execute on function public.expire_pending_holds(uuid) to service_role;

-- ───────────── RLS y permisos ─────────────
-- Los turnos se CREAN, CANCELAN y REPROGRAMAN desde el servidor (clave de servicio), que valida todo.
-- Desde el panel, con la sesión de la persona, solo se puede LEER y marcar atendido / no se presentó.

-- ¿Puede esta cuenta ver la agenda de este barbero? El dueño, la de todos; el barbero, solo la suya.
create function public.can_view_agenda_of(p_tenant uuid, p_barber uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_platform_admin()
      or public.has_permission(p_tenant, 'agenda.view_all')
      or (public.has_permission(p_tenant, 'agenda.view_own') and p_barber = public.my_barber_id(p_tenant))
$$;
revoke all on function public.can_view_agenda_of(uuid, uuid) from public, anon;
grant execute on function public.can_view_agenda_of(uuid, uuid) to authenticated, service_role;

alter table public.appointments enable row level security;
alter table public.appointment_lines enable row level security;

grant select on public.appointments, public.appointment_lines to authenticated;
grant update (status) on public.appointments to authenticated;

create policy appointments_select on public.appointments for select to authenticated
  using (public.can_view_agenda_of(tenant_id, barber_id));

-- Marcar o desmarcar "atendido" / "no se presentó". No permite cancelar ni revivir turnos cancelados.
create policy appointments_mark_attendance on public.appointments for update to authenticated
  using (
    status in ('confirmed', 'attended', 'no_show')
    and public.has_permission(tenant_id, 'appointments.mark_attendance')
    and public.can_view_agenda_of(tenant_id, barber_id)
  )
  with check (status in ('confirmed', 'attended', 'no_show'));

create policy appointment_lines_select on public.appointment_lines for select to authenticated
  using (exists (select 1 from public.appointments a where a.id = appointment_id));
