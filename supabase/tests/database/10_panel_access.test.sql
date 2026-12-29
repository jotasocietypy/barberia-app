-- Acceso al panel (paso 4): rol y permisos que ve la pantalla, verificación en dos pasos, modo soporte
-- y cuentas del equipo.
begin;
create extension if not exists pgtap with schema extensions;
create schema tests;
-- Simula una sesión. Cada (cuenta, p_aal) es una sesión distinta; 'aal2' = la sesión ya pasó el código
-- de la app (Auth lo pone en el token). tests.enable_app deja la app activada (factor TOTP verificado).
create function tests.login(p_uid uuid, p_aal text default 'aal1') returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', json_build_object(
    'sub', p_uid, 'role', 'authenticated', 'session_id', md5(p_uid::text || p_aal)::uuid,
    'aal', case when p_aal = 'aal2' then 'aal2' else 'aal1' end)::text, true);
  set local role authenticated;
end $$;
create function tests.enable_app(p_uid uuid) returns void language sql as $$
  insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at, secret)
  values (gen_random_uuid(), p_uid, 'App de códigos', 'totp', 'verified', now(), now(), 'secreto-de-prueba');
$$;

select plan(98);

-- ───────────── Datos ─────────────
-- Tienda A (con caja): dueño, Nico (barbero), Leo (barbero desactivado). Tienda B (sin caja): dueño.
-- Un admin de plataforma.
insert into auth.users (id, email) values
  ('a0000000-0000-0000-0000-000000000001', 'owner-a@test.local'),
  ('a0000000-0000-0000-0000-000000000002', 'nico@test.local'),
  ('a0000000-0000-0000-0000-000000000003', 'leo@test.local'),
  ('b0000000-0000-0000-0000-000000000001', 'owner-b@test.local'),
  ('d0000000-0000-0000-0000-000000000001', 'suelto@test.local'),
  ('c0000000-0000-0000-0000-000000000001', 'admin@test.local');
insert into public.tenants (id, slug, name) values
  ('aaaaaaaa-0000-0000-0000-00000000000a', 'tienda-a', 'Tienda A'),
  ('bbbbbbbb-0000-0000-0000-00000000000b', 'tienda-b', 'Tienda B');
insert into public.tenant_modules (tenant_id, module_code) values ('aaaaaaaa-0000-0000-0000-00000000000a', 'cash');
insert into public.barbers (id, tenant_id, name) values
  ('a1000000-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-00000000000a', 'Nico'),
  ('a1000000-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-00000000000a', 'Leo'),
  ('a1000000-0000-0000-0000-000000000003', 'aaaaaaaa-0000-0000-0000-00000000000a', 'Fede');
insert into public.memberships (id, user_id, tenant_id, role_code, barber_id, active) values
  ('a9000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-00000000000a', 'owner', null, true),
  ('a9000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-00000000000a', 'barber', 'a1000000-0000-0000-0000-000000000001', true),
  ('a9000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000003', 'aaaaaaaa-0000-0000-0000-00000000000a', 'barber', 'a1000000-0000-0000-0000-000000000002', false),
  ('b9000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-00000000000b', 'owner', null, true);
insert into public.platform_admins (user_id) values ('c0000000-0000-0000-0000-000000000001');

-- ═════════════ Lo que ve la pantalla ═════════════

