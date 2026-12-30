-- Reservar, cancelar, reprogramar y eliminar (cliente con enlace y panel).
-- Sin "en espera": el horario se toma recién al confirmar la reserva (create_booking).
-- Estas funciones usan la hora real: las fechas se calculan desde hoy (zona UTC en la barbería de prueba)
-- y los barberos atienden todo el día para que las pruebas no dependan de la hora en que se corren.
begin;
create extension if not exists pgtap with schema extensions;
create schema tests;
create function tests.login(p_uid uuid, p_aal text default 'aal1') returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', p_aal)::text, true);
  set local role authenticated;
end $$;

select plan(64);

-- ───────────── Datos ─────────────
insert into auth.users (id, email) values
  ('a0000000-0000-0000-0000-000000000001', 'owner-a@test.local'),
  ('a0000000-0000-0000-0000-000000000002', 'nico@test.local'),
  ('b0000000-0000-0000-0000-000000000001', 'owner-b@test.local');
insert into public.tenants (id, slug, name, timezone) values
  ('aaaaaaaa-0000-0000-0000-00000000000a', 'tienda-a', 'Tienda A', 'UTC'),
  ('bbbbbbbb-0000-0000-0000-00000000000b', 'tienda-b', 'Tienda B', 'UTC');
insert into public.tenant_modules (tenant_id, module_code) values ('aaaaaaaa-0000-0000-0000-00000000000a', 'cash');
insert into public.barbers (id, tenant_id, name, position) values
  ('a1000000-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-00000000000a', 'Nico', 0),
  ('a1000000-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-00000000000a', 'Leo', 1),
  ('a1000000-0000-0000-0000-000000000003', 'aaaaaaaa-0000-0000-0000-00000000000a', 'Ana', 2),
  ('b1000000-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-00000000000b', 'Bob', 0);
insert into public.barber_hours (barber_id, tenant_id, weekday, is_open, open_min, close_min)
select b.id, b.tenant_id, d, true, 0, 1440
  from public.barbers b, generate_series(0, 6) d
 where b.tenant_id in ('aaaaaaaa-0000-0000-0000-00000000000a', 'bbbbbbbb-0000-0000-0000-00000000000b');
insert into public.memberships (user_id, tenant_id, role_code, barber_id) values
  ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-00000000000a', 'owner', null),
  ('a0000000-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-00000000000a', 'barber', 'a1000000-0000-0000-0000-000000000001'),
  ('b0000000-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-00000000000b', 'owner', null);
insert into public.services (id, tenant_id, name, minutes, price) values
  ('a5000000-0000-0000-0000-000000000030', 'aaaaaaaa-0000-0000-0000-00000000000a', 'Corte', 30, 50000),
  ('a5000000-0000-0000-0000-000000000015', 'aaaaaaaa-0000-0000-0000-00000000000a', 'Barba', 15, 30000),
  ('b5000000-0000-0000-0000-000000000030', 'bbbbbbbb-0000-0000-0000-00000000000b', 'Corte B', 30, 40000);
-- Ana no atiende en los días de las pruebas de "el primero libre" (hoy+3 y hoy+4); toda la barbería cierra hoy+5.
insert into public.closures (tenant_id, barber_id, kind, starts_on, ends_on) values
  ('aaaaaaaa-0000-0000-0000-00000000000a', 'a1000000-0000-0000-0000-000000000003', 'vacation',
   (now() at time zone 'UTC')::date + 3, (now() at time zone 'UTC')::date + 4),
  ('aaaaaaaa-0000-0000-0000-00000000000a', null, 'other',
   (now() at time zone 'UTC')::date + 5, (now() at time zone 'UTC')::date + 5);

-- Los feriados se abren a propósito: si no, las pruebas fallarían cuando alguna de sus fechas cae en uno.
insert into public.day_openings (tenant_id, date)
select t.id, (now() at time zone 'UTC')::date + n
  from public.tenants t, generate_series(-2, 62) n
 where t.id in ('aaaaaaaa-0000-0000-0000-00000000000a', 'bbbbbbbb-0000-0000-0000-00000000000b');

