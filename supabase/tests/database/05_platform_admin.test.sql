-- Admins de plataforma: mínimo 2 activos, verificación en dos pasos obligatoria, modo soporte de solo lectura.
begin;
create extension if not exists pgtap with schema extensions;
create schema tests;
create function tests.login(p_uid uuid, p_aal text default 'aal1') returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', p_aal)::text, true);
  set local role authenticated;
end $$;

select plan(16);

insert into auth.users (id, email) values
  ('c0000000-0000-0000-0000-000000000001', 'admin1@test.local'),
  ('c0000000-0000-0000-0000-000000000002', 'admin2@test.local'),
  ('c0000000-0000-0000-0000-000000000003', 'admin3@test.local'),
  ('a0000000-0000-0000-0000-000000000001', 'owner-a@test.local');
insert into public.tenants (id, slug, name) values
  ('aaaaaaaa-0000-0000-0000-00000000000a', 'tienda-a', 'Tienda A'),
  ('bbbbbbbb-0000-0000-0000-00000000000b', 'tienda-b', 'Tienda B');
insert into public.memberships (user_id, tenant_id, role_code) values
  ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-00000000000a', 'owner');
insert into public.services (tenant_id, name, minutes, price) values
  ('aaaaaaaa-0000-0000-0000-00000000000a', 'Corte', 30, 50000),
  ('bbbbbbbb-0000-0000-0000-00000000000b', 'Corte', 30, 50000);
insert into public.platform_admins (user_id) values
  ('c0000000-0000-0000-0000-000000000001'),
  ('c0000000-0000-0000-0000-000000000002'),
  ('c0000000-0000-0000-0000-000000000003');

-- ───────────── Mínimo de 2 admins activos ─────────────
select lives_ok(
  $$update public.platform_admins set active = false where user_id = 'c0000000-0000-0000-0000-000000000003'$$,
  'Con 3 admins se puede desactivar uno');
select throws_ok(
  $$update public.platform_admins set active = false where user_id = 'c0000000-0000-0000-0000-000000000002'$$,
  'P0001', null, 'Con 2 activos no se puede desactivar otro');
select throws_ok(
  $$delete from public.platform_admins where user_id = 'c0000000-0000-0000-0000-000000000001'$$,
  'P0001', null, 'Con 2 activos no se puede borrar otro');

-- ───────────── Verificación en dos pasos obligatoria ─────────────
select tests.login('c0000000-0000-0000-0000-000000000001', 'aal1');
select is((select count(*)::int from public.tenants), 0, 'Admin SIN verificar el segundo paso (aal1): no ve ninguna barbería');
select is((select count(*)::int from public.services), 0, 'Admin SIN segundo paso: no ve datos');

reset role;
select tests.login('c0000000-0000-0000-0000-000000000001', 'aal2');
-- (La base local trae además los datos de prueba de Filo: se cuentan solo las barberías de esta prueba.)
select is((select count(*)::int from public.tenants where slug in ('tienda-a', 'tienda-b')), 2, 'Admin con segundo paso (aal2): ve todas las barberías');
select is((select count(*)::int from public.services where tenant_id in ('aaaaaaaa-0000-0000-0000-00000000000a', 'bbbbbbbb-0000-0000-0000-00000000000b')),
  2, 'Admin con segundo paso: puede leer los datos de cualquier barbería (soporte)');

-- ───────────── Modo soporte: solo lectura sobre los datos de la barbería ─────────────
select is_empty(
  $$update public.services set price = 1 returning 1$$,
  'Modo soporte: NO edita los datos de la barbería (la edición la hace el servidor, activada a propósito)');
select throws_ok(
  $$insert into public.services (tenant_id, name, minutes, price) values ('aaaaaaaa-0000-0000-0000-00000000000a', 'X', 30, 1)$$,
  '42501', null, 'Modo soporte: no crea datos de la barbería');

-- ───────────── Registro mínimo de ingresos ─────────────
select lives_ok(
  $$insert into public.support_sessions (admin_user_id, tenant_id) values ('c0000000-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-00000000000a')$$,
  'El admin registra su ingreso (quién y a qué barbería)');
select throws_ok(
  $$insert into public.support_sessions (admin_user_id, tenant_id) values ('c0000000-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-00000000000a')$$,
  '42501', null, 'No puede registrar un ingreso a nombre de otro admin');

-- ───────────── Lo que sí administra la plataforma ─────────────
select lives_ok(
  $$update public.tenants set status = 'grace' where id = 'aaaaaaaa-0000-0000-0000-00000000000a'$$,
  'El admin cambia el estado de pago');
select lives_ok(
  $$insert into public.tenant_modules (tenant_id, module_code) values ('aaaaaaaa-0000-0000-0000-00000000000a', 'cash')$$,
  'El admin activa módulos');
select lives_ok(
  $$update public.platform_settings set default_grace_days = 3$$,
  'El admin ajusta los días de gracia generales');

-- ───────────── Un dueño no es admin ─────────────
reset role;
select tests.login('a0000000-0000-0000-0000-000000000001', 'aal2');
select is((select count(*)::int from public.support_sessions), 0, 'Un dueño no ve el registro de soporte');
select is((select count(*)::int from public.platform_admins), 0, 'Un dueño no ve la lista de admins');

select * from finish();
rollback;