select tests.login('a0000000-0000-0000-0000-000000000001');
select is((select role_code from public.my_panel_access('tienda-a')), 'owner', 'Dueño: rol owner en su barbería');
select is((select role_name from public.my_panel_access('tienda-a')), 'Dueño', 'Dueño: nombre del rol para mostrar');
select is((select tenant_name from public.my_panel_access('tienda-a')), 'Tienda A', 'Dueño: nombre de la barbería');
select is((select is_support from public.my_panel_access('tienda-a')), false, 'Dueño: no es modo soporte');
select ok((select 'users.manage' = any(permissions) from public.my_panel_access('tienda-a')), 'Dueño: puede gestionar cuentas');
select ok((select 'business.manage' = any(permissions) from public.my_panel_access('tienda-a')), 'Dueño: puede editar el negocio y la configuración');
select ok((select 'appointments.delete' = any(permissions) from public.my_panel_access('tienda-a')), 'Dueño: puede eliminar turnos cancelados');
select ok((select 'cash.charge' = any(permissions) from public.my_panel_access('tienda-a')), 'Dueño con módulo de caja: puede cobrar');
select ok((select not ('agenda.view_own' = any(permissions)) from public.my_panel_access('tienda-a')), 'Dueño: ve toda la agenda, no "solo la propia"');
select is((select count(*) from public.my_panel_access('tienda-b'))::int, 0, 'Dueño de A: sin acceso al panel de B');
select is((select count(*) from public.my_panel_access('no-existe'))::int, 0, 'Barbería inexistente: sin acceso');
reset role;

select tests.login('a0000000-0000-0000-0000-000000000002');
select is((select role_code from public.my_panel_access('tienda-a')), 'barber', 'Barbero: rol barber');
select is((select barber_name from public.my_panel_access('tienda-a')), 'Nico', 'Barbero: vinculado a Nico');
select is(
  (select permissions from public.my_panel_access('tienda-a')),
  array['agenda.view_own', 'appointments.mark_attendance', 'appointments.view_phone', 'cash.view_own'],
  'Barbero: solo su agenda, marcar asistencia, ver teléfono y su caja'
);
reset role;

select tests.login('a0000000-0000-0000-0000-000000000003');
select is((select count(*) from public.my_panel_access('tienda-a'))::int, 0, 'Cuenta desactivada: sin acceso');
reset role;
select tests.login('d0000000-0000-0000-0000-000000000001');
select is((select count(*) from public.my_panel_access('tienda-a'))::int, 0, 'Cuenta sin barbería: sin acceso');
reset role;

select tests.login('b0000000-0000-0000-0000-000000000001');
select ok(
  (select not (permissions && array['cash.view_all', 'cash.charge', 'reports.view']) from public.my_panel_access('tienda-b')),
  'Sin módulo de caja: el dueño no recibe permisos de caja ni reportes'
);
select ok((select 'team.manage' = any(permissions) from public.my_panel_access('tienda-b')), 'Sin módulo de caja: el resto de los permisos sigue');
reset role;

update public.tenants set status = 'suspended' where id = 'aaaaaaaa-0000-0000-0000-00000000000a';
select tests.login('a0000000-0000-0000-0000-000000000001');
select is((select tenant_usable from public.my_panel_access('tienda-a')), false, 'Suspendida: el panel sabe que está suspendida');
select is((select cardinality(permissions) from public.my_panel_access('tienda-a')), 0, 'Suspendida: ningún permiso vale');
reset role;
update public.tenants set status = 'grace' where id = 'aaaaaaaa-0000-0000-0000-00000000000a';
select tests.login('a0000000-0000-0000-0000-000000000001');
select is((select tenant_usable from public.my_panel_access('tienda-a')), true, 'En gracia: el panel sigue funcionando');
reset role;
update public.tenants set status = 'active' where id = 'aaaaaaaa-0000-0000-0000-00000000000a';

-- ═════════════ Verificación en dos pasos (app) ═════════════
select tests.login('a0000000-0000-0000-0000-000000000002', 'aal1');
select is((select required from public.my_second_step()), false, 'Sin activarla, la cuenta no necesita código');
reset role;

-- Nico activa la app (Auth guarda el factor verificado). Su sesión con el código de la app es aal2.
select tests.enable_app('a0000000-0000-0000-0000-000000000002');
select tests.login('a0000000-0000-0000-0000-000000000002', 'aal2');
select ok(public.has_permission('aaaaaaaa-0000-0000-0000-00000000000a', 'appointments.mark_attendance'), 'Con la app activada y el código puesto: tiene sus permisos');
select ok((select count(*) from public.barbers) > 0, 'Con el código: ve los datos de su barbería');
reset role;