-- ───────────── Atajos ─────────────
create function pg_temp.h(p text) returns text language sql as $$ select encode(sha256(convert_to(p, 'UTF8')), 'hex') $$;
create function pg_temp.d(n integer) returns date language sql as $$ select (now() at time zone 'UTC')::date + n $$;
-- Próximo inicio de grilla (cada 15 min) después de ahora: siempre a menos de 45 minutos.
create function pg_temp.q() returns timestamptz language sql as $$
  select date_trunc('hour', now()) + (floor(extract(minute from now()) / 15) + 1) * interval '15 minutes'
$$;
create function pg_temp.q_date() returns date language sql as $$ select (pg_temp.q() at time zone 'UTC')::date $$;
create function pg_temp.q_min() returns integer language sql as $$
  select (extract(epoch from (pg_temp.q() at time zone 'UTC')::time) / 60)::integer
$$;
-- Un teléfono distinto en cada reserva (salvo que la prueba indique uno), para no chocar con el límite.
create sequence pg_temp.tel start 1;
-- Reserva online en la Tienda A. Devuelve el barbero que tomó el turno.
create function pg_temp.book(p_barber uuid, p_day integer, p_start integer, p_code text,
  p_wa text default null, p_name text default 'Juan') returns uuid language plpgsql as $$
declare v_wa text := coalesce(p_wa, '5959' || lpad(nextval('pg_temp.tel')::text, 8, '0'));
begin
  return (select barber_id from public.create_booking('aaaaaaaa-0000-0000-0000-00000000000a', p_barber, pg_temp.d(p_day), p_start,
    array['a5000000-0000-0000-0000-000000000030'::uuid], pg_temp.h(p_code), p_name, right(v_wa, 9), v_wa));
end $$;
create function pg_temp.appt(p_code text) returns public.appointments language sql as $$
  select * from public.appointments where code_hash = pg_temp.h(p_code)
$$;
create function pg_temp.pub(p_code text) returns public.public_appointment_view language sql as $$
  select * from public.get_appointment_by_code('aaaaaaaa-0000-0000-0000-00000000000a', pg_temp.h(p_code))
$$;
create function pg_temp.resched(p_code text, p_barber uuid, p_day integer, p_start integer) returns integer language sql as $$
  select start_min from public.reschedule_by_code('aaaaaaaa-0000-0000-0000-00000000000a', pg_temp.h(p_code), p_barber, pg_temp.d(p_day), p_start)
$$;

-- ═════════════ 1. Reservar (el horario se toma al confirmar) ═════════════
select is(pg_temp.book('a1000000-0000-0000-0000-000000000001', 3, 600, 'c1', '595981000001', '  Juan    Pérez '),
  'a1000000-0000-0000-0000-000000000001'::uuid, 'Se reserva con Nico');
select results_eq($$select status, source, total_minutes, total_price, customer_name, customer_phone, customer_whatsapp from pg_temp.appt('c1')$$,
  $$values ('confirmed'::text, 'online'::text, 30, 50000::bigint, 'Juan Pérez'::text, '981000001'::text, '595981000001'::text)$$,
  'Queda confirmado con la duración y el precio que calcula la base, y los datos limpios');
select results_eq($$select name, price, minutes from public.appointment_lines where appointment_id = (pg_temp.appt('c1')).id$$,
  $$values ('Corte'::text, 50000::bigint, 30)$$, 'Se guarda una copia del servicio');
select throws_ok($$select pg_temp.book('a1000000-0000-0000-0000-000000000001', 3, 600, 'c2')$$,
  'P0001', 'slot_taken', 'Otro cliente no puede tomar el mismo horario');
select throws_ok($$select pg_temp.book('a1000000-0000-0000-0000-000000000001', 3, 615, 'c2')$$,
  'P0001', 'slot_taken', 'Ni uno que se pise (10:15 dentro de 10:00–10:30)');
