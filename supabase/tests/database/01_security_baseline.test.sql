-- Línea base de seguridad: RLS en todo, nada expuesto por defecto, funciones bien armadas,
-- nombres (slug) de barberías y feriados cargados.
begin;
create extension if not exists pgtap with schema extensions;
select plan(17);

-- ───────────── RLS y permisos ─────────────

select is(
  (select count(*)::int from pg_tables where schemaname = 'public' and not rowsecurity),
  0,
  'Todas las tablas de public tienen RLS activada'
);

select is(
  (select count(*)::int from pg_class c
    where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p') and c.relname <> 'holidays'
      and has_table_privilege('anon', c.oid, 'select,insert,update,delete')),
  0,
  'Quien no inició sesión (anon) no tiene permisos sobre ninguna tabla, salvo los feriados'
);

select is(
  (select count(*)::int from pg_class c
    where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p')
      and has_table_privilege('authenticated', c.oid, 'truncate,references,trigger')),
  0,
  'Las cuentas con sesión no pueden truncar tablas'
);

select is(
  (select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prosecdef
      and not coalesce('search_path=""' = any (p.proconfig), false)),
  0,
  'Toda función SECURITY DEFINER fija un search_path vacío'
);

select ok(not has_function_privilege('anon', 'public.has_permission(uuid, text)', 'execute'),
  'anon no puede ejecutar has_permission');
select ok(has_function_privilege('anon', 'public.public_busy_intervals(uuid, timestamptz, timestamptz, uuid)', 'execute'),
  'anon sí puede pedir los horarios ocupados (rangos sin datos personales)');
select ok(not has_function_privilege('anon', 'public.create_booking(uuid, uuid, date, integer, uuid[], text, text, text, text)', 'execute'),
  'Nadie reserva directo contra la base: solo el servidor (create_booking)');

-- ───────────── Nombres (slug) de barberías ─────────────

select lives_ok(
  $$insert into public.tenants (slug, name) values ('mi-barberia-2', 'Prueba')$$,
  'Un nombre válido se acepta');
select throws_ok(
  $$insert into public.tenants (slug, name) values ('admin', 'X')$$,
  'P0001', null, 'Un nombre reservado (admin) se rechaza');
select throws_ok(
  $$insert into public.tenants (slug, name) values ('ab', 'X')$$,
  '23514', null, 'Menos de 3 caracteres se rechaza');
select throws_ok(
  $$insert into public.tenants (slug, name) values ('Mayuscula', 'X')$$,
  '23514', null, 'Mayúsculas se rechazan');
select throws_ok(
  $$insert into public.tenants (slug, name) values ('-empieza-mal', 'X')$$,
  '23514', null, 'No puede empezar con guion');
select throws_ok(
  $$update public.tenants set slug = 'otro-nombre' where slug = 'mi-barberia-2'$$,
  'P0001', null, 'El slug es definitivo: no se puede cambiar');
select is(
  (select business_name from public.tenant_settings where tenant_id = (select id from public.tenants where slug = 'mi-barberia-2')),
  'Prueba',
  'Al crear una barbería se crea sola su configuración');

-- ───────────── Feriados de Paraguay 2027 ─────────────

select is((select count(*)::int from public.holidays where country = 'PY' and date between '2027-01-01' and '2027-12-31'),
  13, 'Están los 13 feriados de 2027');
select is((select name from public.holidays where country = 'PY' and date = '2027-03-26'),
  'Viernes Santo', 'El 26 de marzo de 2027 es Viernes Santo');
select is((select count(*)::int from public.platform_settings where default_grace_days = 2),
  1, 'Los días de gracia por defecto son 2');

select * from finish();
rollback;
