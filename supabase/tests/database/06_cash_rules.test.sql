-- Caja: los movimientos no se borran ni se editan, solo se anulan; reglas del cobro de un turno.
begin;
create extension if not exists pgtap with schema extensions;
select plan(15);

insert into public.tenants (id, slug, name) values ('aaaaaaaa-0000-0000-0000-00000000000a', 'tienda-a', 'Tienda A');
insert into public.tenant_modules (tenant_id, module_code) values ('aaaaaaaa-0000-0000-0000-00000000000a', 'cash');
insert into public.barbers (id, tenant_id, name) values
  ('a1000000-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-00000000000a', 'Nico');
insert into public.appointments (id, tenant_id, barber_id, starts_at, ends_at, blocked_until, total_minutes, customer_name, status) values
  ('a2000000-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-00000000000a', 'a1000000-0000-0000-0000-000000000001',
   now() + interval '1 hour', now() + interval '90 minutes', now() + interval '90 minutes', 30, 'Confirmado', 'confirmed'),
  ('a2000000-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-00000000000a', 'a1000000-0000-0000-0000-000000000001',
   now() + interval '3 hours', now() + interval '210 minutes', now() + interval '210 minutes', 30, 'Cancelado', 'cancelled'),
  ('a2000000-0000-0000-0000-000000000003', 'aaaaaaaa-0000-0000-0000-00000000000a', 'a1000000-0000-0000-0000-000000000001',
   now() + interval '5 hours', now() + interval '330 minutes', now() + interval '330 minutes', 30, 'No se presentó', 'no_show');

-- ───────────── Cobrar un turno ─────────────
select lives_ok(
  $$insert into public.cash_movements (id, tenant_id, type, amount, method, barber_id, appointment_id, concept)
    values ('a3000000-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-00000000000a', 'sale', 50000, 'cash',
            'a1000000-0000-0000-0000-000000000001', 'a2000000-0000-0000-0000-000000000001', 'Corte')$$,
  'Se puede cobrar un turno confirmado');
select is((select status from public.appointments where id = 'a2000000-0000-0000-0000-000000000001'), 'attended',
  'Al cobrar un turno confirmado, pasa solo a atendido');
select throws_ok(
  $$insert into public.cash_movements (tenant_id, type, amount, method, barber_id, appointment_id)
    values ('aaaaaaaa-0000-0000-0000-00000000000a', 'sale', 50000, 'cash', 'a1000000-0000-0000-0000-000000000001', 'a2000000-0000-0000-0000-000000000001')$$,
  '23505', null, 'Un turno no se puede cobrar dos veces (una sola venta vigente)');
select throws_ok(
  $$insert into public.cash_movements (tenant_id, type, amount, method, barber_id, appointment_id)
    values ('aaaaaaaa-0000-0000-0000-00000000000a', 'sale', 1, 'cash', 'a1000000-0000-0000-0000-000000000001', 'a2000000-0000-0000-0000-000000000002')$$,
  'P0001', null, 'No se cobra un turno cancelado');
select throws_ok(
  $$insert into public.cash_movements (tenant_id, type, amount, method, barber_id, appointment_id)
    values ('aaaaaaaa-0000-0000-0000-00000000000a', 'sale', 1, 'cash', 'a1000000-0000-0000-0000-000000000001', 'a2000000-0000-0000-0000-000000000003')$$,
  'P0001', null, 'No se cobra un turno que no se presentó');
select throws_ok(
  $$insert into public.cash_movements (tenant_id, type, amount, method, appointment_id)
    values ('aaaaaaaa-0000-0000-0000-00000000000a', 'expense', 1, 'cash', 'a2000000-0000-0000-0000-000000000001')$$,
  '23514', null, 'Solo las ventas se vinculan a un turno');
select throws_ok(
  $$insert into public.cash_movements (tenant_id, type, amount, method) values ('aaaaaaaa-0000-0000-0000-00000000000a', 'advance', 1, 'cash')$$,
  '23514', null, 'Un adelanto necesita barbero');
select throws_ok(
  $$insert into public.cash_movements (tenant_id, type, amount, method) values ('aaaaaaaa-0000-0000-0000-00000000000a', 'expense', 0, 'cash')$$,
  '23514', null, 'El monto tiene que ser mayor a cero');

-- ───────────── Anular, no borrar ─────────────
select throws_ok(
  $$delete from public.cash_movements$$, 'P0001', null, 'Los movimientos no se borran');
select throws_ok(
  $$update public.cash_movements set amount = 1 where id = 'a3000000-0000-0000-0000-000000000001'$$,
  'P0001', null, 'Los movimientos no se editan');
select lives_ok(
  $$update public.cash_movements set voided_at = now(), void_reason = 'Cobrado por error' where id = 'a3000000-0000-0000-0000-000000000001'$$,
  'Un movimiento se anula (queda fecha y motivo)');
select throws_ok(
  $$update public.cash_movements set void_reason = 'Otro motivo' where id = 'a3000000-0000-0000-0000-000000000001'$$,
  'P0001', null, 'Un movimiento anulado no se toca más');

-- Anulada la venta, el turno vuelve a poder cobrarse (y sigue atendido).
select is((select status from public.appointments where id = 'a2000000-0000-0000-0000-000000000001'), 'attended',
  'Anulada la venta, el turno sigue atendido');
select lives_ok(
  $$insert into public.cash_movements (tenant_id, type, amount, method, barber_id, appointment_id)
    values ('aaaaaaaa-0000-0000-0000-00000000000a', 'sale', 50000, 'transfer', 'a1000000-0000-0000-0000-000000000001', 'a2000000-0000-0000-0000-000000000001')$$,
  'Anulada la venta, se puede volver a cobrar');
select is((select count(*)::int from public.cash_movements where voided_at is null and tenant_id = 'aaaaaaaa-0000-0000-0000-00000000000a'), 1,
  'Hay una sola venta vigente; la anulada queda guardada pero no cuenta');

select * from finish();
rollback;