select is(pg_temp.book(null, 3, 600, 'c3', '595981000001'),
  'a1000000-0000-0000-0000-000000000002'::uuid, '"El primero libre" pasa al siguiente barbero (Leo)');
select throws_ok($$select pg_temp.book(null, 3, 600, 'c4')$$, 'P0001', 'slot_taken', 'Si están todos ocupados: horario ocupado');
select throws_ok($$select pg_temp.book('a1000000-0000-0000-0000-000000000002', 3, 660, 'c1')$$,
  '23505', null, 'Un código de enlace repetido se rechaza (cada turno tiene el suyo)');

-- Validaciones
select throws_ok($$select * from public.create_booking('aaaaaaaa-0000-0000-0000-00000000000a', null, pg_temp.d(3), 900,
  array['a5000000-0000-0000-0000-000000000030'::uuid], 'no-es-un-hash', 'Juan', '981000009', '595981000009')$$,
  'P0001', 'invalid', 'Código mal formado: se rechaza');
select throws_ok($$select pg_temp.book('a1000000-0000-0000-0000-000000000001', 3, 607, 'v1')$$,
  'P0001', 'invalid', 'Un horario fuera de la grilla se rechaza');
select throws_ok($$select * from public.create_booking('aaaaaaaa-0000-0000-0000-00000000000a', 'a1000000-0000-0000-0000-000000000001',
  pg_temp.q_date(), pg_temp.q_min(), array['a5000000-0000-0000-0000-000000000030'::uuid], pg_temp.h('v2'), 'Juan', '981000009', '595981000009')$$,
  'P0001', 'too_soon', 'Online: sin los 45 minutos de anticipación se rechaza');
select throws_ok($$select pg_temp.book('a1000000-0000-0000-0000-000000000001', 31, 600, 'v3')$$,
  'P0001', 'too_far', 'Más allá de la anticipación máxima se rechaza');
select throws_ok($$select pg_temp.book('a1000000-0000-0000-0000-000000000001', 5, 600, 'v4')$$,
  'P0001', 'closed', 'Un día de cierre se rechaza');
select throws_ok($$select * from public.create_booking('aaaaaaaa-0000-0000-0000-00000000000a', null, pg_temp.d(3), 900,
  array['b5000000-0000-0000-0000-000000000030'::uuid], pg_temp.h('v5'), 'Juan', '981000009', '595981000009')$$,
  'P0001', 'invalid', 'Un servicio de otra barbería se rechaza');
select throws_ok($$select pg_temp.book('b1000000-0000-0000-0000-000000000001', 3, 900, 'v6')$$,
  'P0001', 'invalid', 'Un barbero de otra barbería se rechaza');
select throws_ok($$select * from public.create_booking('aaaaaaaa-0000-0000-0000-00000000000a', null, pg_temp.d(3), 900,
  array['a5000000-0000-0000-0000-000000000030'::uuid], pg_temp.h('v7'), 'Juan', '12', '59512')$$,
  'P0001', 'invalid', 'Un teléfono inválido se rechaza');
select throws_ok($$select pg_temp.book(null, 3, 900, 'v8', null, '   ')$$, 'P0001', 'invalid', 'Sin nombre se rechaza');
select is((select count(*)::int from public.appointments where tenant_id = 'aaaaaaaa-0000-0000-0000-00000000000a'
   and code_hash in (pg_temp.h('c2'), pg_temp.h('c4'), pg_temp.h('v1'), pg_temp.h('v3'), pg_temp.h('v8'))), 0,
  'Una reserva rechazada no deja nada guardado');

