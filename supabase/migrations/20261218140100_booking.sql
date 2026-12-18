-- ════════════════════════════════════════════════════════════════════════════════════════════
-- Paso 3 · Back · 2/N · Reservar, confirmar, cancelar y reprogramar
--
-- Todo lo que tiene que ser atómico vive acá, en funciones de la base: cada llamada es una transacción,
-- así que validar y guardar no se pueden intercalar con otra reserva. La garantía final contra dos turnos
-- encimados sigue siendo la restricción de exclusión `appointments_no_overlap`: estas funciones prueban
-- barbero por barbero y, si la base rechaza uno (sqlstate 23P01), pasan al siguiente.
--
-- Cliente (sin login, siempre a través del servidor con la clave de servicio):
--   create_booking     con horario, servicios, nombre y teléfono. NO se aparta nada antes (decisión del paso 3):
--                      el horario queda libre para todos hasta que alguien confirma; gana el primero que confirma
--                      y a los demás les llega 'slot_taken'.
--   get_appointment_by_code / cancel_by_code / reschedule_by_code   desde el enlace /turno/<código>.
--
-- El código del enlace lo genera el servidor (aleatorio, largo); a la base solo llega su hash sha-256 en hex.
--
-- Panel (con la sesión de la persona; cada función comprueba el permiso con has_permission):
--   create_counter_appointment, cancel_appointment, reschedule_appointment, delete_appointment (solo cancelados).
--
-- Errores: `raise exception '<código>' using detail = '<texto para mostrar>'` (ver 20261218140000_availability).
-- ════════════════════════════════════════════════════════════════════════════════════════════

-- ───────────── Permisos nuevos (datos, como cualquier rol) ─────────────
-- Reprogramar desde el panel es un permiso propio (el dueño lo tiene; un rol futuro puede tenerlo o no).
-- Eliminar es aparte de cancelar: solo turnos ya cancelados, y no se puede deshacer.
insert into public.permissions (code, description, module_code) values
  ('appointments.reschedule', 'Reprogramar turnos desde el panel', null),
  ('appointments.delete', 'Eliminar turnos cancelados', null);
insert into public.role_permissions (role_code, permission_code) values
  ('owner', 'appointments.reschedule'), ('owner', 'appointments.delete');

-- ───────────── Vista pública de un turno ─────────────
-- Lo que puede ver quien tiene el enlace: sin teléfono ni datos de otros. Calcula si se puede cancelar o
-- reprogramar con las reglas de la plataforma (tenant_settings), para que la página muestre o no los botones.
create type public.public_appointment_view as (
  appointment_id uuid, tenant_id uuid, barber_id uuid, barber_name text,
  date date, start_min integer, total_minutes integer, total_price bigint,
  customer_name text, status text, reschedule_count integer,
  is_past boolean, minutes_left integer, can_cancel boolean, can_reschedule boolean,
  lines jsonb
);

create function public.public_appointment(p_id uuid, p_now timestamptz default now())
returns setof public.public_appointment_view
language sql stable security definer set search_path = '' as $$
  select a.id, a.tenant_id, a.barber_id, b.name,
         (a.starts_at at time zone t.timezone)::date,
         (extract(epoch from (a.starts_at at time zone t.timezone)::time) / 60)::integer,
         a.total_minutes, a.total_price, a.customer_name, a.status, a.reschedule_count::integer,
         a.ends_at <= p_now,
         floor(extract(epoch from a.starts_at - p_now) / 60)::integer,
         a.status = 'confirmed' and a.ends_at > p_now and (
           a.starts_at - p_now >= make_interval(mins => s.cancel_lead_minutes)
           or p_now - a.created_at <= make_interval(mins => s.cancel_grace_minutes)
         ),
         a.status = 'confirmed'
           and a.starts_at - p_now >= make_interval(mins => s.cancel_lead_minutes)
           and a.reschedule_count < s.max_reschedules,
         coalesce((
           select jsonb_agg(jsonb_build_object('serviceId', l.service_id, 'name', l.name, 'price', l.price, 'minutes', l.minutes)
                            order by l.position)
             from public.appointment_lines l where l.appointment_id = a.id
         ), '[]'::jsonb)
    from public.appointments a
    join public.barbers b on b.id = a.barber_id
    join public.tenants t on t.id = a.tenant_id
    join public.tenant_settings s on s.tenant_id = a.tenant_id
   where a.id = p_id
