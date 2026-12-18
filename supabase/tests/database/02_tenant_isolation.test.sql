-- Aislamiento entre barberías: una barbería jamás ve ni toca datos de otra.
begin;
create extension if not exists pgtap with schema extensions;
create schema tests;
create function tests.login(p_uid uuid, p_aal text default 'aal1') returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', p_aal)::text, true);
  set local role authenticated;
end $$;

select plan(18);

-- ───────────── Datos: dos barberías con todo ─────────────
insert into auth.users (id, email) values
  ('a0000000-0000-0000-0000-000000000001', 'owner-a@test.local'),
  ('b0000000-0000-0000-0000-000000000001', 'owner-b@test.local');
insert into public.tenants (id, slug, name) values
  ('aaaaaaaa-0000-0000-0000-00000000000a', 'tienda-a', 'Tienda A'),
  ('bbbbbbbb-0000-0000-0000-00000000000b', 'tienda-b', 'Tienda B');
insert into public.tenant_modules (tenant_id, module_code) values
  ('aaaaaaaa-0000-0000-0000-00000000000a', 'cash'), ('bbbbbbbb-0000-0000-0000-00000000000b', 'cash');
insert into public.memberships (user_id, tenant_id, role_code) values
  ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-00000000000a', 'owner'),
  ('b0000000-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-00000000000b', 'owner');
insert into public.barbers (id, tenant_id, name) values
  ('a1000000-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-00000000000a', 'Barbero A'),
  ('b1000000-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-00000000000b', 'Barbero B');
insert into public.categories (tenant_id, name) values
  ('aaaaaaaa-0000-0000-0000-00000000000a', 'Cat A'), ('bbbbbbbb-0000-0000-0000-00000000000b', 'Cat B');
insert into public.services (tenant_id, name, minutes, price) values
  ('aaaaaaaa-0000-0000-0000-00000000000a', 'Corte A', 30, 50000),
  ('bbbbbbbb-0000-0000-0000-00000000000b', 'Corte B', 30, 50000);
insert into public.appointments (id, tenant_id, barber_id, starts_at, ends_at, blocked_until, total_minutes, customer_name) values
  ('a2000000-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-00000000000a', 'a1000000-0000-0000-0000-000000000001',
   now() + interval '1 day', now() + interval '1 day 30 minutes', now() + interval '1 day 30 minutes', 30, 'Cliente A'),
  ('b2000000-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-00000000000b', 'b1000000-0000-0000-0000-000000000001',
   now() + interval '1 day', now() + interval '1 day 30 minutes', now() + interval '1 day 30 minutes', 30, 'Cliente B');
insert into public.cash_movements (tenant_id, type, amount, method, concept) values
  ('aaaaaaaa-0000-0000-0000-00000000000a', 'expense', 1000, 'cash', 'Gasto A'),
  ('bbbbbbbb-0000-0000-0000-00000000000b', 'expense', 2000, 'cash', 'Gasto B');

-- ───────────── El dueño de A ve solo lo de A ─────────────
select tests.login('a0000000-0000-0000-0000-000000000001');

select is((select count(*)::int from public.tenants), 1, 'Ve una sola barbería (la suya)');
select is((select count(*)::int from public.tenant_settings), 1, 'Ve una sola configuración');
select is((select count(*)::int from public.barbers), 1, 'Ve solo sus barberos');
select is((select count(*)::int from public.categories), 1, 'Ve solo sus categorías');
select is((select count(*)::int from public.services), 1, 'Ve solo sus servicios');
select is((select count(*)::int from public.appointments), 1, 'Ve solo sus turnos');
select is((select count(*)::int from public.cash_movements), 1, 'Ve solo su caja');
select is((select count(*)::int from public.memberships), 1, 'Ve solo las cuentas de su barbería');
select is((select count(*)::int from public.platform_settings), 0, 'No ve los ajustes de la plataforma');

-- No puede escribir en la otra barbería ni tocar lo que es de la plataforma.
select throws_ok(
  $$insert into public.services (tenant_id, name, minutes, price) values ('bbbbbbbb-0000-0000-0000-00000000000b', 'Intruso', 30, 1)$$,
  '42501', null, 'No puede crear servicios en otra barbería');
select is_empty(
  $$update public.tenant_settings set tagline = 'hack' where tenant_id = 'bbbbbbbb-0000-0000-0000-00000000000b' returning 1$$,
  'No puede editar la configuración de otra barbería');
select is_empty(
  $$update public.tenants set status = 'suspended' where id = 'aaaaaaaa-0000-0000-0000-00000000000a' returning 1$$,
  'No puede cambiar el estado de pago de su propia barbería');
select throws_ok(
  $$update public.tenant_settings set max_active_per_phone = 99 where tenant_id = 'aaaaaaaa-0000-0000-0000-00000000000a'$$,
  '42501', null, 'No puede cambiar los límites que fija la plataforma');
select lives_ok(
  $$update public.tenant_settings set tagline = 'Nuevo lema' where tenant_id = 'aaaaaaaa-0000-0000-0000-00000000000a'$$,
  'Sí puede editar su propia configuración');
select throws_ok(
  $$delete from public.appointments$$, '42501', null, 'Nadie borra turnos desde la API: se cancelan');

-- ───────────── Sin sesión (anon) ─────────────
reset role;
set local role anon;
select throws_ok($$select * from public.services$$, '42501', null, 'Sin sesión no se leen los servicios directamente');
select throws_ok($$select * from public.appointments$$, '42501', null, 'Sin sesión no se leen los turnos');

-- ───────────── Claves compuestas: la base impide mezclar barberías ─────────────
reset role;
select throws_ok(
  $$insert into public.appointments (tenant_id, barber_id, starts_at, ends_at, blocked_until, total_minutes, customer_name)
    values ('aaaaaaaa-0000-0000-0000-00000000000a', 'b1000000-0000-0000-0000-000000000001', now(), now() + interval '30 minutes', now() + interval '30 minutes', 30, 'X')$$,
  '23503', null, 'Un turno no puede apuntar a un barbero de otra barbería');

select * from finish();
rollback;