-- Otro ingreso con solo la contraseña (aal1): la base no le da nada.
select tests.login('a0000000-0000-0000-0000-000000000002', 'aal1');
select ok(not public.has_permission('aaaaaaaa-0000-0000-0000-00000000000a', 'appointments.mark_attendance'), 'Solo con la contraseña: sin permisos');
select is((select count(*) from public.barbers)::int, 0, 'Solo con la contraseña: no ve datos de la barbería');
select is((select required and not verified from public.my_second_step()), true, 'La pantalla sabe que falta el código de la app');
reset role;

-- ═════════════ Código por correo para cambiar el correo de ingreso ═════════════
-- El servidor (clave de servicio) crea el código y lo manda al correo nuevo; Nico lo escribe.
select set_config('tests.code', public.issue_account_code('a0000000-0000-0000-0000-000000000002', md5('a0000000-0000-0000-0000-000000000002' || 'aal2')::uuid, 'email_change', 'Nico2@test.local'), true);
select ok(current_setting('tests.code') ~ '^[0-9]{6}$', 'El código tiene 6 cifras');
select ok((select code_hash <> current_setting('tests.code') and length(code_hash) = 64 from public.account_codes
            where user_id = 'a0000000-0000-0000-0000-000000000002' order by created_at desc limit 1), 'Se guarda el hash, nunca el número');
select throws_ok($$select public.issue_account_code('a0000000-0000-0000-0000-000000000002', md5('a0000000-0000-0000-0000-000000000002' || 'aal2')::uuid, 'email_change', 'nico3@test.local')$$,
  'P0001', 'limit_reached', 'Un código por minuto como máximo');
select throws_ok($$select public.issue_account_code('a0000000-0000-0000-0000-000000000002', md5('a0000000-0000-0000-0000-000000000002' || 'aal2')::uuid, 'login')$$,
  'P0001', 'invalid', 'Ya no hay códigos de ingreso por correo (la verificación es con la app)');
select tests.login('a0000000-0000-0000-0000-000000000002', 'aal2');
select is((select status from public.verify_account_code('email_change', lpad(((current_setting('tests.code')::int + 1) % 1000000)::text, 6, '0'))),
  'wrong', 'Código equivocado: no sirve');
select is((select status || ' ' || new_email from public.verify_account_code('email_change', current_setting('tests.code'))),
  'ok nico2@test.local', 'Código correcto: devuelve el correo nuevo (en minúsculas)');
select is((select status from public.verify_account_code('email_change', current_setting('tests.code'))), 'expired', 'El código sirve una sola vez');
reset role;

-- 5 intentos y el código no sirve más (aunque después se escriba el correcto).
select set_config('tests.code2', public.issue_account_code('b0000000-0000-0000-0000-000000000001', md5('b0000000-0000-0000-0000-000000000001' || 'aal1')::uuid, 'email_change', 'dueno-b@test.local'), true);
select tests.login('b0000000-0000-0000-0000-000000000001');
select is(
  (select array_agg(s) from (select (public.verify_account_code('email_change', lpad(((current_setting('tests.code2')::int + 1) % 1000000)::text, 6, '0'))).status s
                             from generate_series(1, 5)) x),
  array['wrong', 'wrong', 'wrong', 'wrong', 'expired'], 'Al quinto intento equivocado, el código muere');
select is((select status from public.verify_account_code('email_change', current_setting('tests.code2'))), 'expired', 'Después de 5 intentos ni el correcto sirve');
reset role;
select tests.login('b0000000-0000-0000-0000-000000000001', 'otra');
select is((select status from public.verify_account_code('email_change', '123456')), 'expired', 'Un código pedido desde otra sesión no sirve');
reset role;
select ok(not has_function_privilege('authenticated', 'public.issue_account_code(uuid, uuid, text, text)', 'execute'),
  'Crear códigos: solo el servidor (si no, alguien con la sesión se saltearía el correo)');