$$;

-- ───────────── Crear un turno (online o mostrador) ─────────────
-- Interna. Valida el horario, prueba los candidatos en orden y guarda el turno con la copia de sus servicios.
create function public.place_new_appointment(
  p_tenant uuid, p_barber uuid, p_date date, p_start integer, p_service_ids uuid[], p_channel text,
  p_customer_name text default '', p_customer_phone text default '', p_customer_whatsapp text default '',
  p_code_hash text default null, p_created_by uuid default null
) returns uuid
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_len integer; v_price bigint; v_id uuid; c record;
begin
  v_len := public.services_minutes(p_tenant, p_service_ids);
  select coalesce(sum(s.price), 0) into v_price
    from public.services s where s.tenant_id = p_tenant and s.id = any (p_service_ids);

  for c in select * from public.slot_candidates(p_tenant, p_barber, p_date, p_start, v_len, p_channel) loop
    begin
      insert into public.appointments (
        tenant_id, barber_id, starts_at, ends_at, blocked_until, status, source,
        total_price, total_minutes, customer_name, customer_phone, customer_whatsapp, code_hash, created_by
      ) values (
        p_tenant, c.barber_id, c.starts_at, c.starts_at + make_interval(mins => v_len),
        c.starts_at + make_interval(mins => v_len + c.cleanup), 'confirmed', p_channel,
        v_price, v_len, p_customer_name, p_customer_phone, p_customer_whatsapp, p_code_hash, p_created_by
      ) returning id into v_id;

      insert into public.appointment_lines (appointment_id, tenant_id, service_id, name, price, minutes, position)
      select v_id, p_tenant, s.id, s.name, s.price, s.minutes, (row_number() over (order by array_position(p_service_ids, s.id)) - 1)::smallint
        from public.services s where s.tenant_id = p_tenant and s.id = any (p_service_ids);
      return v_id;
    exception when exclusion_violation then
      null;   -- ese barbero ya está ocupado: probar el siguiente
    end;
  end loop;

  raise exception 'slot_taken' using detail = 'Ese horario ya no está disponible.';
end $$;

-- ───────────── Mover un turno existente (reprogramar) ─────────────
-- Interna. Atómico: el turno se actualiza en una sola fila, así que si el horario nuevo está ocupado
-- la base lo rechaza y el turno conserva el suyo. Mantiene los mismos servicios (misma duración).
create function public.move_appointment(p_id uuid, p_barber uuid, p_date date, p_start integer, p_channel text, p_count boolean)
returns uuid
language plpgsql volatile security definer set search_path = '' as $$
declare a record; c record;
begin
  select * into a from public.appointments where id = p_id;
  for c in select * from public.slot_candidates(a.tenant_id, p_barber, p_date, p_start, a.total_minutes, p_channel, now(), a.id) loop
    begin
      update public.appointments
         set barber_id = c.barber_id,
             starts_at = c.starts_at,
             ends_at = c.starts_at + make_interval(mins => a.total_minutes),
             blocked_until = c.starts_at + make_interval(mins => a.total_minutes + c.cleanup),
             reschedule_count = reschedule_count + case when p_count then 1 else 0 end,
             rescheduled_at = now()
       where id = p_id;
      return c.barber_id;
    exception when exclusion_violation then
      null;
    end;
  end loop;
  raise exception 'slot_taken' using detail = 'Ese horario ya no está disponible.';