-- "El primero libre": el menos cargado del día, o el orden del dueño
insert into public.appointments (tenant_id, barber_id, starts_at, ends_at, blocked_until, total_minutes, customer_name) values
  ('aaaaaaaa-0000-0000-0000-00000000000a', 'a1000000-0000-0000-0000-000000000001', pg_temp.d(4) + time '10:00', pg_temp.d(4) + time '10:30', pg_temp.d(4) + time '10:30', 30, 'X'),
  ('aaaaaaaa-0000-0000-0000-00000000000a', 'a1000000-0000-0000-0000-000000000001', pg_temp.d(4) + time '11:00', pg_temp.d(4) + time '11:30', pg_temp.d(4) + time '11:30', 30, 'Y');
select is(pg_temp.book(null, 4, 900, 'l1'), 'a1000000-0000-0000-0000-000000000002'::uuid,
  'Por defecto le toca al menos cargado (Leo, no Nico que tiene 2)');
update public.tenant_settings set first_free_mode = 'custom_order' where tenant_id = 'aaaaaaaa-0000-0000-0000-00000000000a';
select is(pg_temp.book(null, 4, 960, 'l2'), 'a1000000-0000-0000-0000-000000000001'::uuid,
  'Con el orden del dueño le toca el primero de la lista (Nico)');

-- Máximo 2 turnos activos por teléfono (en cada barbería). c1 y c3 son de 595981000001.
select throws_ok($$select pg_temp.book('a1000000-0000-0000-0000-000000000001', 3, 900, 'c5', '595981000001')$$,
  'P0001', 'limit_reached', 'Un tercer turno activo con el mismo teléfono se rechaza');
select lives_ok($$select * from public.cancel_by_code('aaaaaaaa-0000-0000-0000-00000000000a', pg_temp.h('c1'))$$, 'El cliente cancela uno');
select lives_ok($$select pg_temp.book('a1000000-0000-0000-0000-000000000001', 3, 900, 'c5', '595981000001')$$,
  'y un turno cancelado ya no cuenta para el límite');
update public.appointments set status = 'attended' where code_hash = pg_temp.h('c3');
select lives_ok($$select pg_temp.book('a1000000-0000-0000-0000-000000000001', 3, 1020, 'c6', '595981000001')$$,
  'Un turno atendido tampoco cuenta');
update public.appointments set status = 'confirmed' where code_hash = pg_temp.h('c3');
select is((select status from public.create_booking('bbbbbbbb-0000-0000-0000-00000000000b', null, pg_temp.d(3), 600,
    array['b5000000-0000-0000-0000-000000000030'::uuid], pg_temp.h('b1'), 'Juan', '981000001', '595981000001')),
  'confirmed', 'El límite es por barbería: en otra barbería el mismo teléfono puede reservar');

-- ═════════════ 2. El enlace: ver, cancelar y reprogramar ═════════════
select results_eq($$select barber_name, date, start_min, total_price, jsonb_array_length(lines), can_cancel, can_reschedule from pg_temp.pub('c3')$$,
  $$values ('Leo'::text, pg_temp.d(3), 600, 50000::bigint, 1, true, true)$$, 'La página del enlace muestra barbero, día, hora, servicios y botones');
select is(pg_temp.pub('no-existe'), null, 'Un código desconocido no muestra nada');
select is((pg_temp.pub('c1')).status, 'cancelled', 'Un turno cancelado se sigue viendo, como cancelado');
select throws_ok($$select * from public.cancel_by_code('aaaaaaaa-0000-0000-0000-00000000000a', pg_temp.h('c1'))$$,
  'P0001', 'not_allowed', 'No se cancela dos veces');
select throws_ok($$select * from public.cancel_by_code('aaaaaaaa-0000-0000-0000-00000000000a', pg_temp.h('no-existe'))$$,
  'P0001', 'not_found', 'Cancelar un código desconocido: no encontrado');
select lives_ok($$select pg_temp.book('a1000000-0000-0000-0000-000000000001', 3, 615, 'c10')$$, 'Al cancelar, el horario queda libre enseguida');