select throws_ok($$select public.issue_account_code('a0000000-0000-0000-0000-000000000001', gen_random_uuid(), 'email_change', 'NICO@test.local')$$,
  'P0001', 'invalid', 'Cambiar el correo a uno que ya tiene cuenta: no');

-- ═════════════ Modo soporte ═════════════

-- La verificación es opcional también para los admins: sin activarla, entran con la contraseña.
select tests.login('c0000000-0000-0000-0000-000000000001', 'aal1');
select is((select role_code from public.my_panel_access('tienda-a')), 'support', 'Admin sin la app activada: entra como Soporte con la contraseña');
reset role;

-- Con la app activada, una sesión con solo la contraseña no es admin.
select tests.enable_app('c0000000-0000-0000-0000-000000000001');
select tests.login('c0000000-0000-0000-0000-000000000001', 'aal1');
select is((select count(*) from public.my_panel_access('tienda-a'))::int, 0, 'Admin con la app activada y sin el código: no entra a ningún panel');
select throws_ok($$select public.support_enter('tienda-a')$$, 'P0001', 'not_allowed', 'Admin sin el código: no puede entrar en modo soporte');
reset role;

select tests.login('c0000000-0000-0000-0000-000000000001', 'aal2');
select is((select role_code from public.my_panel_access('tienda-a')), 'support', 'Admin con el código: entra como Soporte');
select is((select is_support from public.my_panel_access('tienda-a')), true, 'Admin: la pantalla sabe que es modo soporte');
select is(
  (select permissions from public.my_panel_access('tienda-a')),
  array['agenda.view_all', 'appointments.view_phone', 'cash.view_all', 'reports.view'],
  'Soporte: por defecto solo lectura'
);
select is(
  (select permissions from public.my_panel_access('tienda-b')),
  array['agenda.view_all', 'appointments.view_phone'],
  'Soporte en una barbería sin caja: tampoco ve la caja'
);
select ok(not public.has_permission('aaaaaaaa-0000-0000-0000-00000000000a', 'business.manage'), 'Soporte en solo lectura: no puede editar');
select is((select count(*) from public.barbers where tenant_id = 'aaaaaaaa-0000-0000-0000-00000000000a')::int, 3, 'Soporte: puede leer los datos de la barbería');
with u as (update public.barbers set name = 'Cambiado' where id = 'a1000000-0000-0000-0000-000000000001' returning 1)
select is(count(*)::int, 0, 'Soporte en solo lectura: un cambio no toca ninguna fila') from u;
select throws_ok($$select public.support_set_edit('tienda-a', 30)$$, 'P0001', 'not_allowed', 'No se activa la edición sin haber entrado en modo soporte');
select isnt(public.support_enter('tienda-a'), null, 'Entrar en modo soporte');
select throws_ok($$select public.support_set_edit('tienda-a', 90)$$, 'P0001', 'invalid', 'La edición dura 60 minutos como máximo');
select isnt(public.support_set_edit('tienda-a', 30), null, 'Activar la edición por 30 minutos');
select ok(public.has_permission('aaaaaaaa-0000-0000-0000-00000000000a', 'business.manage'), 'Soporte con edición: puede editar');
with u as (update public.barbers set specialty = 'Arreglado por soporte' where id = 'a1000000-0000-0000-0000-000000000001' returning 1)
select is(count(*)::int, 1, 'Soporte con edición: la base deja modificar') from u;
select ok((select 'business.manage' = any(permissions) from public.my_panel_access('tienda-a')), 'Soporte con edición: la pantalla lo sabe');
select isnt((select support_edit_until from public.my_panel_access('tienda-a')), null, 'Soporte con edición: la pantalla sabe hasta cuándo');
select ok(not public.has_permission('bbbbbbbb-0000-0000-0000-00000000000b', 'business.manage'), 'La edición vale solo en esa barbería');
select throws_ok(
  $$select public.set_membership_active('a9000000-0000-0000-0000-000000000001', false)$$,
  'P0001', 'not_allowed', 'Ni el soporte puede dejar una barbería sin dueño activo'
);
select is(public.support_set_edit('tienda-a', 0), null, 'Terminar la edición');
select ok(not public.has_permission('aaaaaaaa-0000-0000-0000-00000000000a', 'business.manage'), 'Al terminar vuelve a solo lectura');
reset role;
select is(
  (select count(*) from public.support_sessions where admin_user_id = 'c0000000-0000-0000-0000-000000000001')::int,
  1, 'Queda registrado el ingreso en modo soporte (quién, cuándo, a qué barbería)'
);

