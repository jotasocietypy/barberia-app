-- Horarios libres y días con atención: grilla, horario de cada barbero, feriados, cierres, días abiertos,
-- anticipación mínima y máxima, pausa de limpieza y estados que ocupan o liberan.
-- La barbería de prueba usa zona UTC para que las horas sean exactas (el cálculo de zona lo hace la base).
begin;
create extension if not exists pgtap with schema extensions;
select plan(47);

-- ───────────── Datos ─────────────
insert into public.tenants (id, slug, name, timezone) values
  ('aaaaaaaa-0000-0000-0000-00000000000a', 'tienda-a', 'Tienda A', 'UTC'),
  ('bbbbbbbb-0000-0000-0000-00000000000b', 'tienda-b', 'Tienda B', 'UTC');
insert into public.barbers (id, tenant_id, name, position) values
  ('a1000000-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-00000000000a', 'Nico', 0),
  ('a1000000-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-00000000000a', 'Leo', 1),
  ('b1000000-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-00000000000b', 'Bob', 0);
-- Lunes a sábado; sábado 09:00–18:00, el resto 10:00–20:00; domingo cerrado.
insert into public.barber_hours (barber_id, tenant_id, weekday, is_open, open_min, close_min)
select b.id, b.tenant_id, d, d between 1 and 6, case when d = 6 then 540 else 600 end, case when d = 6 then 1080 else 1200 end
  from public.barbers b, generate_series(0, 6) d
 where b.tenant_id in ('aaaaaaaa-0000-0000-0000-00000000000a', 'bbbbbbbb-0000-0000-0000-00000000000b');
insert into public.services (id, tenant_id, name, minutes, price, active) values
  ('a5000000-0000-0000-0000-000000000030', 'aaaaaaaa-0000-0000-0000-00000000000a', 'Corte', 30, 50000, true),
  ('a5000000-0000-0000-0000-000000000090', 'aaaaaaaa-0000-0000-0000-00000000000a', 'Largo', 90, 90000, true),
  ('a5000000-0000-0000-0000-0000000000ff', 'aaaaaaaa-0000-0000-0000-00000000000a', 'Inactivo', 30, 1, false),
  ('b5000000-0000-0000-0000-000000000030', 'bbbbbbbb-0000-0000-0000-00000000000b', 'Corte B', 30, 1, true);

-- Miércoles 2027-03-10. Nico: 10:00–11:00 confirmado, 12:00 confirmado, 13:00 atendido,
-- 14:00 cancelado, 15:00 no se presentó. Leo: 10:00–10:30 confirmado.
insert into public.appointments (id, tenant_id, barber_id, starts_at, ends_at, blocked_until, status, total_minutes, customer_name) values
  ('a2000000-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-00000000000a', 'a1000000-0000-0000-0000-000000000001',
   '2027-03-10 10:00+00', '2027-03-10 11:00+00', '2027-03-10 11:00+00', 'confirmed', 60, 'Cliente'),
  ('a2000000-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-00000000000a', 'a1000000-0000-0000-0000-000000000002',
   '2027-03-10 10:00+00', '2027-03-10 10:30+00', '2027-03-10 10:30+00', 'confirmed', 30, 'Cliente'),
  ('a2000000-0000-0000-0000-000000000003', 'aaaaaaaa-0000-0000-0000-00000000000a', 'a1000000-0000-0000-0000-000000000001',
   '2027-03-10 12:00+00', '2027-03-10 12:30+00', '2027-03-10 12:30+00', 'confirmed', 30, 'Cliente'),
  ('a2000000-0000-0000-0000-000000000004', 'aaaaaaaa-0000-0000-0000-00000000000a', 'a1000000-0000-0000-0000-000000000001',
   '2027-03-10 13:00+00', '2027-03-10 13:30+00', '2027-03-10 13:30+00', 'attended', 30, 'Cliente'),
  ('a2000000-0000-0000-0000-000000000005', 'aaaaaaaa-0000-0000-0000-00000000000a', 'a1000000-0000-0000-0000-000000000001',
   '2027-03-10 14:00+00', '2027-03-10 14:30+00', '2027-03-10 14:30+00', 'cancelled', 30, 'Cliente'),
  ('a2000000-0000-0000-0000-000000000006', 'aaaaaaaa-0000-0000-0000-00000000000a', 'a1000000-0000-0000-0000-000000000001',
   '2027-03-10 15:00+00', '2027-03-10 15:30+00', '2027-03-10 15:30+00', 'no_show', 30, 'Cliente');

