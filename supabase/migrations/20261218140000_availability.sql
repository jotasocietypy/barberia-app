-- ════════════════════════════════════════════════════════════════════════════════════════════
-- Paso 3 · Back · 1/N · Horarios libres
--
-- UNA sola versión de las reglas de horario, en la base. La lista de horarios que ve el cliente y la
-- validación al reservar (siguiente migración) usan estas mismas funciones, así nunca se ofrece un
-- horario que después no se pueda tomar. Replica el comportamiento de la maqueta (src/data/mock/availability.ts)
-- y suma lo que la maqueta no tenía: feriados, cierres y días abiertos a propósito.
--
-- Convención de errores: las funciones lanzan `raise exception '<código>'` (sqlstate P0001) con el código
-- en el mensaje y la explicación en `detail`. Los códigos son los de `ApiError` en src/core/types.ts:
-- invalid, closed, too_soon, too_far, slot_taken, not_found, not_allowed, limit_reached.
--
-- Estas funciones las llama SOLO el servidor (clave de servicio): el cliente nunca las ejecuta directo.
-- ════════════════════════════════════════════════════════════════════════════════════════════

-- ───────────── Ventana de trabajo de un barbero en una fecha ─────────────
-- Devuelve 0 filas si no atiende ese día, o 1 fila con la hora de apertura y cierre (minutos desde la medianoche).
-- Orden de las reglas:
--   1. Un cierre (closures) que cubra el día, de toda la barbería o de ese barbero → no atiende (gana siempre).
--   2. Un día abierto a propósito (day_openings): el del barbero pisa al de toda la barbería. Con horario propio
--      abre en ese rango aunque el día de la semana esté cerrado; sin horario, vale el habitual.
--   3. Un feriado sin día abierto → no atiende (cerrado por defecto hasta que el dueño lo abre).
--   4. Si no, el horario semanal del barbero.
create function public.barber_day_window(p_barber uuid, p_date date)
returns table (open_min integer, close_min integer)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_tenant uuid; v_country text; v_weekly record; v_opening record; v_has_opening boolean;
begin
  select b.tenant_id, t.country into v_tenant, v_country
    from public.barbers b join public.tenants t on t.id = b.tenant_id
   where b.id = p_barber and b.active;
  if not found then return; end if;

  if exists (
    select 1 from public.closures c
     where c.tenant_id = v_tenant and p_date between c.starts_on and c.ends_on
       and (c.barber_id is null or c.barber_id = p_barber)
  ) then return; end if;

  select h.open_min, h.close_min into v_weekly
    from public.barber_hours h
   where h.barber_id = p_barber and h.weekday = extract(dow from p_date)::int and h.is_open;

  select o.open_min, o.close_min into v_opening
    from public.day_openings o
   where o.tenant_id = v_tenant and o.date = p_date and (o.barber_id = p_barber or o.barber_id is null)
   order by o.barber_id nulls last
   limit 1;
  v_has_opening := found;

  if v_has_opening then
    if v_opening.open_min is not null then
      return query select v_opening.open_min::integer, v_opening.close_min::integer;
    elsif v_weekly.open_min is not null then
      return query select v_weekly.open_min::integer, v_weekly.close_min::integer;
    end if;
    return;
  end if;

  if exists (select 1 from public.holidays hd where hd.country = v_country and hd.date = p_date) then return; end if;

  if v_weekly.open_min is not null then
    return query select v_weekly.open_min::integer, v_weekly.close_min::integer;
  end if;
end $$;

-- ───────────── Duración total de los servicios elegidos ─────────────
-- Todos tienen que existir, estar activos y ser de esa barbería; si no, 'invalid'.
create function public.services_minutes(p_tenant uuid, p_service_ids uuid[])
returns integer
language plpgsql stable security definer set search_path = '' as $$
declare v_found integer; v_minutes integer; v_wanted integer;
begin
  if p_service_ids is null or cardinality(p_service_ids) = 0 then
    raise exception 'invalid' using detail = 'Falta elegir al menos un servicio.';
  end if;
  select count(distinct x) into v_wanted from unnest(p_service_ids) x;
  select count(*), coalesce(sum(s.minutes), 0) into v_found, v_minutes
    from public.services s
   where s.tenant_id = p_tenant and s.id = any (p_service_ids) and s.active and s.deleted_at is null;
  if v_found <> v_wanted then
    raise exception 'invalid' using detail = 'Algún servicio no existe o no está disponible.';
  end if;
  return v_minutes;
end $$;

-- ───────────── Horario del local en una fecha ─────────────
-- Del primer barbero activo que abre al último que cierra. 0 filas si ese día no atiende nadie.
create function public.shop_day_window(p_tenant uuid, p_date date)
returns table (open_min integer, close_min integer)
language sql stable security definer set search_path = '' as $$
  select min(w.open_min), max(w.close_min)
    from public.barbers b cross join lateral public.barber_day_window(b.id, p_date) w
   where b.tenant_id = p_tenant and b.active
  having count(*) > 0
$$;

