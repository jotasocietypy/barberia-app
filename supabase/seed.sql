-- ════════════════════════════════════════════════════════════════════════════════════════════
-- Datos de prueba de la base LOCAL (se cargan con `npm run db:reset`). NUNCA se suben a producción:
-- `supabase db push` solo aplica migraciones, no este archivo.
--
-- Son los datos de ejemplo de la maqueta: Barbería Filo, 4 barberos, 10 servicios, turnos de los
-- próximos días, 14 días de historial atendido y su caja.
--
-- Cuentas de prueba (SOLO en local):
--   dueño:   owner@filo.test   · contraseña: filo-local-1234
--   barbero: nico@filo.test    · contraseña: filo-local-1234   (vinculado al barbero Nico)
--   admin de plataforma: admin@plataforma.test · contraseña: filo-local-1234
--     (ninguna cuenta trae la verificación en dos pasos activada: se activa en Mi cuenta, también la del admin)
-- ════════════════════════════════════════════════════════════════════════════════════════════

-- ───────────── Utilidades temporales (desaparecen al cerrar la sesión) ─────────────

create function pg_temp.seed_user(p_id uuid, p_email text) returns void language plpgsql as $f$
begin
  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change
  ) values (
    '00000000-0000-0000-0000-000000000000', p_id, 'authenticated', 'authenticated', p_email,
    extensions.crypt('filo-local-1234', extensions.gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', ''
  );
  insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
  values (
    gen_random_uuid(), p_id, p_id::text, 'email',
    jsonb_build_object('sub', p_id::text, 'email', p_email, 'email_verified', true, 'phone_verified', false),
    now(), now(), now()
  );
end $f$;

-- Crea un turno en el primer hueco libre del barbero desde la hora preferida (como la maqueta).
-- Devuelve el id, o null si el día está cerrado para ese barbero o no entra.
create function pg_temp.seed_appt(
  p_tenant uuid, p_barber uuid, p_day date, p_pref int, p_services text[],
  p_name text, p_phone text, p_source text, p_status text
) returns uuid language plpgsql as $f$
declare
  v_len int; v_price bigint; v_hrs record; v_start int; v_id uuid; v_digits text;
begin
  select coalesce(sum(minutes), 0), coalesce(sum(price), 0) into v_len, v_price
    from public.services where tenant_id = p_tenant and name = any (p_services) and deleted_at is null;
  if v_len = 0 then return null; end if;
  select * into v_hrs from public.barber_hours
   where barber_id = p_barber and weekday = extract(dow from p_day)::int;
  if not found or not v_hrs.is_open then return null; end if;

  v_digits := regexp_replace(p_phone, '\D', '', 'g');
  v_start := greatest(p_pref, v_hrs.open_min);
  while v_start + v_len <= v_hrs.close_min loop
    begin
      insert into public.appointments (
        tenant_id, barber_id, starts_at, ends_at, blocked_until, status, source,
        total_price, total_minutes, customer_name, customer_phone, customer_whatsapp
      ) values (
        p_tenant, p_barber,
        (p_day + make_interval(mins => v_start)) at time zone 'America/Asuncion',
        (p_day + make_interval(mins => v_start + v_len)) at time zone 'America/Asuncion',
        (p_day + make_interval(mins => v_start + v_len)) at time zone 'America/Asuncion',
        p_status, p_source, v_price, v_len, p_name, v_digits,
        case when v_digits = '' then '' else '595' || v_digits end
      ) returning id into v_id;
      insert into public.appointment_lines (appointment_id, tenant_id, service_id, name, price, minutes, position)
        select v_id, p_tenant, s.id, s.name, s.price, s.minutes, array_position(p_services, s.name)
          from public.services s
         where s.tenant_id = p_tenant and s.name = any (p_services) and s.deleted_at is null;
      return v_id;
    exception when exclusion_violation then
      v_start := v_start + 15;
    end;
  end loop;
  return null;
end $f$;

-- ───────────── Datos ─────────────

do $seed$
declare
  t uuid;
  v_today date := (now() at time zone 'America/Asuncion')::date;
  c_cortes uuid; c_barba uuid; c_combos uuid; c_color uuid;
  b_nico uuid; b_leo uuid; b_juanma uuid; b_fede uuid;
  u_owner uuid := gen_random_uuid();
  u_nico uuid := gen_random_uuid();
  u_admin uuid := gen_random_uuid();
  r record; d int; m int; k int; v_appt uuid; v_price bigint; v_end timestamptz; v_barber uuid;
  svc_names text[] := array[
    'Corte clásico', 'Fade / degradé', 'Mullet', 'Corte niño', 'Barba',
    'Afeitado a navaja', 'Corte + barba', 'Diseño / líneas', 'Color / matizado', 'Perfilado de cejas'
  ];
  customers text[] := array[
    'Martín', 'Lucas', 'Diego', 'Tomás', 'Facundo', 'Gonzalo', 'Pablo', 'Santi', 'Ramiro', 'Bruno',
    'Óscar', 'Derlis', 'Hugo', 'Iván', 'Matías'
  ];
  methods text[] := array['cash', 'cash', 'transfer', 'card'];
  expenses text[] := array['Insumos (gel, cera)', 'Productos de limpieza', 'Café y agua', 'Lavado de toallas', 'Hojas de navaja'];
begin
  -- Barbería (la configuración se crea sola con valores de fábrica; acá se completa con la maqueta)
  insert into public.tenants (slug, name) values ('filo', 'Barbería Filo') returning id into t;
  update public.tenant_settings set
    business_name = 'Barbería Filo',
    tagline = 'Cortes clásicos y modernos, sin vueltas.',
    address = 'Av. Mcal. López 1234, Asunción',
    instagram = 'barberiafilo',
    footer_text = 'Aceptamos efectivo, tarjeta y transferencia.',
    shop_whatsapp = '595981000000'
  where tenant_id = t;
  insert into public.tenant_modules (tenant_id, module_code) values (t, 'cash');

  -- Categorías
  insert into public.categories (tenant_id, name, position) values (t, 'Cortes', 0) returning id into c_cortes;
  insert into public.categories (tenant_id, name, position) values (t, 'Barba y afeitado', 1) returning id into c_barba;
  insert into public.categories (tenant_id, name, position) values (t, 'Combos', 2) returning id into c_combos;
  insert into public.categories (tenant_id, name, position) values (t, 'Color y diseño', 3) returning id into c_color;

  -- Servicios
  insert into public.services (tenant_id, category_id, name, description, minutes, price, photo_ids, position) values
    (t, c_cortes, 'Corte clásico', 'Tijera y máquina, lavado incluido', 30, 50000, array['b:corte'], 0),
    (t, c_cortes, 'Fade / degradé', 'Degradé a navaja con terminación', 45, 60000, array['b:fade'], 1),
    (t, c_cortes, 'Mullet', 'Largo atrás, degradé a los costados', 45, 65000, '{}', 2),
    (t, c_cortes, 'Corte niño', 'Hasta 12 años', 30, 40000, '{}', 3),
    (t, c_barba, 'Barba', 'Perfilado, toalla caliente y aceite', 30, 35000, array['b:barba'], 4),
    (t, c_barba, 'Afeitado a navaja', 'Afeitado tradicional con espuma', 30, 40000, array['b:afeitado'], 5),
    (t, c_combos, 'Corte + barba', 'El servicio completo', 60, 80000, array['b:combo'], 6),
    (t, c_color, 'Diseño / líneas', 'Dibujo a navaja sobre el corte', 15, 20000, '{}', 7),
    (t, c_color, 'Color / matizado', 'Matizador o tintura para cabello o barba', 60, 90000, '{}', 8),
    (t, null, 'Perfilado de cejas', 'Con navaja, rápido y prolijo', 15, 15000, '{}', 9);

  -- Equipo
  insert into public.barbers (tenant_id, name, specialty, commission_pct, position) values (t, 'Nico', 'Fades y diseños', 50, 0) returning id into b_nico;
  insert into public.barbers (tenant_id, name, specialty, commission_pct, position) values (t, 'Leo', 'Clásicos y barba', 45, 1) returning id into b_leo;
  insert into public.barbers (tenant_id, name, specialty, commission_pct, position) values (t, 'Juanma', 'Navaja tradicional', 45, 2) returning id into b_juanma;
  insert into public.barbers (tenant_id, name, specialty, commission_pct, position) values (t, 'Fede', 'Diseños, color y niños', 40, 3) returning id into b_fede;

  -- Horarios (0 = domingo): lunes a sábado; sábado 09:00–18:00, el resto 10:00–20:00; Juanma entra a las 12:00.
  -- Nico no trabaja domingo ni lunes; Juanma tampoco el sábado; los demás, domingo cerrado.
  for r in select id, name from public.barbers where tenant_id = t loop
    for d in 0..6 loop
      insert into public.barber_hours (barber_id, tenant_id, weekday, is_open, open_min, close_min) values (
        r.id, t, d,
        case r.name
          when 'Nico' then d between 2 and 6
          when 'Leo' then d between 1 and 6
          when 'Juanma' then d between 1 and 5
          else d between 1 and 6
        end,
        case when r.name = 'Juanma' then 720 when d = 6 then 540 else 600 end,
        case when d = 6 then 1080 else 1200 end
      );
    end loop;
  end loop;

  -- Cuentas de prueba
  perform pg_temp.seed_user(u_owner, 'owner@filo.test');
  perform pg_temp.seed_user(u_nico, 'nico@filo.test');
  insert into public.memberships (user_id, tenant_id, role_code) values (u_owner, t, 'owner');
  insert into public.memberships (user_id, tenant_id, role_code, barber_id) values (u_nico, t, 'barber', b_nico);
  perform pg_temp.seed_user(u_admin, 'admin@plataforma.test');
  insert into public.platform_admins (user_id) values (u_admin);

  -- Turnos de los próximos días (confirmados), como en la maqueta
  for r in
    select * from (values
      (0, 600, array['Corte + barba'], b_leo, 'Rodrigo Benítez', '981 456 789', 'online'),
      (0, 660, array['Fade / degradé', 'Diseño / líneas'], b_nico, 'Alejandro Gómez', '982 334 120', 'online'),
      (0, 900, array['Corte clásico'], b_juanma, 'Carlos Ayala', '', 'counter'),
      (0, 1020, array['Corte niño'], b_fede, 'Mateo Duarte', '983 210 554', 'online'),
      (0, 1110, array['Barba'], b_leo, 'Fernando Ortiz', '971 889 001', 'online'),
      (1, 630, array['Afeitado a navaja'], b_juanma, 'Jorge Villalba', '984 120 330', 'online'),
      (1, 840, array['Color / matizado'], b_fede, 'Sebastián Rojas', '985 667 210', 'online'),
      (1, 960, array['Corte clásico', 'Barba'], b_nico, 'Luis Giménez', '', 'counter'),
      (2, 720, array['Fade / degradé'], b_nico, 'Andrés Cáceres', '991 223 400', 'online'),
      (2, 1080, array['Corte + barba'], b_leo, 'Pedro Insfrán', '976 554 321', 'online'),
      (3, 660, array['Corte clásico'], b_fede, 'Nicolás Báez', '981 777 102', 'online'),
      (4, 1140, array['Fade / degradé', 'Barba'], b_nico, 'Emiliano Recalde', '982 909 818', 'online')
    ) as v(day_off, pref, svcs, barber, cname, phone, src)
  loop
    perform pg_temp.seed_appt(t, r.barber, v_today + r.day_off, r.pref, r.svcs, r.cname, r.phone, r.src, 'confirmed');
  end loop;

  -- Historial de 14 días: turnos atendidos (algunos que no se presentaron), con su venta de caja,
  -- más algún gasto y adelanto. Es pseudoaleatorio pero determinista (el mismo día da lo mismo).
  for d in 1..14 loop
    for r in select b.id, h.open_min, h.close_min
               from public.barbers b join public.barber_hours h on h.barber_id = b.id
              where b.tenant_id = t and h.is_open and h.weekday = extract(dow from v_today - d)::int
    loop
      m := r.open_min;
      while m < r.close_min loop
        if abs(hashtext((v_today - d)::text || r.id::text || m::text)) % 100 < 32 then
          k := abs(hashtext('s' || (v_today - d)::text || r.id::text || m::text)) % 10;
          v_appt := pg_temp.seed_appt(
            t, r.id, v_today - d, m, array[svc_names[k + 1]],
            customers[abs(hashtext('n' || (v_today - d)::text || r.id::text || m::text)) % 15 + 1],
            '', 'online',
            case when abs(hashtext('x' || (v_today - d)::text || r.id::text || m::text)) % 100 < 6 then 'no_show' else 'attended' end
          );
          if v_appt is not null then
            select a.total_price, a.ends_at into v_price, v_end from public.appointments a where a.id = v_appt;
            if (select status from public.appointments where id = v_appt) = 'attended' then
              insert into public.cash_movements (tenant_id, type, amount, method, barber_id, concept, appointment_id, occurred_at)
              values (
                t, 'sale', v_price, methods[abs(hashtext('m' || v_appt::text)) % 4 + 1], r.id,
                svc_names[k + 1], v_appt, v_end
              );
            end if;
          end if;
        end if;
        m := m + 30;
      end loop;
    end loop;

    if abs(hashtext('g' || (v_today - d)::text)) % 100 < 55 then
      insert into public.cash_movements (tenant_id, type, amount, method, concept, occurred_at) values (
        t, 'expense', (array[25000, 40000, 60000, 85000])[abs(hashtext('ga' || (v_today - d)::text)) % 4 + 1], 'cash',
        expenses[abs(hashtext('gc' || (v_today - d)::text)) % 5 + 1],
        ((v_today - d) + time '12:15') at time zone 'America/Asuncion'
      );
    end if;
    if abs(hashtext('a' || (v_today - d)::text)) % 100 < 30 then
      select id into v_barber from public.barbers where tenant_id = t order by position
       offset abs(hashtext('ab' || (v_today - d)::text)) % 4 limit 1;
      insert into public.cash_movements (tenant_id, type, amount, method, barber_id, concept, occurred_at) values (
        t, 'advance', (array[100000, 150000, 200000])[abs(hashtext('aa' || (v_today - d)::text)) % 3 + 1], 'cash',
        v_barber, 'Adelanto de comisión', ((v_today - d) + time '18:00') at time zone 'America/Asuncion'
      );
    end if;
  end loop;
end $seed$;