-- Turnos cerca de la hora actual (cargados directo)
insert into public.appointments (tenant_id, barber_id, starts_at, ends_at, blocked_until, total_minutes, customer_name, code_hash, created_at) values
  ('aaaaaaaa-0000-0000-0000-00000000000a', 'a1000000-0000-0000-0000-000000000003', now() + interval '30 minutes', now() + interval '60 minutes',
   now() + interval '60 minutes', 30, 'Falta poco', pg_temp.h('n1'), now() - interval '1 hour'),
  ('aaaaaaaa-0000-0000-0000-00000000000a', 'a1000000-0000-0000-0000-000000000002', now() + interval '46 minutes', now() + interval '76 minutes',
   now() + interval '76 minutes', 30, 'Recién reservado', pg_temp.h('n2'), now() - interval '5 minutes'),
  ('aaaaaaaa-0000-0000-0000-00000000000a', 'a1000000-0000-0000-0000-000000000003', now() + interval '2 hours', now() + interval '150 minutes',
   now() + interval '150 minutes', 30, 'Con tiempo', pg_temp.h('n3'), now() - interval '1 hour');
select throws_ok($$select * from public.cancel_by_code('aaaaaaaa-0000-0000-0000-00000000000a', pg_temp.h('n1'))$$,
  'P0001', 'not_allowed', 'Falta menos de 1 hora: ya no se cancela desde el enlace');
select is((select status from public.cancel_by_code('aaaaaaaa-0000-0000-0000-00000000000a', pg_temp.h('n2'))), 'cancelled',
  'Pero dentro de los 10 minutos de haber reservado, sí');
select throws_ok($$select pg_temp.resched('n1', null, 3, 600)$$, 'P0001', 'not_allowed', 'Falta menos de 1 hora: tampoco se reprograma');
select throws_ok($$select * from public.reschedule_by_code('aaaaaaaa-0000-0000-0000-00000000000a', pg_temp.h('n3'),
  'a1000000-0000-0000-0000-000000000003', pg_temp.q_date(), pg_temp.q_min())$$,
  'P0001', 'too_soon', 'El horario nuevo también exige la anticipación mínima');

-- Reprogramar: atómico y con tope de 2
select is(pg_temp.resched('c3', 'a1000000-0000-0000-0000-000000000002', 3, 660), 660, 'Se reprograma a otro horario');
select results_eq($$select reschedule_count, code_hash = pg_temp.h('c3') from pg_temp.appt('c3')$$,
  $$values (1::smallint, true)$$, 'Cuenta 1 reprogramación y el enlace sigue siendo el mismo');
select lives_ok($$select pg_temp.book('a1000000-0000-0000-0000-000000000002', 3, 600, 'r1')$$, 'El horario viejo queda libre');
select pg_temp.book('a1000000-0000-0000-0000-000000000002', 3, 720, 'r2');
select throws_ok($$select pg_temp.resched('c3', 'a1000000-0000-0000-0000-000000000002', 3, 720)$$,
  'P0001', 'slot_taken', 'Si el horario nuevo está ocupado: se rechaza');
select results_eq($$select (starts_at at time zone 'UTC')::time, reschedule_count from pg_temp.appt('c3')$$,
  $$values (time '11:00', 1::smallint)$$, 'y el turno conserva el suyo');
select is(pg_temp.resched('c3', 'a1000000-0000-0000-0000-000000000002', 3, 675), 675,
  'Moverse 15 minutos sobre su propio horario se puede (no se bloquea a sí mismo)');
select throws_ok($$select pg_temp.resched('c3', 'a1000000-0000-0000-0000-000000000002', 3, 840)$$,
  'P0001', 'not_allowed', 'Una tercera, no (máximo 2)');