end $$;

-- ───────────── Validaciones de datos del cliente ─────────────
-- El servidor ya normaliza (solo dígitos, con código de país); acá se controla de nuevo porque es la última barrera.
create function public.clean_customer_name(p_name text) returns text
language plpgsql immutable set search_path = '' as $$
declare v text := left(regexp_replace(trim(coalesce(p_name, '')), '\s+', ' ', 'g'), 80);
begin
  if v = '' then raise exception 'invalid' using detail = 'Poné tu nombre.'; end if;
  return v;
end $$;

create function public.check_code_hash(p_code_hash text) returns void
language plpgsql immutable set search_path = '' as $$
begin
  if p_code_hash is null or p_code_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'invalid' using detail = 'El código del turno no es válido.';
  end if;
end $$;

-- ═════════════════════════════ CLIENTE (solo el servidor) ═════════════════════════════

-- 1. Reservar. Se valida todo y se toma el horario en la misma transacción.
--    Máximo de turnos activos por teléfono (por barbería): confirmados que todavía no terminaron. Un candado por
--    teléfono evita que dos reservas simultáneas con el mismo número se salteen el límite.
create function public.create_booking(
  p_tenant uuid, p_barber uuid, p_date date, p_start integer, p_service_ids uuid[],
  p_code_hash text, p_customer_name text, p_customer_phone text, p_customer_whatsapp text
) returns setof public.public_appointment_view
language plpgsql volatile security definer set search_path = '' as $$
declare v_name text; v_max integer; v_active integer; v_id uuid;
begin
  perform public.check_code_hash(p_code_hash);
  v_name := public.clean_customer_name(p_customer_name);
  if p_customer_phone is null or p_customer_phone !~ '^[0-9]{7,13}$'
     or p_customer_whatsapp is null or p_customer_whatsapp !~ '^[0-9]{8,15}$' then
    raise exception 'invalid' using detail = 'Poné un número de teléfono válido.';
  end if;

  select s.max_active_per_phone into v_max
    from public.tenants t join public.tenant_settings s on s.tenant_id = t.id
   where t.id = p_tenant and t.status in ('active', 'grace');
  if not found then
    raise exception 'closed' using detail = 'La barbería no está tomando reservas en este momento.';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_tenant::text || '/' || p_customer_whatsapp, 0));
  select count(*) into v_active from public.appointments x
   where x.tenant_id = p_tenant and x.customer_whatsapp = p_customer_whatsapp
     and x.status = 'confirmed' and x.ends_at > now();
  if v_active >= v_max then
    raise exception 'limit_reached' using detail = format(
      'Ya tenés %s turnos activos con este número. Esperá a que pase alguno o cancelalo.', v_max);
  end if;

  v_id := public.place_new_appointment(p_tenant, p_barber, p_date, p_start, p_service_ids, 'online',
    v_name, p_customer_phone, p_customer_whatsapp, p_code_hash, null);
  return query select * from public.public_appointment(v_id);
end $$;

-- 2. Página del enlace.
create function public.get_appointment_by_code(p_tenant uuid, p_code_hash text, p_now timestamptz default now())
returns setof public.public_appointment_view
language sql stable security definer set search_path = '' as $$
  select p.* from public.appointments a
   cross join lateral public.public_appointment(a.id, p_now) p
   where a.tenant_id = p_tenant and a.code_hash = p_code_hash
$$;

-- Busca y bloquea el turno del enlace; error si no existe.
create function public.lock_by_code(p_tenant uuid, p_code_hash text) returns uuid
language plpgsql volatile security definer set search_path = '' as $$
declare v_id uuid;
begin
  perform public.check_code_hash(p_code_hash);
  select a.id into v_id from public.appointments a
   where a.tenant_id = p_tenant and a.code_hash = p_code_hash
   for update;
  if not found then
    raise exception 'not_found' using detail = 'No encontramos este turno.';
  end if;
  return v_id;