-- ═════════════ Cuentas del equipo ═════════════

select tests.login('a0000000-0000-0000-0000-000000000001');
select is((select count(*) from public.team_accounts('aaaaaaaa-0000-0000-0000-00000000000a'))::int, 3, 'Dueño: ve las 3 cuentas de su barbería');
select is((select email from public.team_accounts('aaaaaaaa-0000-0000-0000-00000000000a') where is_me), 'owner-a@test.local', 'Dueño: su propia cuenta aparece marcada');
select ok((select pending from public.team_accounts('aaaaaaaa-0000-0000-0000-00000000000a') where email = 'leo@test.local'), 'Cuenta que nunca ingresó: figura como pendiente');
select throws_ok($$select * from public.team_accounts('bbbbbbbb-0000-0000-0000-00000000000b')$$, 'P0001', 'not_allowed', 'Dueño de A: no ve las cuentas de B');
select throws_ok($$select public.set_membership_active('a9000000-0000-0000-0000-000000000001', false)$$, 'P0001', 'not_allowed', 'Nadie se desactiva a sí mismo');
select lives_ok($$select public.set_membership_active('a9000000-0000-0000-0000-000000000003', true)$$, 'Dueño: reactiva a Leo');
select throws_ok($$select public.set_membership_active('b9000000-0000-0000-0000-000000000001', false)$$, 'P0001', 'not_found', 'Dueño de A: no toca cuentas de B');
select is((select has_mfa from public.team_accounts('aaaaaaaa-0000-0000-0000-00000000000a') where email = 'nico@test.local'), true, 'Dueño: ve que Nico tiene la app activada');
-- Nico perdió el celular: el dueño le quita la verificación (la función da la cuenta; el servidor borra el factor).
select is(public.mfa_reset_target('a9000000-0000-0000-0000-000000000002'), 'a0000000-0000-0000-0000-000000000002'::uuid, 'Dueño: puede quitarle la verificación a un barbero');
select throws_ok($$select public.mfa_reset_target('a9000000-0000-0000-0000-000000000001')$$, 'P0001', 'not_allowed', 'La propia se desactiva en Mi cuenta, no desde Equipo');
select throws_ok($$select public.mfa_reset_target('b9000000-0000-0000-0000-000000000001')$$, 'P0001', 'not_found', 'Dueño de A: no toca la verificación de cuentas de B');
reset role;

select tests.login('a0000000-0000-0000-0000-000000000002', 'aal2');
select throws_ok($$select * from public.team_accounts('aaaaaaaa-0000-0000-0000-00000000000a')$$, 'P0001', 'not_allowed', 'Barbero: no ve las cuentas');
select throws_ok($$select public.set_membership_active('a9000000-0000-0000-0000-000000000003', false)$$, 'P0001', 'not_found', 'Barbero: no desactiva cuentas');
select throws_ok($$select public.mfa_reset_target('a9000000-0000-0000-0000-000000000001')$$, 'P0001', 'not_found', 'Barbero: no quita la verificación de otros');
reset role;

