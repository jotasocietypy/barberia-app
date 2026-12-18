-- Roles y permisos: cada rol hace solo lo que le toca. Incluye la prueba de escalabilidad:
-- el rol "cajero" se agrega SOLO con inserts en `roles` y `role_permissions`, sin tocar el esquema.
begin;
create extension if not exists pgtap with schema extensions;
create schema tests;
create function tests.login(p_uid uuid, p_aal text default 'aal1') returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', p_aal)::text, true);
  set local role authenticated;
end $$;

select plan(41);

-- ───────────── Datos ─────────────
-- Barbería A (con módulo de caja): dueño, Nico, Leo. Barbería B (sin módulo de caja): dueño.
insert into auth.users (id, email) values
  ('a0000000-0000-0000-0000-000000000001', 'owner-a@test.local'),
  ('a0000000-0000-0000-0000-000000000002', 'nico@test.local'),
  ('a0000000-0000-0000-0000-000000000003', 'leo@test.local'),
  ('a0000000-0000-0000-0000-000000000004', 'cajero@test.local'),
  ('b0000000-0000-0000-0000-000000000001', 'owner-b@test.local'),
  ('c0000000-0000-0000-0000-000000000001', 'admin1@test.local'),
  ('c0000000-0000-0000-0000-000000000002', 'admin2@test.local'),
  ('c0000000-0000-0000-0000-000000000003', 'admin3@test.local');
insert into public.tenants (id, slug, name) values
  ('aaaaaaaa-0000-0000-0000-00000000000a', 'tienda-a', 'Tienda A'),
  ('bbbbbbbb-0000-0000-0000-00000000000b', 'tienda-b', 'Tienda B');
insert into public.tenant_modules (tenant_id, module_code) values ('aaaaaaaa-0000-0000-0000-00000000000a', 'cash');
insert into public.barbers (id, tenant_id, name) values
  ('a1000000-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-00000000000a', 'Nico'),
  ('a1000000-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-00000000000a', 'Leo');
insert into public.memberships (user_id, tenant_id, role_code, barber_id) values
  ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-00000000000a', 'owner', null),
  ('a0000000-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-00000000000a', 'barber', 'a1000000-0000-0000-0000-000000000001'),
  ('a0000000-0000-0000-0000-000000000003', 'aaaaaaaa-0000-0000-0000-00000000000a', 'barber', 'a1000000-0000-0000-0000-000000000002'),
  ('b0000000-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-00000000000b', 'owner', null);
insert into public.services (id, tenant_id, name, minutes, price) values
  ('a5000000-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-00000000000a', 'Corte', 30, 50000);
insert into public.appointments (id, tenant_id, barber_id, starts_at, ends_at, blocked_until, total_minutes, customer_name) values
  ('a2000000-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-00000000000a', 'a1000000-0000-0000-0000-000000000001',
   now() + interval '1 day', now() + interval '1 day 30 minutes', now() + interval '1 day 30 minutes', 30, 'Cliente de Nico'),
  ('a2000000-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-00000000000a', 'a1000000-0000-0000-0000-000000000002',
   now() + interval '1 day', now() + interval '1 day 30 minutes', now() + interval '1 day 30 minutes', 30, 'Cliente de Leo');
insert into public.cash_movements (id, tenant_id, type, amount, method, barber_id, concept) values
  ('a3000000-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-00000000000a', 'sale', 50000, 'cash', 'a1000000-0000-0000-0000-000000000001', 'Venta de Nico'),
  ('a3000000-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-00000000000a', 'sale', 60000, 'cash', 'a1000000-0000-0000-0000-000000000002', 'Venta de Leo'),
  ('a3000000-0000-0000-0000-000000000003', 'aaaaaaaa-0000-0000-0000-00000000000a', 'advance', 100000, 'cash', 'a1000000-0000-0000-0000-000000000002', 'Adelanto de Leo'),
  ('a3000000-0000-0000-0000-000000000004', 'aaaaaaaa-0000-0000-0000-00000000000a', 'expense', 25000, 'cash', null, 'Gasto del local');
-- La barbería B no tiene el módulo de caja, pero tiene un movimiento guardado (por ejemplo, de cuando lo tuvo).
insert into public.cash_movements (tenant_id, type, amount, method, concept)
  values ('bbbbbbbb-0000-0000-0000-00000000000b', 'expense', 1000, 'cash', 'Gasto de B');