-- Atajo: horarios de la Tienda A. Hora de referencia por defecto: miércoles 2027-03-03 12:00.
create function pg_temp.slots(
  p_barber uuid, p_date date, p_services uuid[], p_channel text default 'online',
  p_now timestamptz default '2027-03-03 12:00+00', p_exclude uuid default null
) returns table (start_min integer, free boolean) language sql as $$
  select * from public.get_availability('aaaaaaaa-0000-0000-0000-00000000000a', p_barber, p_date, p_services, p_channel, p_exclude, p_now)
$$;
create function pg_temp.free_at(p_barber uuid, p_date date, p_start integer, p_now timestamptz default '2027-03-03 12:00+00',
  p_channel text default 'online', p_exclude uuid default null) returns boolean language sql as $$
  select free from pg_temp.slots(p_barber, p_date, array['a5000000-0000-0000-0000-000000000030'::uuid], p_channel, p_now, p_exclude)
   where start_min = p_start
$$;
create function pg_temp.open_days(p_barber uuid, p_from date, p_to date) returns date[] language sql as $$
  select coalesce(array_agg(day order by day), '{}')
    from public.get_open_days('aaaaaaaa-0000-0000-0000-00000000000a', p_barber, p_from, p_to, '2027-03-03 12:00+00')
$$;

-- ───────────── Ventana de cada barbero ─────────────
select results_eq($$select * from public.barber_day_window('a1000000-0000-0000-0000-000000000001', '2027-03-10')$$,
  $$values (600, 1200)$$, 'Miércoles: Nico atiende de 10:00 a 20:00');
select results_eq($$select * from public.barber_day_window('a1000000-0000-0000-0000-000000000001', '2027-03-13')$$,
  $$values (540, 1080)$$, 'Sábado: de 09:00 a 18:00');
select is_empty($$select * from public.barber_day_window('a1000000-0000-0000-0000-000000000001', '2027-03-14')$$,
  'Domingo: no atiende');
select is_empty($$select * from public.barber_day_window('a1000000-0000-0000-0000-000000000001', '2027-03-25')$$,
  'Jueves Santo (feriado): cerrado por defecto');

-- ───────────── La grilla ─────────────
select is((select count(*)::int from pg_temp.slots(null, '2027-03-10', array['a5000000-0000-0000-0000-000000000030'::uuid])),
  39, 'Servicio de 30 min: 39 horarios cada 15 minutos');
select results_eq($$select min(start_min), max(start_min) from pg_temp.slots(null, '2027-03-11', array['a5000000-0000-0000-0000-000000000030'::uuid])$$,
  $$values (600, 1170)$$, 'Del primero a las 10:00 al último a las 19:30 (termina 20:00)');
select is((select max(start_min) from pg_temp.slots(null, '2027-03-11', array['a5000000-0000-0000-0000-000000000090'::uuid])),
  1110, 'Servicio de 90 min: el último empieza 18:30');
select is((select max(start_min) from pg_temp.slots(null, '2027-03-11',
  array['a5000000-0000-0000-0000-000000000030'::uuid, 'a5000000-0000-0000-0000-000000000090'::uuid])),
  1080, 'Dos servicios (30 + 90): se suman las duraciones');
select is((select bool_and(free) from pg_temp.slots(null, '2027-03-11', array['a5000000-0000-0000-0000-000000000030'::uuid])),
  true, 'Un día sin turnos: todos libres');
select is((select count(*)::int from pg_temp.slots(null, '2027-03-14', array['a5000000-0000-0000-0000-000000000030'::uuid])),
  0, 'Domingo: no hay horarios');

-- ───────────── Turnos que ocupan y que liberan ─────────────
select is((select array_agg(free order by start_min) from pg_temp.slots('a1000000-0000-0000-0000-000000000001', '2027-03-10',
  array['a5000000-0000-0000-0000-000000000030'::uuid]) where start_min between 600 and 660),
  array[false, false, false, false, true], 'Nico con turno 10:00–11:00: ocupados 10:00 a 10:45, libre 11:00');
select is((select array_agg(free order by start_min) from pg_temp.slots(null, '2027-03-10',
  array['a5000000-0000-0000-0000-000000000030'::uuid]) where start_min between 600 and 630),
  array[false, false, true], '"El primero libre": libre en cuanto algún barbero lo está (Leo a las 10:30)');