end $$;

-- 3. Cancelar con el enlace: hasta 1 hora antes, o en los 10 minutos siguientes a haber reservado.
create function public.cancel_by_code(p_tenant uuid, p_code_hash text)
returns setof public.public_appointment_view
language plpgsql volatile security definer set search_path = '' as $$
declare v_id uuid;
begin
  v_id := public.lock_by_code(p_tenant, p_code_hash);
  if not (select p.can_cancel from public.public_appointment(v_id) p) then
    raise exception 'not_allowed' using detail = 'Ya no se puede cancelar desde acá. Escribile a la barbería y te ayudan.';
  end if;
  update public.appointments set status = 'cancelled' where id = v_id;
  return query select * from public.public_appointment(v_id);
end $$;

-- 4. Reprogramar con el enlace: hasta 1 hora antes del turno original, máximo 2 veces, reglas online.
create function public.reschedule_by_code(p_tenant uuid, p_code_hash text, p_barber uuid, p_date date, p_start integer)
returns setof public.public_appointment_view
language plpgsql volatile security definer set search_path = '' as $$
declare v_id uuid;
begin
  v_id := public.lock_by_code(p_tenant, p_code_hash);
  if not (select p.can_reschedule from public.public_appointment(v_id) p) then
    raise exception 'not_allowed' using detail = 'Ya no se puede reprogramar desde acá. Escribile a la barbería y te ayudan.';
  end if;
  perform public.move_appointment(v_id, p_barber, p_date, p_start, 'online', true);
  return query select * from public.public_appointment(v_id);
end $$;

-- ═════════════════════════════ PANEL (con la sesión de la persona) ═════════════════════════════

create function public.require_permission(p_tenant uuid, p_permission text) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if p_tenant is null or not public.has_permission(p_tenant, p_permission) then
    raise exception 'not_allowed' using detail = 'No tenés permiso para hacer esto.';
  end if;
end $$;

-- Turno de mostrador: sin anticipación mínima (solo que no haya empezado), nunca en el pasado,
-- confirmado directo y sin límite por teléfono (lo carga la barbería). El teléfono es opcional.
create function public.create_counter_appointment(
  p_tenant uuid, p_barber uuid, p_date date, p_start integer, p_service_ids uuid[],
  p_customer_name text, p_customer_phone text default '', p_customer_whatsapp text default ''
) returns setof public.appointments
language plpgsql volatile security definer set search_path = '' as $$
declare v_id uuid; v_name text;
begin
  perform public.require_permission(p_tenant, 'appointments.create_counter');
  v_name := public.clean_customer_name(p_customer_name);
  p_customer_phone := coalesce(p_customer_phone, '');
  p_customer_whatsapp := coalesce(p_customer_whatsapp, '');
  if p_customer_phone !~ '^([0-9]{7,13})?$' or p_customer_whatsapp !~ '^([0-9]{8,15})?$'
     or (p_customer_phone = '') <> (p_customer_whatsapp = '') then
    raise exception 'invalid' using detail = 'Poné un número válido o dejalo vacío.';
  end if;
  v_id := public.place_new_appointment(p_tenant, p_barber, p_date, p_start, p_service_ids, 'counter',
    v_name, p_customer_phone, p_customer_whatsapp, null, (select auth.uid()));
  return query select * from public.appointments where id = v_id;
end $$;