-- Validación de altas (la usa el servidor con la clave de servicio).
select throws_ok($$select public.validate_new_member('aaaaaaaa-0000-0000-0000-00000000000a', 'NICO@test.local', 'barber', 'a1000000-0000-0000-0000-000000000003')$$,
  'P0001', 'invalid', 'Alta: un correo que ya tiene cuenta (sin importar mayúsculas)');
select throws_ok($$select public.validate_new_member('aaaaaaaa-0000-0000-0000-00000000000a', 'nuevo@test.local', 'barber', null)$$,
  'P0001', 'invalid', 'Alta: un barbero sin elegir a qué barbero corresponde');
select throws_ok($$select public.validate_new_member('aaaaaaaa-0000-0000-0000-00000000000a', 'nuevo@test.local', 'barber', 'a1000000-0000-0000-0000-000000000001')$$,
  'P0001', 'invalid', 'Alta: un barbero que ya tiene cuenta');
select lives_ok($$select public.validate_new_member('aaaaaaaa-0000-0000-0000-00000000000a', 'nuevo@test.local', 'barber', 'a1000000-0000-0000-0000-000000000003')$$,
  'Alta válida: correo nuevo y barbero sin cuenta');
select ok(not has_function_privilege('authenticated', 'public.validate_new_member(uuid, text, text, uuid)', 'execute'), 'Validar altas: solo el servidor');

select is(public.mail_allowed('recovery:x@test.local'), true, 'Recuperar contraseña: el primer correo sale');
select is(public.mail_allowed('recovery:x@test.local'), false, 'Recuperar contraseña: el segundo en menos de un minuto, no');
select ok(not has_function_privilege('anon', 'public.mail_allowed(text)', 'execute'), 'El límite de correos solo lo usa el servidor');

-- ═════════════ Desactivar un barbero: sus turnos se reparten ═════════════
-- Mañana (abierto a propósito, por si cae feriado) Nico, Leo y Fede atienden de 10 a 20.
create function pg_temp.at(p_days integer, p_time time) returns timestamptz language sql as $$
  select ((now() at time zone 'America/Asuncion')::date + p_days + p_time) at time zone 'America/Asuncion'
$$;
insert into public.barber_hours (barber_id, tenant_id, weekday, is_open, open_min, close_min)
select b, 'aaaaaaaa-0000-0000-0000-00000000000a', d, true, 600, 1200 from unnest(array['a1000000-0000-0000-0000-000000000001', 'a1000000-0000-0000-0000-000000000002', 'a1000000-0000-0000-0000-000000000003']::uuid[]) b, generate_series(0, 6) d
on conflict (barber_id, weekday) do update set is_open = true, open_min = 600, close_min = 1200;
insert into public.day_openings (tenant_id, date) values ('aaaaaaaa-0000-0000-0000-00000000000a', (now() at time zone 'America/Asuncion')::date + 1);
insert into public.appointments (id, tenant_id, barber_id, starts_at, ends_at, blocked_until, total_minutes, customer_name, customer_whatsapp) values
  ('ad000000-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-00000000000a', 'a1000000-0000-0000-0000-000000000002', pg_temp.at(1, '10:00'), pg_temp.at(1, '10:30'), pg_temp.at(1, '10:30'), 30, 'Libre', '595981000001'),
  ('ad000000-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-00000000000a', 'a1000000-0000-0000-0000-000000000002', pg_temp.at(1, '11:00'), pg_temp.at(1, '11:30'), pg_temp.at(1, '11:30'), 30, 'Sin lugar', '595981000002'),
  ('ad000000-0000-0000-0000-000000000003', 'aaaaaaaa-0000-0000-0000-00000000000a', 'a1000000-0000-0000-0000-000000000001', pg_temp.at(1, '11:00'), pg_temp.at(1, '11:30'), pg_temp.at(1, '11:30'), 30, 'Ocupa Nico', ''),
  ('ad000000-0000-0000-0000-000000000004', 'aaaaaaaa-0000-0000-0000-00000000000a', 'a1000000-0000-0000-0000-000000000003', pg_temp.at(1, '10:45'), pg_temp.at(1, '11:15'), pg_temp.at(1, '11:15'), 30, 'Ocupa Fede', ''),
  ('ad000000-0000-0000-0000-000000000005', 'aaaaaaaa-0000-0000-0000-00000000000a', 'a1000000-0000-0000-0000-000000000002', pg_temp.at(-1, '10:00'), pg_temp.at(-1, '10:30'), pg_temp.at(-1, '10:30'), 30, 'Pasado', '');