select is(pg_temp.free_at('a1000000-0000-0000-0000-000000000001', '2027-03-10', 720), false, 'Un turno confirmado ocupa el horario');
select is(pg_temp.free_at('a1000000-0000-0000-0000-000000000001', '2027-03-10', 780), false, 'Un turno atendido sigue ocupando');
select is(pg_temp.free_at('a1000000-0000-0000-0000-000000000001', '2027-03-10', 840), true, 'Un cancelado NO ocupa');
select is(pg_temp.free_at('a1000000-0000-0000-0000-000000000001', '2027-03-10', 900), true, 'Un "no se presentó" NO ocupa');
select is(pg_temp.free_at('a1000000-0000-0000-0000-000000000001', '2027-03-10', 600, p_exclude => 'a2000000-0000-0000-0000-000000000001'),
  true, 'Al reprogramar, el turno propio no bloquea su horario');

-- ───────────── Anticipación ─────────────
select is(pg_temp.free_at(null, '2027-03-11', 600, '2027-03-11 09:30+00'), false, 'Online: a las 09:30 no se puede reservar 10:00 (faltan 30 min, hacen falta 45)');
select is(pg_temp.free_at(null, '2027-03-11', 615, '2027-03-11 09:30+00'), true, 'Online: 10:15 sí (45 min justos)');
select is(pg_temp.free_at(null, '2027-03-11', 600, '2027-03-11 09:30+00', 'counter'), true, 'Mostrador: sin anticipación mínima');
select is(pg_temp.free_at(null, '2027-03-11', 600, '2027-03-11 10:00+00', 'counter'), false, 'Mostrador: un horario que ya empezó no se puede');
select results_eq($$select count(*) > 0, bool_or(free) from pg_temp.slots(null, '2027-03-02', array['a5000000-0000-0000-0000-000000000030'::uuid])$$,
  $$values (true, false)$$, 'Un día pasado se muestra, pero todo ocupado');
select is((select count(*)::int from pg_temp.slots(null, '2027-04-02', array['a5000000-0000-0000-0000-000000000030'::uuid])),
  39, 'Hasta 30 días adelante se puede reservar');
select is((select count(*)::int from pg_temp.slots(null, '2027-04-03', array['a5000000-0000-0000-0000-000000000030'::uuid])),
  0, 'A 31 días ya no');

-- ───────────── Días con atención ─────────────
select is(pg_temp.open_days(null, '2027-03-08', '2027-03-14'),
  array['2027-03-08', '2027-03-09', '2027-03-10', '2027-03-11', '2027-03-12', '2027-03-13']::date[], 'Lunes a sábado; el domingo no');
select is(pg_temp.open_days('a1000000-0000-0000-0000-000000000001', '2027-03-24', '2027-03-27'),
  array['2027-03-24', '2027-03-27']::date[], 'Jueves y Viernes Santo (feriados) no aparecen');
select is(pg_temp.open_days(null, '2027-03-01', '2027-03-05'),
  array['2027-03-03', '2027-03-04', '2027-03-05']::date[], 'No se ofrecen días anteriores a hoy');
select is(pg_temp.open_days(null, '2027-04-01', '2027-04-10'),
  array['2027-04-01', '2027-04-02']::date[], 'Ni días más allá de la anticipación máxima');
select throws_ok($$select * from public.get_open_days('aaaaaaaa-0000-0000-0000-00000000000a', null, '2027-01-01', '2027-12-31')$$,
  'P0001', 'invalid', 'Un rango de más de 120 días se rechaza');

-- ───────────── Pausa de limpieza ─────────────
select is(pg_temp.free_at('a1000000-0000-0000-0000-000000000001', '2027-03-10', 690), true, 'Sin pausa: 11:30–12:00 entra antes del turno de las 12:00');
update public.tenant_settings set cleanup_minutes = 15 where tenant_id = 'aaaaaaaa-0000-0000-0000-00000000000a';
select is(pg_temp.free_at('a1000000-0000-0000-0000-000000000001', '2027-03-10', 690), false, 'Con 15 min de pausa ya no entra');
update public.barbers set cleanup_minutes = 0 where id = 'a1000000-0000-0000-0000-000000000001';
select is(pg_temp.free_at('a1000000-0000-0000-0000-000000000001', '2027-03-10', 690), true, 'La pausa propia del barbero pisa la de la barbería');
update public.tenant_settings set cleanup_minutes = 0 where tenant_id = 'aaaaaaaa-0000-0000-0000-00000000000a';

-- ───────────── Feriados, cierres y días abiertos ─────────────
select is((select count(*)::int from pg_temp.slots(null, '2027-03-25', array['a5000000-0000-0000-0000-000000000030'::uuid])),
  0, 'Feriado: no hay horarios');