-- Busca y bloquea un turno del panel; comprueba el permiso en SU barbería y que no haya empezado.
create function public.lock_for_panel(p_id uuid, p_permission text, p_status text default 'confirmed') returns uuid
language plpgsql volatile security definer set search_path = '' as $$
declare a record;
begin
  select x.id, x.tenant_id, x.status, x.starts_at into a from public.appointments x where x.id = p_id for update;
  -- Sin permiso, el turno "no existe": no se revela si es de otra barbería.
  if not found or not public.has_permission(a.tenant_id, p_permission) then
    raise exception 'not_found' using detail = 'No encontramos ese turno.';
  end if;
  if a.status <> p_status then
    raise exception 'not_allowed' using detail = case p_status
      when 'cancelled' then 'Solo se pueden eliminar turnos cancelados. Cancelalo primero.'
      else 'Solo se pueden cambiar turnos confirmados.' end;
  end if;
  -- Decisión: un turno que ya empezó o es de un día pasado es historial; si no vino, se marca "no se presentó".
  -- (Eliminar un turno cancelado sí se puede en cualquier fecha: ya no ocupa nada.)
  if p_status = 'confirmed' and a.starts_at <= now() then
    raise exception 'not_allowed' using detail = 'Ese turno ya pasó. Si no vino, marcalo como "no se presentó".';
  end if;
  return a.id;
end $$;

create function public.cancel_appointment(p_id uuid) returns setof public.appointments
language plpgsql volatile security definer set search_path = '' as $$
declare v_id uuid;
begin
  v_id := public.lock_for_panel(p_id, 'appointments.cancel');
  update public.appointments set status = 'cancelled' where id = v_id;
  return query select * from public.appointments where id = v_id;
end $$;

-- Eliminar: solo un turno CANCELADO y no se puede deshacer (la pantalla pide confirmación antes).
-- Se borra con sus servicios. Si tuvo movimientos de caja (incluso anulados), no se borra: la caja no pierde historia.
create function public.delete_appointment(p_id uuid) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare v_id uuid;
begin
  v_id := public.lock_for_panel(p_id, 'appointments.delete', 'cancelled');
  if exists (select 1 from public.cash_movements m where m.appointment_id = v_id) then
    raise exception 'not_allowed' using detail = 'Este turno tiene movimientos de caja y no se puede eliminar.';
  end if;
  delete from public.appointments where id = v_id;
end $$;

-- Desde el panel no hay tope de reprogramaciones ni anticipación mínima (como el mostrador).
create function public.reschedule_appointment(p_id uuid, p_barber uuid, p_date date, p_start integer)
returns setof public.appointments
language plpgsql volatile security definer set search_path = '' as $$
declare v_id uuid;
begin
  v_id := public.lock_for_panel(p_id, 'appointments.reschedule');
  perform public.move_appointment(v_id, p_barber, p_date, p_start, 'counter', false);
  return query select * from public.appointments where id = v_id;
end $$;

-- ═════════════════════════════ PERMISOS ═════════════════════════════
revoke all on type public.public_appointment_view from public, anon, authenticated;
grant usage on type public.public_appointment_view to service_role;

do $$
declare f text;
begin
  -- Internas y del cliente: solo el servidor.
  foreach f in array array[
    'public.public_appointment(uuid, timestamptz)',
    'public.place_new_appointment(uuid, uuid, date, integer, uuid[], text, text, text, text, text, uuid)',
    'public.move_appointment(uuid, uuid, date, integer, text, boolean)',
    'public.clean_customer_name(text)',
    'public.check_code_hash(text)',
    'public.create_booking(uuid, uuid, date, integer, uuid[], text, text, text, text)',
    'public.get_appointment_by_code(uuid, text, timestamptz)',
    'public.lock_by_code(uuid, text)',
    'public.cancel_by_code(uuid, text)',
    'public.reschedule_by_code(uuid, text, uuid, date, integer)',
    'public.require_permission(uuid, text)',
    'public.lock_for_panel(uuid, text, text)'
  ] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;

  -- Panel: la persona con sesión (cada función comprueba su permiso).
  foreach f in array array[
    'public.create_counter_appointment(uuid, uuid, date, integer, uuid[], text, text, text)',
    'public.cancel_appointment(uuid)',
    'public.reschedule_appointment(uuid, uuid, date, integer)',
    'public.delete_appointment(uuid)'
  ] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated, service_role', f);
  end loop;
end $$;