-- ═════════════ 3. Panel ═════════════
insert into public.appointments (id, tenant_id, barber_id, starts_at, ends_at, blocked_until, status, total_minutes, customer_name) values
  ('a2000000-0000-0000-0000-0000000000aa', 'aaaaaaaa-0000-0000-0000-00000000000a', 'a1000000-0000-0000-0000-000000000003',
   now() - interval '1 day', now() - interval '1 day' + interval '30 minutes', now() - interval '1 day' + interval '30 minutes', 'confirmed', 30, 'Ayer'),
  ('a2000000-0000-0000-0000-0000000000ab', 'aaaaaaaa-0000-0000-0000-00000000000a', 'a1000000-0000-0000-0000-000000000003',
   now() - interval '2 days', now() - interval '2 days' + interval '30 minutes', now() - interval '2 days' + interval '30 minutes', 'cancelled', 30, 'Cancelado viejo'),
  ('a2000000-0000-0000-0000-0000000000ac', 'aaaaaaaa-0000-0000-0000-00000000000a', 'a1000000-0000-0000-0000-000000000002',
   now() + interval '3 days', now() + interval '3 days 30 minutes', now() + interval '3 days 30 minutes', 'confirmed', 30, 'Con venta');
-- "Con venta": se cobró (pasa a atendido) y después quedó cancelado: tiene un movimiento de caja vinculado.
insert into public.cash_movements (tenant_id, type, amount, method, barber_id, concept, appointment_id)
  values ('aaaaaaaa-0000-0000-0000-00000000000a', 'sale', 50000, 'cash', 'a1000000-0000-0000-0000-000000000002', 'Corte', 'a2000000-0000-0000-0000-0000000000ac');
update public.appointments set status = 'cancelled' where id = 'a2000000-0000-0000-0000-0000000000ac';

select tests.login('a0000000-0000-0000-0000-000000000002');   -- barbero
select throws_ok($$select * from public.create_counter_appointment('aaaaaaaa-0000-0000-0000-00000000000a', null,
  (now() at time zone 'UTC')::date + 3, 1140, array['a5000000-0000-0000-0000-000000000030'::uuid], 'Mostrador')$$,
  'P0001', 'not_allowed', 'El barbero no carga turnos de mostrador');
select throws_ok($$select * from public.cancel_appointment('a2000000-0000-0000-0000-0000000000aa')$$,
  'P0001', 'not_found', 'El barbero no cancela turnos desde el panel');
select throws_ok($$select public.delete_appointment('a2000000-0000-0000-0000-0000000000ab')$$,
  'P0001', 'not_found', 'El barbero no elimina turnos');

reset role;
select tests.login('b0000000-0000-0000-0000-000000000001');   -- dueño de otra barbería
select throws_ok($$select * from public.cancel_appointment('a2000000-0000-0000-0000-0000000000aa')$$,
  'P0001', 'not_found', 'El dueño de otra barbería no puede tocar (ni ver) el turno');
select throws_ok($$select public.delete_appointment('a2000000-0000-0000-0000-0000000000ab')$$,
  'P0001', 'not_found', 'ni eliminarlo');

reset role;
select tests.login('a0000000-0000-0000-0000-000000000001');   -- dueño
select results_eq($$select status, source, customer_phone from public.create_counter_appointment('aaaaaaaa-0000-0000-0000-00000000000a',
  'a1000000-0000-0000-0000-000000000001', (now() at time zone 'UTC')::date + 3, 1140,
  array['a5000000-0000-0000-0000-000000000030'::uuid, 'a5000000-0000-0000-0000-000000000015'::uuid], 'Mostrador')$$,
  $$values ('confirmed'::text, 'counter'::text, ''::text)$$, 'El dueño carga un turno de mostrador, confirmado y sin teléfono');
select lives_ok($$select * from public.create_counter_appointment('aaaaaaaa-0000-0000-0000-00000000000a',
  'a1000000-0000-0000-0000-000000000002', ((date_trunc('hour', now()) + (floor(extract(minute from now()) / 15) + 1) * interval '15 minutes') at time zone 'UTC')::date,
  (extract(epoch from ((date_trunc('hour', now()) + (floor(extract(minute from now()) / 15) + 1) * interval '15 minutes') at time zone 'UTC')::time) / 60)::integer,
  array['a5000000-0000-0000-0000-000000000015'::uuid], 'Pasó por la puerta')$$,
  'En el mostrador no hace falta la anticipación mínima');
