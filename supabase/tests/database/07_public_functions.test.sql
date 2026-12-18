-- Lo único que ve alguien sin sesión: horarios ocupados, sin datos personales.
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

insert into public.tenants (id, slug, name) values
  ('aaaaaaaa-0000-0000-0000-00000000000a', 'tienda-a', 'Tienda A'),
  ('bbbbbbbb-0000-0000-0000-00000000000b', 'tienda-b', 'Tienda B');
insert into public.barbers (id, tenant_id, name) values
  ('a1000000-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-00000000000a', 'Nico'),
  ('b1000000-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-00000000000b', 'Barbero B');

create temp table base as select (date_trunc('day', now()) + interval '1 day 10 hours') as t0;
grant select on base to public;

-- Nico mañana: 10:00 confirmado (con pausa), 12:00 cancelado, 14:00 espera vigente, 16:00 espera vencida, 18:00 atendido.
insert into public.appointments (id, tenant_id, barber_id, starts_at, ends_at, blocked_until, status, hold_expires_at, total_minutes, customer_name, customer_phone, customer_whatsapp)
select ('a2000000-0000-0000-0000-00000000000' || n)::uuid, 'aaaaaaaa-0000-0000-0000-00000000000a', 'a1000000-0000-0000-0000-000000000001',
       base.t0 + make_interval(hours => h), base.t0 + make_interval(hours => h, mins => 30), base.t0 + make_interval(hours => h, mins => 45),
       st, case when st = 'pending' then hold end, 30, 'Nombre Secreto ' || n, '981123456', '595981123456'
  from base, (values
    (1, 0, 'confirmed', null::timestamptz),
    (2, 2, 'cancelled', null),
    (3, 4, 'pending', now() + interval '4 minutes'),
    (4, 6, 'pending', now() - interval '1 minute'),
    (5, 8, 'attended', null)
  ) as v(n, h, st, hold);
insert into public.appointments (tenant_id, barber_id, starts_at, ends_at, blocked_until, total_minutes, customer_name)
select 'bbbbbbbb-0000-0000-0000-00000000000b', 'b1000000-0000-0000-0000-000000000001', t0, t0 + interval '30 minutes', t0 + interval '30 minutes', 30, 'Cliente de B'
  from base;

set local role anon;

select results_eq(
  $$select * from public.public_busy_intervals(
      'aaaaaaaa-0000-0000-0000-00000000000a', (select t0 from base) - interval '1 hour', (select t0 from base) + interval '1 day')$$,
  $$select 'a1000000-0000-0000-0000-000000000001'::uuid, t0, t0 + interval '45 minutes' from base
    union all select 'a1000000-0000-0000-0000-000000000001'::uuid, t0 + interval '4 hours', t0 + interval '4 hours 45 minutes' from base
    union all select 'a1000000-0000-0000-0000-000000000001'::uuid, t0 + interval '8 hours', t0 + interval '8 hours 45 minutes' from base
    order by 2$$,
  'Devuelve solo los rangos ocupados: confirmado, espera vigente y atendido (con su pausa)');

select is(
  (select count(*)::int from public.public_busy_intervals(
      'aaaaaaaa-0000-0000-0000-00000000000a', (select t0 from base) - interval '1 hour', (select t0 from base) + interval '1 day')
    where starts_at = (select t0 from base) + interval '2 hours'),
  0, 'Un turno cancelado no aparece como ocupado');
select is(
  (select count(*)::int from public.public_busy_intervals(
      'aaaaaaaa-0000-0000-0000-00000000000a', (select t0 from base) - interval '1 hour', (select t0 from base) + interval '1 day')
    where starts_at = (select t0 from base) + interval '6 hours'),
  0, 'Una espera vencida no aparece como ocupada');
select is(
  (select proargnames from pg_proc where proname = 'public_busy_intervals'),
  array['p_tenant', 'p_from', 'p_to', 'p_barber', 'barber_id', 'starts_at', 'blocked_until'],
  'La función devuelve solo barbero y rango de tiempo: ningún nombre, teléfono ni servicio'
);
select is(
  (select count(*)::int from public.public_busy_intervals(
      'aaaaaaaa-0000-0000-0000-00000000000a', (select t0 from base) - interval '1 hour', (select t0 from base) + interval '1 day',
      'b1000000-0000-0000-0000-000000000001')),
  0, 'Pedir el barbero de otra barbería no devuelve nada');
select is(
  (select count(*)::int from public.public_busy_intervals(
      'bbbbbbbb-0000-0000-0000-00000000000b', (select t0 from base) - interval '1 hour', (select t0 from base) + interval '1 day')),
  1, 'Cada barbería ve solo sus propios horarios ocupados');
select throws_ok(
  $$select * from public.public_busy_intervals('aaaaaaaa-0000-0000-0000-00000000000a', now(), now() + interval '90 days')$$,
  'P0001', null, 'No se puede pedir un rango de más de 62 días');
select throws_ok($$select * from public.appointments$$, '42501', null, 'Sin sesión no se leen los turnos directamente');

reset role;
update public.tenants set status = 'suspended' where id = 'aaaaaaaa-0000-0000-0000-00000000000a';
set local role anon;
select is(
  (select count(*)::int from public.public_busy_intervals(
      'aaaaaaaa-0000-0000-0000-00000000000a', (select t0 from base) - interval '1 hour', (select t0 from base) + interval '1 day')),
  0, 'Barbería suspendida: no se muestra nada');

select * from finish();
rollback;