insert into public.day_openings (tenant_id, date) values ('aaaaaaaa-0000-0000-0000-00000000000a', '2027-03-25');
select is((select count(*)::int from pg_temp.slots(null, '2027-03-25', array['a5000000-0000-0000-0000-000000000030'::uuid])),
  39, 'El dueño abre el feriado: horario habitual');
insert into public.day_openings (tenant_id, barber_id, date, open_min, close_min)
  values ('aaaaaaaa-0000-0000-0000-00000000000a', 'a1000000-0000-0000-0000-000000000001', '2027-03-14', 600, 840);
select is((select count(*)::int from pg_temp.slots(null, '2027-03-14', array['a5000000-0000-0000-0000-000000000030'::uuid])),
  15, 'Domingo abierto solo para Nico de 10:00 a 14:00: 15 horarios');
select is((select count(*)::int from pg_temp.slots('a1000000-0000-0000-0000-000000000002', '2027-03-14', array['a5000000-0000-0000-0000-000000000030'::uuid])),
  0, 'Ese domingo Leo sigue sin atender');
insert into public.closures (tenant_id, barber_id, kind, starts_on, ends_on) values
  ('aaaaaaaa-0000-0000-0000-00000000000a', 'a1000000-0000-0000-0000-000000000001', 'vacation', '2027-03-16', '2027-03-16'),
  ('aaaaaaaa-0000-0000-0000-00000000000a', null, 'other', '2027-03-17', '2027-03-17');
insert into public.day_openings (tenant_id, date) values ('aaaaaaaa-0000-0000-0000-00000000000a', '2027-03-17');
select is((select count(*)::int from pg_temp.slots('a1000000-0000-0000-0000-000000000001', '2027-03-16', array['a5000000-0000-0000-0000-000000000030'::uuid])),
  0, 'Nico de vacaciones: sin horarios para él');
select is((select bool_and(free) from pg_temp.slots(null, '2027-03-16', array['a5000000-0000-0000-0000-000000000030'::uuid])),
  true, 'Ese día atiende Leo');
select is((select count(*)::int from pg_temp.slots(null, '2027-03-17', array['a5000000-0000-0000-0000-000000000030'::uuid])),
  0, 'Cierre de toda la barbería: gana aunque el día esté "abierto"');

-- ───────────── Reprogramar usa la duración guardada en el turno ─────────────
select is((select max(start_min) from pg_temp.slots('a1000000-0000-0000-0000-000000000001', '2027-03-10', array['a5000000-0000-0000-0000-0000000000ff'::uuid],
    p_exclude => 'a2000000-0000-0000-0000-000000000001')),
  1140, 'Reprogramar un turno de 60 min cuyo servicio se desactivó: el último horario es 19:00');
select is((select max(start_min) from pg_temp.slots('a1000000-0000-0000-0000-000000000001', '2027-03-10', '{}'::uuid[],
    p_exclude => 'a2000000-0000-0000-0000-000000000001')),
  1140, 'Y si el servicio ya no existe, también');

-- ───────────── Datos inválidos y aislamiento ─────────────
select is((select count(*)::int from pg_temp.slots('b1000000-0000-0000-0000-000000000001', '2027-03-10', array['a5000000-0000-0000-0000-000000000030'::uuid])),
  0, 'Un barbero de otra barbería no ofrece horarios');
select throws_ok($$select * from pg_temp.slots(null, '2027-03-10', array['b5000000-0000-0000-0000-000000000030'::uuid])$$,
  'P0001', 'invalid', 'Un servicio de otra barbería se rechaza');
select throws_ok($$select * from pg_temp.slots(null, '2027-03-10', array['a5000000-0000-0000-0000-0000000000ff'::uuid])$$,
  'P0001', 'invalid', 'Un servicio inactivo se rechaza');
select throws_ok($$select * from pg_temp.slots(null, '2027-03-10', '{}'::uuid[])$$,
  'P0001', 'invalid', 'Sin servicios se rechaza');
select ok(not has_function_privilege('anon', 'public.get_availability(uuid, uuid, date, uuid[], text, uuid, timestamptz)', 'execute')
      and not has_function_privilege('authenticated', 'public.get_availability(uuid, uuid, date, uuid[], text, uuid, timestamptz)', 'execute'),
  'Solo el servidor calcula horarios (ni anon ni sesiones directas)');

update public.tenants set status = 'suspended' where id = 'aaaaaaaa-0000-0000-0000-00000000000a';
select is((select count(*)::int from pg_temp.slots(null, '2027-03-11', array['a5000000-0000-0000-0000-000000000030'::uuid])),
  0, 'Barbería suspendida: no ofrece horarios');

select * from finish();
rollback;
