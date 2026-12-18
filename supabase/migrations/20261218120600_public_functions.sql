-- ════════════════════════════════════════════════════════════════════════════════════════════
-- Paso 2 · Base de datos · 7/8 · Funciones públicas (lo único que ve alguien sin sesión)
--
-- El cliente (sin login) no lee tablas. Lo que necesita saber para reservar es qué horarios están
-- ocupados, y eso lo da esta función: SOLO rangos de tiempo, sin nombres, teléfonos ni servicios.
-- ════════════════════════════════════════════════════════════════════════════════════════════

create function public.public_busy_intervals(
  p_tenant uuid, p_from timestamptz, p_to timestamptz, p_barber uuid default null
) returns table (barber_id uuid, starts_at timestamptz, blocked_until timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if p_to <= p_from or p_to - p_from > interval '62 days' then
    raise exception 'Rango de fechas inválido (máximo 62 días).';
  end if;
  if not public.tenant_is_usable(p_tenant) then
    return;   -- barbería suspendida o inexistente: no se muestra nada
  end if;
  return query
    select a.barber_id, a.starts_at, a.blocked_until
      from public.appointments a
     where a.tenant_id = p_tenant
       and a.starts_at < p_to
       and a.blocked_until > p_from
       and (p_barber is null or a.barber_id = p_barber)
       and (
         a.status in ('confirmed', 'attended')
         or (a.status = 'pending' and a.hold_expires_at > now())   -- las esperas vencidas se ignoran
       )
     order by a.starts_at;
end $$;
revoke all on function public.public_busy_intervals(uuid, timestamptz, timestamptz, uuid) from public;
grant execute on function public.public_busy_intervals(uuid, timestamptz, timestamptz, uuid)
  to anon, authenticated, service_role;
