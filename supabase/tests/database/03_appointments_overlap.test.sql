-- Solapamientos: la base impide que dos turnos activos del mismo barbero se pisen.
begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

insert into public.tenants (id, slug, name) values ('aaaaaaaa-0000-0000-0000-00000000000a', 'tienda-a', 'Tienda A');
insert into public.barbers (id, tenant_id, name) values
  ('a1000000-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-00000000000a', 'Nico'),
  ('a1000000-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-00000000000a', 'Leo');

-- Turno base: mañana de 10:00 a 11:00 (UTC, da igual: solo importan los rangos relativos).
create temp table base as select (date_trunc('day', now()) + interval '1 day 10 hours') as t0;
grant select on base to public;

-- Atajo para crear turnos: barbero, inicio (en minutos desde t0), duración, pausa y estado.
create function pg_temp.appt(p_barber int, p_from int, p_len int, p_pause int default 0, p_status text default 'confirmed')
returns void language plpgsql as $$
declare t0 timestamptz := (select base.t0 from base);
begin
  insert into public.appointments (
    tenant_id, barber_id, starts_at, ends_at, blocked_until, status, hold_expires_at, total_minutes, customer_name
  ) values (
    'aaaaaaaa-0000-0000-0000-00000000000a', ('a1000000-0000-0000-0000-00000000000' || p_barber)::uuid,
    t0 + make_interval(mins => p_from), t0 + make_interval(mins => p_from + p_len),
    t0 + make_interval(mins => p_from + p_len + p_pause), p_status,
    case when p_status = 'pending' then now() + interval '5 minutes' end, p_len, 'Cliente'
  );
end $$;

select pg_temp.appt(1, 0, 60);   -- Nico, 10:00–11:00

select throws_ok($$select pg_temp.appt(1, 0, 60)$$, '23P01', null, 'El mismo horario exacto se rechaza');
select throws_ok($$select pg_temp.appt(1, 30, 60)$$, '23P01', null, 'Un turno que empieza en medio del otro se rechaza (17:30 dentro de 17:00–18:00)');
select throws_ok($$select pg_temp.appt(1, -30, 60)$$, '23P01', null, 'Un turno que termina en medio del otro se rechaza');
select throws_ok($$select pg_temp.appt(1, 15, 15)$$, '23P01', null, 'Un turno que cae completamente adentro se rechaza');
select lives_ok($$select pg_temp.appt(1, 60, 30)$$, 'Uno pegado al final (11:00) es válido');
select lives_ok($$select pg_temp.appt(1, -30, 30)$$, 'Uno pegado al comienzo (9:30–10:00) es válido');
select lives_ok($$select pg_temp.appt(2, 0, 60)$$, 'Otro barbero puede tener el mismo horario');

-- Estados: lo que libera el horario y lo que no.
update public.appointments set status = 'cancelled'
 where barber_id = 'a1000000-0000-0000-0000-000000000001' and starts_at = (select t0 from base);
select lives_ok($$select pg_temp.appt(1, 0, 60)$$, 'Un turno cancelado libera el horario');

update public.appointments set status = 'attended'
 where barber_id = 'a1000000-0000-0000-0000-000000000001' and starts_at = (select t0 from base) and status = 'confirmed';
select throws_ok($$select pg_temp.appt(1, 0, 60)$$, '23P01', null, 'Un turno atendido SIGUE bloqueando el horario');

update public.appointments set status = 'no_show'
 where barber_id = 'a1000000-0000-0000-0000-000000000001' and starts_at = (select t0 from base) and status = 'attended';
select lives_ok($$select pg_temp.appt(1, 0, 60)$$, 'Un turno que no se presentó libera el horario');

-- Pausa de limpieza: forma parte del rango que bloquea la base.
select pg_temp.appt(2, 120, 60, 15);   -- Leo, 12:00–13:00 + 15 de pausa (bloquea hasta 13:15)
select throws_ok($$select pg_temp.appt(2, 180, 30)$$, '23P01', null, 'No se puede reservar justo después: la pausa de limpieza bloquea hasta 13:15');
select lives_ok($$select pg_temp.appt(2, 195, 30)$$, 'A las 13:15 ya se puede reservar');

-- Reserva temporal de 5 minutos.
select pg_temp.appt(2, 300, 30, 0, 'pending');   -- espera no vencida (15:00)
select throws_ok($$select pg_temp.appt(2, 300, 30)$$, '23P01', null, 'Una espera vigente bloquea el horario');
update public.appointments set hold_expires_at = now() - interval '1 minute' where status = 'pending';
select is(public.expire_pending_holds('a1000000-0000-0000-0000-000000000002'), 1, 'expire_pending_holds vence la espera pasada');
select lives_ok($$select pg_temp.appt(2, 300, 30)$$, 'Vencida la espera, el horario queda libre');

-- Reprogramar: si el horario nuevo está ocupado, el turno conserva el suyo.
select throws_ok(
  $$update public.appointments set starts_at = starts_at + interval '120 minutes', ends_at = ends_at + interval '120 minutes',
      blocked_until = blocked_until + interval '120 minutes'
    where barber_id = 'a1000000-0000-0000-0000-000000000002' and status = 'confirmed' and starts_at = (select t0 from base)$$,
  '23P01', null, 'Reprogramar a un horario ocupado falla (y el turno conserva el suyo)');

select * from finish();
rollback;
