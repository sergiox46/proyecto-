-- Flash: el asistente de IA. Todo lo que puede hacer en la base es LEER, siempre con la sesión de quien pregunta.
-- Las propuestas de cambio críticas se quedan en un borrador: solo una persona con su PIN las envía a votación.

-- ---------------------------------------------------------------------------
-- Límite de uso: cada consulta a la IA cuesta dinero
-- ---------------------------------------------------------------------------
create table private.flash_limits (
  id smallint primary key default 1 check (id = 1),
  player_per_hour integer not null default 20,
  admin_per_hour integer not null default 60,
  platform_per_day integer not null default 2000
);
insert into private.flash_limits default values;
create table private.flash_requests (
  user_id uuid not null references public.profiles (id) on delete cascade,
  mode text not null,
  created_at timestamptz not null default now()
);
create index on private.flash_requests (user_id, created_at);
create index on private.flash_requests (created_at);

-- La Edge Function la llama ANTES de gastar una consulta: valida sesión, rol y límite, y devuelve el contexto.
create function public.flash_begin(p_mode text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  me public.profiles;
  lim private.flash_limits;
  f public.app_features_config;
  s public.platform_settings;
begin
  select * into me from public.profiles where id = auth.uid();
  if not found then raise exception 'Inicia sesión para usar Flash' using errcode = '42501'; end if;
  if p_mode = 'admin' then perform private.require_admin();
  elsif p_mode is distinct from 'player' then raise exception 'Modo no válido' using errcode = '22023'; end if;

  select * into lim from private.flash_limits;
  -- Serializa las consultas de una misma persona para que no se salten el límite en paralelo.
  perform pg_advisory_xact_lock(hashtext('flash:' || me.id));
  if (select count(*) from private.flash_requests where user_id = me.id and created_at > now() - interval '1 hour')
     >= (case when p_mode = 'admin' then lim.admin_per_hour else lim.player_per_hour end) then
    raise exception 'Llegaste al límite de preguntas por hora. Vuelve en un rato.' using errcode = 'CY003';
  end if;
  if (select count(*) from private.flash_requests where created_at > now() - interval '1 day') >= lim.platform_per_day then
    raise exception 'Flash llegó a su límite de hoy. Vuelve mañana.' using errcode = 'CY003';
  end if;
  delete from private.flash_requests where user_id = me.id and created_at < now() - interval '2 days';
  insert into private.flash_requests (user_id, mode) values (me.id, p_mode);

  select * into f from public.app_features_config;
  select * into s from public.platform_settings where id = 1;
  return jsonb_build_object(
    'role', me.role, 'first_name', split_part(btrim(coalesce(me.full_name, '')), ' ', 1),
    'today', private.local_now()::date, 'time', to_char(private.local_now(), 'HH24:MI'),
    'weekday', (array['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'])[extract(dow from private.local_now())::int + 1],
    'matches_played', me.matches_played, 'coupons_available', (select count(*) from public.coupons where player_id = me.id and status = 'available' and expires_at > now()),
    'rules', jsonb_build_object(
      'loyalty_matches', f.loyalty_matches, 'coupon_percent', f.coupon_percent, 'coupon_max_hours', f.coupon_max_hours, 'coupon_valid_days', f.coupon_valid_days,
      'streak_enabled', f.streak_enabled, 'streak_reward_days', f.streak_reward_days, 'streak_reward_tokens', f.streak_reward_tokens,
      'tokens_enabled', f.tokens_enabled, 'default_advance_percentage', s.default_advance_percentage, 'booking_hold_minutes', s.booking_hold_minutes));
end;
$$;

-- ---------------------------------------------------------------------------
-- Búsqueda de canchas con horario libre
-- ---------------------------------------------------------------------------
create function private.plain(value text)
returns text language sql immutable set search_path = '' as $$
  select translate(lower(value), 'áéíóúüñ', 'aeiouun');
$$;

-- p_amenities se busca en la descripción que escribió el anfitrión: no hay otro dato que lo confirme.
create function public.flash_search(p_date date default null, p_time time default null, p_minutes integer default 60, p_sport text default null,
  p_text text default null, p_max_price numeric default null, p_amenities text[] default '{}', p_cheapest boolean default false,
  p_lat double precision default null, p_lng double precision default null)
returns table (id uuid, name text, location text, city text, sport text, surface_type text, price_per_hour numeric, photo text,
  distance_km double precision, day date, minutes integer, free_at_time boolean, free_times text[])
language sql stable security definer set search_path = '' as $$
  with wanted as (
    select coalesce(p_date, private.local_now()::date) as d, least(greatest(coalesce(p_minutes, 60), 60), 240) as mins
  ), candidates as (
    select f.*, private.plain(f.name || ' ' || f.city || ' ' || f.location || ' ' || f.description) as words,
      case when p_lat is not null and p_lng is not null then
        12742 * asin(least(1, sqrt(
          power(sin(radians(f.lat - p_lat) / 2), 2) + cos(radians(p_lat)) * cos(radians(f.lat)) * power(sin(radians(f.lng - p_lng) / 2), 2))))
      end as km
    from public.fields f
    where f.status = 'active' and f.accepting_bookings
      and (p_sport is null or f.sport = p_sport)
      and (p_max_price is null or f.price_per_hour <= p_max_price)
  ), matching as (
    select c.* from candidates c
    where not exists (
      -- Todas las palabras de la búsqueda deben aparecer.
      select 1 from regexp_split_to_table(btrim(private.plain(coalesce(p_text, ''))), '\s+') w where w <> '' and strpos(c.words, w) = 0)
    and not exists (
      select 1 from unnest(coalesce(p_amenities, '{}')) a
      where c.words !~ case a when 'parking' then 'parque(o|a|adero)|estacionamiento|garaje' when 'lights' then 'luz|luces|led|ilumina'
        when 'showers' then 'camerin|vestidor|ducha' when 'covered' then 'techad|bajo techo|cubiert' else '^' end)
  ), slots as (
    select m.id, to_char(slot, 'HH24:MI') as at, slot::time as start_time
    from matching m cross join wanted w
    join public.field_hours h on h.field_id = m.id and h.weekday = extract(dow from w.d)
    cross join lateral generate_series(w.d + h.open_time, w.d + h.close_time - make_interval(mins => w.mins), interval '30 minutes') slot
    where slot > private.local_now() and not exists (
      select 1 from public.field_busy_slots(m.id, w.d) b
      where slot < w.d + b.end_time and slot + make_interval(mins => w.mins) > w.d + b.start_time)
  )
  select m.id, m.name, m.location, m.city, m.sport, m.surface_type, m.price_per_hour, m.photos_json ->> 0, m.km, w.d, w.mins,
    p_time is not null and exists (select 1 from slots s where s.id = m.id and s.start_time = p_time) as free_at_time,
    -- Las 4 horas libres más próximas a la pedida, o las primeras del día.
    array(select s.at from (
      select at, start_time from slots where slots.id = m.id
      order by case when p_time is null then start_time - time '00:00' else greatest(start_time - p_time, p_time - start_time) end, start_time limit 4) s order by s.start_time) as free_times
  from matching m cross join wanted w
  where exists (select 1 from slots s where s.id = m.id)
  order by free_at_time desc, case when p_cheapest then m.price_per_hour end, m.km nulls last, m.price_per_hour, m.name
  limit 6;
$$;

-- ---------------------------------------------------------------------------
-- Informes para administradores (solo con el panel desbloqueado)
-- ---------------------------------------------------------------------------
create function public.admin_booking_report(p_from date default null, p_to date default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  d1 date := coalesce(p_from, private.local_now()::date);
  d2 date := coalesce(p_to, coalesce(p_from, private.local_now()::date) + 6);
begin
  perform private.require_admin();
  if d2 < d1 or d2 - d1 > 92 then raise exception 'Elige un periodo de hasta 3 meses' using errcode = '22023'; end if;
  return jsonb_build_object('from', d1, 'to', d2,
    'totals', (select jsonb_build_object(
        'bookings', count(*) filter (where status <> 'cancelled'), 'confirmed', count(*) filter (where status = 'confirmed'), 'completed', count(*) filter (where status = 'completed'),
        'pending', count(*) filter (where status = 'pending_advance'), 'cancelled', count(*) filter (where status = 'cancelled'),
        'advances', coalesce(sum(advance_paid) filter (where status in ('confirmed', 'completed')), 0),
        'value', coalesce(sum(total_price - discount) filter (where status in ('confirmed', 'completed')), 0))
      from public.bookings where booking_date between d1 and d2),
    'by_day', (select jsonb_agg(jsonb_build_object('day', day::date, 'bookings', (select count(*) from public.bookings where booking_date = day::date and status <> 'cancelled')) order by day)
      from generate_series(d1::timestamp, d2::timestamp, interval '1 day') day),
    -- De menos a más ocupadas: las primeras son las de baja actividad.
    'by_field', (select coalesce(jsonb_agg(to_jsonb(x) order by x.occupancy, x.name), '[]') from (
      select f.id, f.name, f.city, count(b.id) as bookings, coalesce(sum(b.advance_paid), 0) as advances,
        round(coalesce(100 * sum(extract(epoch from b.end_time - b.start_time)) / nullif((
          select sum(extract(epoch from h.close_time - h.open_time)) from generate_series(d1::timestamp, d2::timestamp, interval '1 day') g
          join public.field_hours h on h.field_id = f.id and h.weekday = extract(dow from g)), 0), 0), 1) as occupancy,
        (select max(booking_date) from public.bookings l where l.field_id = f.id and l.status in ('confirmed', 'completed') and l.booking_date <= private.local_now()::date) as last_played
      from public.fields f left join public.bookings b on b.field_id = f.id and b.booking_date between d1 and d2 and b.status in ('confirmed', 'completed')
      where f.status = 'active' group by f.id order by 6, f.name limit 20) x));
end;
$$;

-- Reglas fijas y explicables. No incluye direcciones IP ni datos de contacto: esto puede llegar a la IA.
create function public.admin_anomalies(p_days integer default 7)
returns table (kind text, severity text, title text, detail text, events bigint, last_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare
  since timestamptz := now() - make_interval(days => least(greatest(coalesce(p_days, 7), 1), 90));
  tz text := (select timezone from public.platform_settings where platform_settings.id = 1);
begin
  perform private.require_admin();
  return query
  with logs as (
    select a.*, coalesce(p.full_name, case when a.actor_id is null then 'El sistema' else 'Cuenta eliminada' end) as who
    from public.audit_logs a left join public.profiles p on p.id = a.actor_id where a.created_at > since
  ), found as (
    select 'pin' as kind, 'high' as severity, 'PIN de administración fallado' as title, who || ' falló su PIN ' || count(*) || ' veces' as detail, count(*) as events, max(created_at) as last_at
      from logs where action = 'ADMIN_PIN_FAILED' group by actor_id, who having count(*) >= 3
    union all
    select 'ip', 'high', 'Panel abierto desde varias redes', who || ' abrió el panel desde ' || count(distinct ip_address) || ' direcciones distintas', count(*), max(created_at)
      from logs where action = 'ADMIN_PANEL_UNLOCKED' group by actor_id, who having count(distinct ip_address) >= 3
    union all
    select 'night', 'medium', 'Panel abierto de madrugada', who || ' entró entre la medianoche y las 5:00', count(*), max(created_at)
      from logs where action = 'ADMIN_PANEL_UNLOCKED' and extract(hour from created_at at time zone tz) < 5 group by actor_id, who
    union all
    select 'price', 'medium', 'Cambio brusco de precio', coalesce(f.name, 'Una cancha') || ' pasó de $' || (l.old_data ->> 'price_per_hour') || ' a $' || (l.new_data ->> 'price_per_hour') || ' por hora', 1, l.created_at
      from logs l left join public.fields f on f.id = l.entity_id
      where l.action = 'FIELDS_UPDATE' and l.new_data ? 'price_per_hour'
        and abs((l.new_data ->> 'price_per_hour')::numeric - (l.old_data ->> 'price_per_hour')::numeric) > 0.5 * greatest((l.old_data ->> 'price_per_hour')::numeric, 1)
    union all
    select 'payout', 'high', 'Cambio en los datos de cobro', who || ' cambió la cuenta de cobro de una cancha', count(*), max(created_at)
      from logs where action = 'FIELD_PAYMENT_INFO_UPDATE' group by actor_id, who
    union all
    select 'proof', 'medium', 'Comprobantes rechazados', count(*) || ' comprobantes de pago rechazados por ' || who, count(*), max(created_at)
      from logs where action = 'BOOKINGS_UPDATE' and new_data ->> 'proof_rejection' is not null group by actor_id, who having count(*) >= 3
    union all
    select 'cancel', 'medium', 'Muchas cancelaciones', coalesce(p.full_name, 'Un jugador') || ' tiene ' || count(*) || ' reservas canceladas', count(*), max(b.updated_at)
      from public.bookings b join public.profiles p on p.id = b.player_id where b.status = 'cancelled' and b.updated_at > since group by p.id having count(*) >= 3
    union all
    select 'refund', 'high', 'Pagos por devolver', count(*) || ' pagos con tarjeta necesitan devolución', count(*), max(created_at)
      from public.payments where status = 'needs_refund' having count(*) > 0
  )
  select f.kind, f.severity, f.title, f.detail, f.events, f.last_at from found f order by f.severity = 'high' desc, f.last_at desc limit 20;
end;
$$;

-- Votaciones abiertas, con nombres en lugar de identificadores.
create function public.admin_pending_changes()
returns table (id uuid, action_type text, target_name text, payload jsonb, reason text, requested_by_name text, approvals integer, required integer, i_voted boolean, expires_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return query
  select r.id, r.action_type, t.full_name, r.payload, r.reason, coalesce(p.full_name, 'Un administrador'), r.current_approvals, r.required_approvals,
    exists (select 1 from public.admin_change_votes v where v.request_id = r.id and v.admin_id = auth.uid()), r.expires_at
  from public.admin_change_requests r left join public.profiles t on t.id = r.target_id left join public.profiles p on p.id = r.requested_by
  where r.status = 'pending' and r.expires_at > now() order by r.expires_at limit 20;
end;
$$;

revoke all on function public.flash_begin(text), public.flash_search(date, time, integer, text, text, numeric, text[], boolean, double precision, double precision),
  public.admin_booking_report(date, date), public.admin_anomalies(integer), public.admin_pending_changes() from public, anon;
grant execute on function public.flash_begin(text), public.flash_search(date, time, integer, text, text, numeric, text[], boolean, double precision, double precision),
  public.admin_booking_report(date, date), public.admin_anomalies(integer), public.admin_pending_changes() to authenticated;