-- ───────────── ESCALABILIDAD: un rol nuevo (cajero) solo con inserts ─────────────
insert into public.roles (code, name, description) values ('cashier', 'Cajero', 'Cobra y ve la caja');
insert into public.role_permissions (role_code, permission_code) values
  ('cashier', 'agenda.view_all'), ('cashier', 'cash.view_all'), ('cashier', 'cash.charge'), ('cashier', 'cash.void');
insert into public.memberships (user_id, tenant_id, role_code) values
  ('a0000000-0000-0000-0000-000000000004', 'aaaaaaaa-0000-0000-0000-00000000000a', 'cashier');

-- ───────────── BARBERO (Nico) ─────────────
select tests.login('a0000000-0000-0000-0000-000000000002');

select is((select count(*)::int from public.appointments), 1, 'Barbero: ve solo SU agenda');
select is((select customer_name from public.appointments), 'Cliente de Nico', 'Barbero: y es la suya');
select is((select count(*)::int from public.cash_movements), 1, 'Barbero: ve solo su propia caja (no la de Leo ni los gastos del local)');
select is((select count(*)::int from public.memberships), 1, 'Barbero: ve solo su propia cuenta');
select ok(public.has_permission('aaaaaaaa-0000-0000-0000-00000000000a', 'agenda.view_own'), 'Barbero: tiene agenda.view_own');
select ok(not public.has_permission('aaaaaaaa-0000-0000-0000-00000000000a', 'catalog.manage'), 'Barbero: no tiene catalog.manage');

select lives_ok(
  $$update public.appointments set status = 'attended' where id = 'a2000000-0000-0000-0000-000000000001'$$,
  'Barbero: puede marcar atendido un turno suyo');
select is((select status from public.appointments where id = 'a2000000-0000-0000-0000-000000000001'), 'attended', 'Barbero: quedó atendido');
select is((select attended_at is not null from public.appointments where id = 'a2000000-0000-0000-0000-000000000001'), true, 'Barbero: se guardó la hora en que se atendió');
select is_empty(
  $$update public.appointments set status = 'attended' where id = 'a2000000-0000-0000-0000-000000000002' returning 1$$,
  'Barbero: NO puede marcar el turno de otro barbero');
select throws_ok(
  $$update public.appointments set status = 'cancelled' where id = 'a2000000-0000-0000-0000-000000000001'$$,
  '42501', null, 'Barbero: no puede cancelar turnos (eso pasa por el servidor)');
select throws_ok(
  $$update public.appointments set customer_name = 'X' where id = 'a2000000-0000-0000-0000-000000000001'$$,
  '42501', null, 'Barbero: solo puede cambiar el estado del turno, nada más');
select is_empty(
  $$update public.services set price = 1 returning 1$$, 'Barbero: no puede editar servicios');
select throws_ok(
  $$insert into public.closures (tenant_id, starts_on, ends_on) values ('aaaaaaaa-0000-0000-0000-00000000000a', current_date, current_date)$$,
  '42501', null, 'Barbero: no puede crear cierres');
select is_empty(
  $$update public.tenant_settings set tagline = 'x' returning 1$$, 'Barbero: no puede editar la configuración');
select throws_ok(
  $$insert into public.cash_movements (tenant_id, type, amount, method) values ('aaaaaaaa-0000-0000-0000-00000000000a', 'expense', 1, 'cash')$$,
  '42501', null, 'Barbero: no puede registrar cobros ni gastos');
select is_empty(
  $$update public.cash_movements set voided_at = now() returning 1$$, 'Barbero: no puede anular movimientos');

-- ───────────── DUEÑO (A) ─────────────
reset role;
select tests.login('a0000000-0000-0000-0000-000000000001');

select is((select count(*)::int from public.appointments), 2, 'Dueño: ve la agenda de todos');
select is((select count(*)::int from public.cash_movements), 4, 'Dueño: ve toda la caja');
select is((select count(*)::int from public.memberships), 4, 'Dueño: ve todas las cuentas de su barbería');
select lives_ok(
  $$update public.services set price = 55000 where id = 'a5000000-0000-0000-0000-000000000001'$$, 'Dueño: edita servicios');
select lives_ok(
  $$insert into public.closures (tenant_id, kind, starts_on, ends_on, reason) values ('aaaaaaaa-0000-0000-0000-00000000000a', 'vacation', current_date, current_date + 3, 'Vacaciones')$$,
  'Dueño: crea cierres');