-- ───────────── Validar un horario pedido y elegir candidatos ─────────────
-- La usan reservar, el mostrador y reprogramar. Lanza el error que corresponda (en el mismo orden que la
-- maqueta) y, si el pedido es válido, devuelve los barberos que podrían tomarlo, en el orden en que se prueban:
--   - barbero elegido: solo él;
--   - "el primero libre": el menos cargado del día (empates por el orden del dueño), o solo el orden del
--     dueño si la barbería eligió 'custom_order'.
-- NO mira solapamientos: eso lo decide la base al insertar (restricción de exclusión), probando de a uno.
--   p_exclude: al reprogramar, el turno propio no cuenta en la carga del día.
create function public.slot_candidates(
  p_tenant uuid, p_barber uuid, p_date date, p_start integer, p_len integer,
  p_channel text, p_now timestamptz default now(), p_exclude uuid default null
) returns table (barber_id uuid, cleanup integer, starts_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v_tz text; v_grid integer; v_lead integer; v_advance integer; v_cleanup integer; v_mode text;
  v_open integer; v_close integer; v_at timestamptz; v_day_from timestamptz; v_day_to timestamptz;
begin
  if p_date is null or p_start is null or p_start < 0 or p_start >= 1440 or p_len is null or p_len <= 0
     or p_channel is null or p_channel not in ('online', 'counter') then
    raise exception 'invalid' using detail = 'Los datos del horario no son válidos.';
  end if;

  select t.timezone, s.grid_minutes, s.min_lead_minutes, s.max_advance_days, s.cleanup_minutes, s.first_free_mode
    into v_tz, v_grid, v_lead, v_advance, v_cleanup, v_mode
    from public.tenants t join public.tenant_settings s on s.tenant_id = t.id
   where t.id = p_tenant and t.status in ('active', 'grace');
  if not found then
    raise exception 'closed' using detail = 'La barbería no está tomando reservas en este momento.';
  end if;

  if p_barber is not null and not exists (
    select 1 from public.barbers b where b.id = p_barber and b.tenant_id = p_tenant and b.active
  ) then
    raise exception 'invalid' using detail = 'Ese barbero no existe.';
  end if;

  if not exists (
    select 1 from public.barbers b cross join lateral public.barber_day_window(b.id, p_date) w
     where b.tenant_id = p_tenant and b.active and (p_barber is null or b.id = p_barber)
  ) then
    raise exception 'closed' using detail = 'Ese día no hay atención.';
  end if;

  if p_date > (p_now at time zone v_tz)::date + v_advance then
    raise exception 'too_far' using detail = format('Solo se puede reservar hasta %s días adelante.', v_advance);
  end if;

  v_at := (p_date + make_interval(mins => p_start)) at time zone v_tz;
  if p_channel = 'counter' and v_at <= p_now then
    raise exception 'too_soon' using detail = 'Ese horario ya pasó.';
  elsif p_channel = 'online' and v_at < p_now + make_interval(mins => v_lead) then
    raise exception 'too_soon' using detail = format(
      'Ese horario ya no se puede reservar: hace falta al menos %s minutos de anticipación.', v_lead);
  end if;

  select w.open_min, w.close_min into v_open, v_close from public.shop_day_window(p_tenant, p_date) w;
  if p_start < v_open or p_start + p_len > v_close or (p_start - v_open) % v_grid <> 0 then
    raise exception 'invalid' using detail = 'Ese horario no es válido.';
  end if;

  v_day_from := p_date::timestamp at time zone v_tz;
  v_day_to := (p_date + 1)::timestamp at time zone v_tz;

  return query
  select b.id, coalesce(b.cleanup_minutes, v_cleanup)::integer, v_at
    from public.barbers b cross join lateral public.barber_day_window(b.id, p_date) w
   where b.tenant_id = p_tenant and b.active and (p_barber is null or b.id = p_barber)
     and p_start >= w.open_min and p_start + p_len <= w.close_min
   order by
     case when v_mode = 'least_loaded' then (
       select count(*) from public.appointments a
        where a.barber_id = b.id and a.id is distinct from p_exclude
          and a.starts_at >= v_day_from and a.starts_at < v_day_to
          and a.status in ('confirmed', 'attended')
     ) else 0 end,
     b.position, b.id;
end $$;

-- ───────────── Horarios del día ─────────────
-- Devuelve todos los inicios posibles del día para esa duración, con `free` en falso los que no se pueden tomar.
-- Igual que la maqueta: la grilla sale del horario del local (primer barbero que abre → último que cierra)
-- y cada horario se marca libre si algún barbero candidato puede tomarlo.
--   p_barber           barbero elegido, o null para "el primero libre"
--   p_channel          'online' (exige la anticipación mínima) o 'counter' (mostrador: solo que no haya pasado)
--   p_exclude_appointment  al reprogramar, el turno propio no bloquea su nuevo horario, y la duración es la que
--                          tenía al reservar (los servicios pueden haber cambiado o no existir más)
--   p_now              la hora de referencia (el servidor usa la actual; las pruebas fijan una)
create function public.get_availability(
  p_tenant uuid, p_barber uuid, p_date date, p_service_ids uuid[],
  p_channel text default 'online', p_exclude_appointment uuid default null, p_now timestamptz default now()
) returns table (start_min integer, free boolean)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v_tz text; v_grid integer; v_lead integer; v_advance integer; v_cleanup integer;
  v_len integer; v_today date; v_open integer; v_close integer;
begin
  if p_channel not in ('online', 'counter') then
    raise exception 'invalid' using detail = 'Canal desconocido.';
  end if;

  select t.timezone, s.grid_minutes, s.min_lead_minutes, s.max_advance_days, s.cleanup_minutes
    into v_tz, v_grid, v_lead, v_advance, v_cleanup
    from public.tenants t join public.tenant_settings s on s.tenant_id = t.id
   where t.id = p_tenant and t.status in ('active', 'grace');
  if not found then return; end if;     -- barbería inexistente o suspendida: no se ofrece nada

  select a.total_minutes into v_len from public.appointments a
   where a.id = p_exclude_appointment and a.tenant_id = p_tenant;
  v_len := coalesce(v_len, public.services_minutes(p_tenant, p_service_ids));
  v_today := (p_now at time zone v_tz)::date;
  if p_date > v_today + v_advance then return; end if;

  select w.open_min, w.close_min into v_open, v_close from public.shop_day_window(p_tenant, p_date) w;
  if v_open is null then return; end if;

  -- Si el barbero elegido no atiende ese día, no hay nada que mostrar.
  if p_barber is not null and not exists (
    select 1 from public.barbers b cross join lateral public.barber_day_window(b.id, p_date) w
     where b.id = p_barber and b.tenant_id = p_tenant
  ) then return; end if;

  return query
  with cand as (
    select b.id as barber_id, w.open_min, w.close_min, coalesce(b.cleanup_minutes, v_cleanup)::integer as cleanup
      from public.barbers b cross join lateral public.barber_day_window(b.id, p_date) w
     where b.tenant_id = p_tenant and b.active and (p_barber is null or b.id = p_barber)
  ),
  starts as (
    select g as start_min, ((p_date + make_interval(mins => g)) at time zone v_tz) as at_ts
      from generate_series(v_open, v_close - v_len, v_grid) g
  )
  select s.start_min,
         (case when p_channel = 'counter' then s.at_ts > p_now
               else s.at_ts >= p_now + make_interval(mins => v_lead) end)
         and exists (
           select 1 from cand c
            where s.start_min >= c.open_min and s.start_min + v_len <= c.close_min
              and not exists (
                select 1 from public.appointments a
                 where a.barber_id = c.barber_id
                   and a.id is distinct from p_exclude_appointment
                   and a.status in ('confirmed', 'attended')
                   and tstzrange(a.starts_at, a.blocked_until)
                       && tstzrange(s.at_ts, s.at_ts + make_interval(mins => v_len + c.cleanup))
              )
         )
    from starts s
   order by s.start_min;
end $$;

-- ───────────── Días con atención ─────────────
-- Días entre `p_from` y `p_to` (inclusive) en que atiende el barbero elegido, o alguno si es null.
-- Se recorta a [hoy, hoy + anticipación máxima] de esa barbería.
create function public.get_open_days(
  p_tenant uuid, p_barber uuid, p_from date, p_to date, p_now timestamptz default now()
) returns table (day date)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare v_tz text; v_advance integer; v_today date; v_first date; v_last date;
begin
  if p_to < p_from or p_to - p_from > 120 then
    raise exception 'invalid' using detail = 'Rango de fechas inválido (máximo 120 días).';
  end if;
  select t.timezone, s.max_advance_days into v_tz, v_advance
    from public.tenants t join public.tenant_settings s on s.tenant_id = t.id
   where t.id = p_tenant and t.status in ('active', 'grace');
  if not found then return; end if;

  v_today := (p_now at time zone v_tz)::date;
  v_first := greatest(p_from, v_today);
  v_last := least(p_to, v_today + v_advance);
  if v_first > v_last then return; end if;

  return query
  select d::date
    from generate_series(v_first::timestamp, v_last::timestamp, interval '1 day') d
   where exists (
     select 1 from public.barbers b cross join lateral public.barber_day_window(b.id, d::date) w
      where b.tenant_id = p_tenant and b.active and (p_barber is null or b.id = p_barber)
   )
   order by 1;
end $$;

-- ───────────── Permisos: solo el servidor ─────────────
do $$
declare f text;
begin
  foreach f in array array[
    'public.barber_day_window(uuid, date)',
    'public.services_minutes(uuid, uuid[])',
    'public.shop_day_window(uuid, date)',
    'public.slot_candidates(uuid, uuid, date, integer, integer, text, timestamptz, uuid)',
    'public.get_availability(uuid, uuid, date, uuid[], text, uuid, timestamptz)',
    'public.get_open_days(uuid, uuid, date, date, timestamptz)'
  ] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