select tests.login('a0000000-0000-0000-0000-000000000002', 'aal2');
select throws_ok($$select * from public.deactivate_barber('a1000000-0000-0000-0000-000000000002')$$, 'P0001', 'not_found', 'Un barbero no puede desactivar a otro');
reset role;
select tests.login('b0000000-0000-0000-0000-000000000001');
select throws_ok($$select * from public.deactivate_barber('a1000000-0000-0000-0000-000000000002')$$, 'P0001', 'not_found', 'El dueño de otra barbería tampoco');
reset role;

select tests.login('a0000000-0000-0000-0000-000000000001');
create temp table r on commit drop as select * from public.deactivate_barber('a1000000-0000-0000-0000-000000000002');
reset role;
select is((select count(*)::int from r), 2, 'Devuelve sus 2 turnos futuros (el pasado no se toca)');
select ok((select new_barber_id in ('a1000000-0000-0000-0000-000000000001', 'a1000000-0000-0000-0000-000000000003') from r where appointment_id = 'ad000000-0000-0000-0000-000000000001'),
  'El turno de las 10:00 pasa a un barbero libre a esa hora');
select is((select barber_id from public.appointments where id = 'ad000000-0000-0000-0000-000000000001'),
  (select new_barber_id from r where appointment_id = 'ad000000-0000-0000-0000-000000000001'), 'Y queda guardado así');
select is((select blocked_until from public.appointments where id = 'ad000000-0000-0000-0000-000000000001'), pg_temp.at(1, '10:30'),
  'Se recalcula la pausa con la del barbero nuevo');
select is((select new_barber_id from r where appointment_id = 'ad000000-0000-0000-0000-000000000002'), null,
  'El de las 11:00 no entra en nadie (Nico y Fede ocupados): sin lugar');
select is((select customer_whatsapp from r where appointment_id = 'ad000000-0000-0000-0000-000000000002'), '595981000002',
  'Sin lugar: trae el WhatsApp para avisarle al cliente');
select is((select barber_id from public.appointments where id = 'ad000000-0000-0000-0000-000000000002'), 'a1000000-0000-0000-0000-000000000002'::uuid,
  'Sin lugar: queda a nombre del barbero que se fue');
select is((select barber_id from public.appointments where id = 'ad000000-0000-0000-0000-000000000005'), 'a1000000-0000-0000-0000-000000000002'::uuid, 'El turno pasado queda como estaba');
select is((select active from public.barbers where id = 'a1000000-0000-0000-0000-000000000002'), false, 'El barbero queda desactivado');
select is((select active from public.memberships where id = 'a9000000-0000-0000-0000-000000000003'), false, 'Y su cuenta del panel también');

-- ═════════════ Seguridad ═════════════
select ok(not has_function_privilege('anon', 'public.my_panel_access(text)', 'execute'), 'Sin sesión (anon) no puede consultar accesos');
select ok(not has_function_privilege('anon', 'public.support_enter(text)', 'execute'), 'Sin sesión (anon) no entra en modo soporte');

select * from finish();
rollback;