select lives_ok(
  $$update public.cash_movements set voided_at = now(), void_reason = 'Error de carga' where id = 'a3000000-0000-0000-0000-000000000004'$$,
  'Dueño: anula un movimiento de caja');
select is((select voided_by from public.cash_movements where id = 'a3000000-0000-0000-0000-000000000004'),
  'a0000000-0000-0000-0000-000000000001'::uuid, 'Dueño: queda registrado quién lo anuló');

-- ───────────── CAJERO (rol agregado solo con datos) ─────────────
reset role;
select tests.login('a0000000-0000-0000-0000-000000000004');

select is((select count(*)::int from public.cash_movements), 4, 'Cajero: ve toda la caja');
select is((select count(*)::int from public.appointments), 2, 'Cajero: ve la agenda de todos');
select lives_ok(
  $$insert into public.cash_movements (tenant_id, type, amount, method, barber_id, concept)
    values ('aaaaaaaa-0000-0000-0000-00000000000a', 'sale', 70000, 'card', 'a1000000-0000-0000-0000-000000000002', 'Venta cargada por el cajero')$$,
  'Cajero: puede registrar ventas');
select is_empty($$update public.services set price = 1 returning 1$$, 'Cajero: no puede editar servicios');
select is_empty(
  $$update public.appointments set status = 'attended' where id = 'a2000000-0000-0000-0000-000000000002' returning 1$$,
  'Cajero: no puede marcar atendido (no tiene ese permiso)');

-- ───────────── MÓDULOS: sin caja contratada, la caja no existe para esa barbería ─────────────
reset role;
select tests.login('b0000000-0000-0000-0000-000000000001');

select is((select count(*)::int from public.cash_movements), 0, 'Sin módulo de caja: el dueño no ve movimientos aunque existan');
select throws_ok(
  $$insert into public.cash_movements (tenant_id, type, amount, method) values ('bbbbbbbb-0000-0000-0000-00000000000b', 'expense', 1, 'cash')$$,
  '42501', null, 'Sin módulo de caja: no puede registrar movimientos');
select ok(not public.has_permission('bbbbbbbb-0000-0000-0000-00000000000b', 'cash.charge'), 'Sin módulo de caja: el permiso de caja no vale');
select ok(public.has_permission('bbbbbbbb-0000-0000-0000-00000000000b', 'catalog.manage'), 'Sin módulo de caja: el resto de los permisos sigue funcionando');

-- ───────────── PAGO: barbería suspendida ─────────────
reset role;
update public.tenants set status = 'suspended' where id = 'aaaaaaaa-0000-0000-0000-00000000000a';
select tests.login('a0000000-0000-0000-0000-000000000001');

select is((select count(*)::int from public.tenants), 1, 'Suspendida: el dueño sigue viendo su barbería (para el aviso de pago)');
select is((select count(*)::int from public.services), 0, 'Suspendida: no ve los datos');
select throws_ok(
  $$insert into public.services (tenant_id, name, minutes, price) values ('aaaaaaaa-0000-0000-0000-00000000000a', 'Nuevo', 30, 1)$$,
  '42501', null, 'Suspendida: no puede editar');

reset role;
update public.tenants set status = 'grace' where id = 'aaaaaaaa-0000-0000-0000-00000000000a';
select tests.login('a0000000-0000-0000-0000-000000000001');
select is((select count(*)::int from public.services), 1, 'En gracia: todo funciona');

-- ───────────── Cuenta desactivada ─────────────
reset role;
update public.memberships set active = false where user_id = 'a0000000-0000-0000-0000-000000000002';
select tests.login('a0000000-0000-0000-0000-000000000002');
select is((select count(*)::int from public.appointments), 0, 'Cuenta desactivada: no ve nada');

-- ───────────── Reglas de cuentas ─────────────
reset role;
select throws_ok(
  $$update public.memberships set active = false where user_id = 'b0000000-0000-0000-0000-000000000001'$$,
  'P0001', null, 'No se puede desactivar al último dueño');
select throws_ok(
  $$delete from public.memberships where user_id = 'b0000000-0000-0000-0000-000000000001'$$,
  'P0001', null, 'No se puede borrar al último dueño');
select throws_ok(
  $$insert into public.memberships (user_id, tenant_id, role_code) values ('c0000000-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-00000000000a', 'barber')$$,
  'P0001', null, 'Un barbero necesita un barbero vinculado');

select * from finish();
rollback;