select throws_ok($$select * from public.create_counter_appointment('aaaaaaaa-0000-0000-0000-00000000000a', null,
  (now() at time zone 'UTC')::date - 1, 600, array['a5000000-0000-0000-0000-000000000030'::uuid], 'Tarde')$$,
  'P0001', 'too_soon', 'No se cargan turnos de mostrador en el pasado');
select throws_ok($$select * from public.create_counter_appointment('aaaaaaaa-0000-0000-0000-00000000000a', null,
  (now() at time zone 'UTC')::date + 3, 1200, array['a5000000-0000-0000-0000-000000000030'::uuid], 'Pepe', '981000009', '')$$,
  'P0001', 'invalid', 'Teléfono incompleto se rechaza');
select throws_ok($$select public.delete_appointment((select id from public.appointments where customer_name = 'Con tiempo'))$$,
  'P0001', 'not_allowed', 'Un turno confirmado no se elimina: primero hay que cancelarlo');
select is((select status from public.cancel_appointment((select id from public.appointments where customer_name = 'Con tiempo'))),
  'cancelled', 'El dueño cancela un turno');
select lives_ok($$select public.delete_appointment((select id from public.appointments where customer_name = 'Con tiempo'))$$,
  'y recién cancelado lo puede eliminar');
select lives_ok($$select public.delete_appointment('a2000000-0000-0000-0000-0000000000ab')$$,
  'Un cancelado de un día pasado también se elimina');
select throws_ok($$select public.delete_appointment('a2000000-0000-0000-0000-0000000000ac')$$,
  'P0001', 'not_allowed', 'Un turno con movimientos de caja no se elimina (la caja no pierde historia)');
select throws_ok($$select * from public.cancel_appointment('a2000000-0000-0000-0000-0000000000aa')$$,
  'P0001', 'not_allowed', 'Un turno que ya pasó no se cancela: se marca "no se presentó"');
select results_eq($$select (starts_at at time zone 'UTC')::time, reschedule_count from public.reschedule_appointment(
  (select id from public.appointments where customer_name = 'Mostrador'), null, (now() at time zone 'UTC')::date + 3, 1170)$$,
  $$values (time '19:30', 0::smallint)$$, 'El dueño reprograma sin gastar las reprogramaciones del cliente');

reset role;
select is((select count(*)::int from public.appointments where customer_name in ('Con tiempo', 'Cancelado viejo')), 0,
  'Los turnos eliminados ya no están');
select is((select count(*)::int from public.appointment_lines l
            left join public.appointments a on a.id = l.appointment_id where a.id is null), 0,
  'y no quedan servicios sueltos de turnos eliminados');
select is((select created_by from public.appointments where customer_name = 'Mostrador'),
  'a0000000-0000-0000-0000-000000000001'::uuid, 'El turno de mostrador guarda quién lo cargó');

-- ═════════════ 4. Seguridad ═════════════
select ok(not has_function_privilege('anon', 'public.create_booking(uuid, uuid, date, integer, uuid[], text, text, text, text)', 'execute')
      and not has_function_privilege('authenticated', 'public.create_booking(uuid, uuid, date, integer, uuid[], text, text, text, text)', 'execute')
      and not has_function_privilege('authenticated', 'public.cancel_by_code(uuid, text)', 'execute'),
  'Las funciones del cliente solo las llama el servidor');
select ok(has_function_privilege('authenticated', 'public.delete_appointment(uuid)', 'execute')
      and not has_function_privilege('anon', 'public.delete_appointment(uuid)', 'execute')
      and not has_function_privilege('anon', 'public.create_counter_appointment(uuid, uuid, date, integer, uuid[], text, text, text)', 'execute'),
  'Las del panel, solo con sesión');
select ok(not exists (select 1 from public.appointments where status not in ('confirmed', 'attended', 'no_show', 'cancelled')),
  'No existe el estado "en espera"');

select * from finish();
rollback;
