-- XP, niveles, rachas, logros, cupones de lealtad, fichas y mascota diaria.
-- Nada de esto se puede escribir desde el cliente: se deriva de partidos completados.

create table public.achievements (
  key text primary key check (key ~ '^[a-z_]{3,40}$'),
  name text not null,
  description text not null,
  metric text not null check (metric in ('matches', 'teams_created', 'sports', 'friends', 'week_streak', 'day_streak', 'early_matches', 'synthetic_matches', 'tournaments', 'unbeaten_captain')),
  threshold integer not null check (threshold >= 1),
  xp_reward integer not null default 0 check (xp_reward between 0 and 10000),
  token_reward integer not null default 0 check (token_reward between 0 and 1000),
  -- Título de Gloria que se puede lucir en el perfil.
  glory_title text,
  active boolean not null default true,
  sort integer not null default 0
);
insert into public.achievements (key, name, description, metric, threshold, xp_reward, token_reward, glory_title, sort) values
  ('first_match', 'Primer partido', 'Completa tu primer partido', 'matches', 1, 50, 5, 'Debutante', 1),
  ('own_team', 'Equipo propio', 'Crea tu equipo', 'teams_created', 1, 50, 5, 'Fundador', 2),
  ('three_sports', 'Todoterreno', 'Juega 3 deportes distintos', 'sports', 3, 150, 15, 'Todoterreno', 3),
  ('five_friends', 'Buen vestuario', 'Suma 5 amigos', 'friends', 5, 100, 10, 'Alma del Equipo', 4),
  ('month_streak', 'Mes completo', 'Juega 4 semanas seguidas', 'week_streak', 4, 200, 20, 'Inagotable', 5),
  ('week_of_fire', 'Semana encendida', 'Entra 7 días seguidos', 'day_streak', 7, 50, 5, 'Encendido', 6),
  ('early_bird', 'Madrugador', 'Juega 3 partidos antes de las 8:00', 'early_matches', 3, 100, 10, 'Madrugador', 7),
  ('synthetic_king', 'Rey del Sintético', 'Juega 10 partidos en sintético', 'synthetic_matches', 10, 200, 20, 'Rey del Sintético', 8),
  ('tournament_player', 'Competidor', 'Termina un torneo', 'tournaments', 1, 100, 10, 'Competidor', 9),
  ('unbeaten', 'Capitán Invicto', 'Gana 3 partidos de torneo sin perder como capitán', 'unbeaten_captain', 3, 300, 30, 'Capitán Invicto', 10);

create table public.player_achievements (
  player_id uuid not null references public.profiles (id) on delete cascade,
  achievement_key text not null references public.achievements (key) on delete cascade,
  unlocked_at timestamptz not null default now(),
  primary key (player_id, achievement_key)
);

-- Libro contable de fichas. field_id null = fichas de la plataforma, válidas en cualquier cancha participante.
-- Las de una cancha solo sirven en ella: así un anfitrión no puede emitir fichas a costa de otro.
create table public.reward_tokens (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.profiles (id) on delete cascade,
  field_id uuid references public.fields (id) on delete cascade,
  amount integer not null check (amount <> 0),
  reason text not null,
  created_at timestamptz not null default now()
);
create index on public.reward_tokens (player_id, field_id);
create table public.field_rewards (
  id uuid primary key default gen_random_uuid(),
  field_id uuid not null references public.fields (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 3 and 60),
  kind text not null check (kind in ('discount', 'drink', 'gear', 'other')),
  token_cost integer not null check (token_cost between 1 and 10000),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index on public.field_rewards (field_id);
create table public.reward_redemptions (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.profiles (id) on delete cascade,
  field_id uuid not null references public.fields (id) on delete cascade,
  reward_name text not null,
  token_cost integer not null,
  code text not null unique default upper(encode(extensions.gen_random_bytes(3), 'hex')),
  delivered_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.reward_redemptions (field_id, created_at desc);

create table public.daily_streaks (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  current integer not null default 1,
  best integer not null default 1,
  last_active date not null,
  -- true si hoy se salvó dentro de los días de gracia.
  rescued boolean not null default false
);

-- ---------------------------------------------------------------------------
create function private.level_for(xp integer)
returns integer language sql immutable set search_path = '' as $$
  select 1 + floor(sqrt(xp / 100.0))::integer;
$$;
create function private.add_xp(p_user uuid, p_amount integer)
returns void language plpgsql security definer set search_path = '' as $$
declare
  before_level integer;
  after_level integer;
begin
  select level into before_level from public.profiles where id = p_user for update;
  update public.profiles set xp_points = xp_points + p_amount, level = private.level_for(xp_points + p_amount) where id = p_user returning level into after_level;
  if after_level > before_level then
    perform private.notify(p_user, 'level_up', '¡Subiste al nivel ' || after_level || '!',
      case after_level when 4 then 'Tus alas ahora son de Plata.' when 8 then 'Tus alas ahora son de Oro.' when 12 then 'Eres Leyenda.' else 'Sigue jugando para mejorar tus alas.' end, '/perfil', true);
  end if;
end;
$$;
create function private.add_tokens(p_user uuid, p_field uuid, p_amount integer, p_reason text)
returns void language sql security definer set search_path = '' as $$
  insert into public.reward_tokens (player_id, field_id, amount, reason)
  select p_user, p_field, p_amount, p_reason where p_amount <> 0 and (select tokens_enabled from public.app_features_config where id = 1);
$$;

create function private.metric_value(p_user uuid, p_metric text)
returns bigint language sql stable security definer set search_path = '' as $$
  select case p_metric
    when 'matches' then (select matches_played from public.profiles where id = p_user)
    when 'week_streak' then (select streak_count from public.profiles where id = p_user)
    when 'day_streak' then (select best from public.daily_streaks where user_id = p_user)
    when 'teams_created' then (select count(*) from public.teams where captain_id = p_user)
    when 'friends' then (select count(*) from public.friendships where status = 'accepted' and p_user in (requester_id, addressee_id))
    when 'sports' then (select count(distinct f.sport) from public.bookings b join public.fields f on f.id = b.field_id where b.player_id = p_user and b.status = 'completed')
    when 'early_matches' then (select count(*) from public.bookings where player_id = p_user and status = 'completed' and start_time < '08:00')
    when 'synthetic_matches' then (select count(*) from public.bookings b join public.fields f on f.id = b.field_id where b.player_id = p_user and b.status = 'completed' and f.surface_type = 'synthetic')
    when 'tournaments' then (select count(distinct t.id) from public.tournaments t join public.tournament_teams tt on tt.tournament_id = t.id
      join public.team_members tm on tm.team_id = tt.team_id where tm.user_id = p_user and t.status = 'completed')
    when 'unbeaten_captain' then (
      select case when count(*) filter (where gf < ga) = 0 then count(*) filter (where gf > ga) else 0 end from (
        select m.home_score gf, m.away_score ga from public.tournament_matches m join public.teams t on t.id = m.home_team_id where t.captain_id = p_user and m.home_score is not null
        union all select m.away_score, m.home_score from public.tournament_matches m join public.teams t on t.id = m.away_team_id where t.captain_id = p_user and m.home_score is not null) r)
  end;
$$;
create function private.evaluate_achievements(p_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  a public.achievements;
begin
  for a in select * from public.achievements x where x.active
    and not exists (select 1 from public.player_achievements pa where pa.player_id = p_user and pa.achievement_key = x.key) order by sort
  loop
    if coalesce(private.metric_value(p_user, a.metric), 0) >= a.threshold then
      insert into public.player_achievements (player_id, achievement_key) values (p_user, a.key) on conflict do nothing;
      if found then
        perform private.notify(p_user, 'achievement', 'Logro: ' || a.name,
          a.description || coalesce('. Título desbloqueado: ' || a.glory_title, ''), '/perfil', true);
        perform private.add_xp(p_user, a.xp_reward);
        perform private.add_tokens(p_user, null, a.token_reward, 'Logro: ' || a.name);
      end if;
    end if;
  end loop;
end;
$$;

-- Premia un partido completado. El trigger solo dispara en el cambio a "completed", así que cuenta una vez.
create function private.award_match()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  cfg public.app_features_config;
  p public.profiles;
  f public.fields;
  week date := date_trunc('week', new.booking_date)::date;
  new_streak integer;
  streak_grew boolean;
begin
  select * into cfg from public.app_features_config where id = 1;
  select * into f from public.fields where id = new.field_id;
  if new.team_id is not null then
    update public.teams set matches_played = matches_played + 1,
      streak_count = case when last_match_week >= week then streak_count when last_match_week = week - 7 then streak_count + 1 else 1 end,
      last_match_week = greatest(last_match_week, week) where id = new.team_id;
  end if;
  -- Reservar tu propia cancha no da premios: sería una fábrica de cupones.
  if new.player_id is null or new.player_id in (select private.field_managers(new.field_id)) then return null; end if;

  select * into p from public.profiles where id = new.player_id for update;
  streak_grew := p.last_match_week is null or p.last_match_week < week;
  new_streak := case when not streak_grew then p.streak_count when p.last_match_week = week - 7 then p.streak_count + 1 else 1 end;
  update public.profiles set matches_played = matches_played + 1, streak_count = new_streak, last_match_week = greatest(last_match_week, week)
  where id = p.id;
  perform private.notify(p.id, 'match', '¡Buen partido!', 'Sumaste ' || cfg.xp_per_match || ' XP en ' || f.name || '.', '/perfil', true);
  perform private.add_xp(p.id, cfg.xp_per_match + case when streak_grew and new_streak > 1 then cfg.xp_per_week_streak else 0 end);
  if streak_grew and new_streak > 1 then
    perform private.notify(p.id, 'streak', new_streak || ' semanas seguidas jugando', 'Ganaste ' || cfg.xp_per_week_streak || ' XP extra.', '/perfil', true);
  end if;
  if f.tokens_enabled then perform private.add_tokens(p.id, f.id, f.tokens_per_match, 'Partido completado'); end if;

  if (p.matches_played + 1) % cfg.loyalty_matches = 0 then
    insert into public.coupons (player_id, milestone, discount_percent, max_hours, expires_at)
    values (p.id, p.matches_played + 1, cfg.coupon_percent, cfg.coupon_max_hours, now() + make_interval(days => cfg.coupon_valid_days))
    on conflict do nothing;
    if found then
      perform private.notify(p.id, 'coupon', case when cfg.coupon_percent = 100 then '¡Te ganaste una cancha gratis!' else '¡Te ganaste un cupón!' end,
        (p.matches_played + 1) || ' partidos jugados. Tu cupón del ' || cfg.coupon_percent || '% ya está en tu perfil.', '/perfil', true);
    end if;
  end if;
  perform private.evaluate_achievements(p.id);
  return null;
end;
$$;
create trigger bookings_completed after update of status on public.bookings for each row
  when (new.status = 'completed' and old.status = 'confirmed') execute function private.award_match();

create function public.complete_booking(p_booking uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  b public.bookings;
begin
  select * into b from public.bookings where id = p_booking for update;
  if not found or not private.manages_field(b.field_id) then raise exception 'No autorizado' using errcode = '42501'; end if;
  if b.status <> 'confirmed' or b.booking_date + b.end_time > private.local_now() then
    raise exception 'Podrás completarla cuando termine el partido' using errcode = '22023';
  end if;
  update public.bookings set status = 'completed' where id = p_booking;
end;
$$;

create function private.award_tournament()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  member record;
begin
  for member in select distinct tm.user_id, tm.team_id = new.champion_team_id as won
    from public.tournament_teams tt join public.team_members tm on tm.team_id = tt.team_id where tt.tournament_id = new.id
  loop
    perform private.add_xp(member.user_id, (select xp_per_tournament from public.app_features_config where id = 1));
    perform private.notify(member.user_id, 'tournament', case when member.won then '¡Campeones de ' || new.name || '!' else 'Terminó ' || new.name end,
      'Sumaste XP por completar el torneo.', '/torneo/' || new.id, true);
    perform private.evaluate_achievements(member.user_id);
  end loop;
  return null;
end;
$$;
create trigger tournaments_completed after update of status on public.tournaments for each row
  when (new.status = 'completed' and old.status = 'in_progress') execute function private.award_tournament();

create function private.on_social_progress()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'teams' then
    perform private.evaluate_achievements(new.captain_id);
  else
    perform private.evaluate_achievements(new.requester_id);
    perform private.evaluate_achievements(new.addressee_id);
  end if;
  return null;
end;
$$;
create trigger teams_achievements after insert on public.teams for each row when (new.captain_id is not null) execute function private.on_social_progress();
create trigger friends_achievements after update of status on public.friendships for each row when (new.status = 'accepted') execute function private.on_social_progress();

-- ---------------------------------------------------------------------------
-- Mascota: se enciende al abrir la app. La fecha la pone el servidor.
-- ---------------------------------------------------------------------------
create function public.daily_check_in()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  cfg public.app_features_config;
  s public.daily_streaks;
  today date := private.local_now()::date;
  gap integer;
begin
  if auth.uid() is null then raise exception 'No autorizado' using errcode = '42501'; end if;
  select * into cfg from public.app_features_config where id = 1;
  if not cfg.streak_enabled then return jsonb_build_object('enabled', false); end if;
  insert into public.daily_streaks (user_id, last_active) values (auth.uid(), today) on conflict do nothing;
  if not found then
    select * into s from public.daily_streaks where user_id = auth.uid() for update;
    gap := today - s.last_active;
    if gap > 0 then
      update public.daily_streaks set
        current = case when gap <= 1 + cfg.streak_grace_days then s.current + 1 else 1 end,
        best = greatest(s.best, case when gap <= 1 + cfg.streak_grace_days then s.current + 1 else 1 end),
        rescued = gap > 1 and gap <= 1 + cfg.streak_grace_days,
        last_active = today where user_id = auth.uid();
    end if;
  end if;
  if coalesce(gap, 1) > 0 then
    select * into s from public.daily_streaks where user_id = auth.uid();
    if s.current % cfg.streak_reward_days = 0 and cfg.streak_reward_tokens > 0 and cfg.tokens_enabled then
      perform private.add_tokens(auth.uid(), null, cfg.streak_reward_tokens, 'Racha de ' || s.current || ' días');
      perform private.notify(auth.uid(), 'streak', s.current || ' días con ' || cfg.streak_mascot_name, 'Ganaste ' || cfg.streak_reward_tokens || ' fichas.', '/perfil', true);
    end if;
    perform private.evaluate_achievements(auth.uid());
  end if;
  select * into s from public.daily_streaks where user_id = auth.uid();
  return jsonb_build_object('enabled', true, 'name', cfg.streak_mascot_name, 'current', s.current, 'best', s.best, 'rescued', s.rescued,
    'days_to_reward', cfg.streak_reward_days - s.current % cfg.streak_reward_days, 'reward_tokens', cfg.streak_reward_tokens);
end;
$$;

-- ---------------------------------------------------------------------------
-- Fichas
-- ---------------------------------------------------------------------------
create function public.my_token_balances()
returns table (field_id uuid, field_name text, balance bigint) language sql stable security definer set search_path = '' as $$
  select t.field_id, f.name, sum(t.amount) from public.reward_tokens t left join public.fields f on f.id = t.field_id
  where t.player_id = auth.uid() group by t.field_id, f.name having sum(t.amount) > 0 order by t.field_id nulls first;
$$;
create function public.redeem_reward(p_reward uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare
  r public.field_rewards;
  local_balance integer;
  global_balance integer;
  from_local integer;
  new_code text;
begin
  perform private.require_verified();
  perform 1 from public.profiles where id = auth.uid() for update; -- serializa canjes del mismo jugador
  select rw.* into r from public.field_rewards rw join public.fields f on f.id = rw.field_id
  where rw.id = p_reward and rw.active and f.status = 'active' and f.tokens_enabled and (select tokens_enabled from public.app_features_config where id = 1);
  if not found then raise exception 'Esta recompensa no está disponible' using errcode = '22023'; end if;
  select coalesce(sum(amount) filter (where field_id = r.field_id), 0), coalesce(sum(amount) filter (where field_id is null), 0)
  into local_balance, global_balance from public.reward_tokens where player_id = auth.uid();
  if local_balance + global_balance < r.token_cost then raise exception 'Te faltan % fichas', r.token_cost - local_balance - global_balance using errcode = '22023'; end if;
  from_local := least(local_balance, r.token_cost);
  if from_local > 0 then insert into public.reward_tokens (player_id, field_id, amount, reason) values (auth.uid(), r.field_id, -from_local, 'Canje: ' || r.name); end if;
  if r.token_cost > from_local then insert into public.reward_tokens (player_id, field_id, amount, reason) values (auth.uid(), null, from_local - r.token_cost, 'Canje: ' || r.name); end if;
  insert into public.reward_redemptions (player_id, field_id, reward_name, token_cost) values (auth.uid(), r.field_id, r.name, r.token_cost) returning code into new_code;
  perform private.notify(m, 'reward', 'Canje por entregar', r.name || ' · código ' || new_code, '/anfitrion') from private.field_managers(r.field_id) m;
  return new_code;
end;
$$;
create function public.deliver_redemption(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.reward_redemptions set delivered_at = now() where id = p_id and delivered_at is null and private.manages_field(field_id);
  if not found then raise exception 'No autorizado o ya entregado' using errcode = '42501'; end if;
end;
$$;

create function public.set_glory_title(p_title text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_title is not null and not exists (select 1 from public.player_achievements pa join public.achievements a on a.key = pa.achievement_key
    where pa.player_id = auth.uid() and a.glory_title = p_title) then raise exception 'Aún no has ganado ese título' using errcode = '42501'; end if;
  update public.profiles set glory_title = p_title where id = auth.uid();
end;
$$;

-- ---------------------------------------------------------------------------
alter table public.achievements enable row level security;
alter table public.player_achievements enable row level security;
alter table public.reward_tokens enable row level security;
alter table public.field_rewards enable row level security;
alter table public.reward_redemptions enable row level security;
alter table public.daily_streaks enable row level security;
grant select on public.achievements, public.player_achievements, public.reward_tokens, public.field_rewards, public.reward_redemptions, public.daily_streaks to authenticated;
grant update (name, description, threshold, xp_reward, token_reward, glory_title, active) on public.achievements to authenticated;
grant insert (field_id, name, kind, token_cost, active), update (name, kind, token_cost, active), delete on public.field_rewards to authenticated;

create policy "Ver logros" on public.achievements for select to authenticated using (true);
create policy "Admin edita logros" on public.achievements for update to authenticated using ((select private.admin_unlocked())) with check ((select private.admin_unlocked()));
create policy "Ver logros de jugadores" on public.player_achievements for select to authenticated using (true);
create policy "Mis fichas" on public.reward_tokens for select to authenticated using (player_id = (select auth.uid()));
create policy "Ver recompensas" on public.field_rewards for select to authenticated using (active or private.manages_field(field_id));
create policy "Anfitrión gestiona recompensas" on public.field_rewards for all to authenticated using (private.manages_field(field_id)) with check (private.manages_field(field_id));
create policy "Mis canjes o los de mi cancha" on public.reward_redemptions for select to authenticated using (player_id = (select auth.uid()) or private.manages_field(field_id));
create policy "Mi racha" on public.daily_streaks for select to authenticated using (user_id = (select auth.uid()));
create trigger achievements_audit after update on public.achievements for each row execute function private.audit_columns('threshold', 'xp_reward', 'token_reward', 'active');

grant execute on function public.complete_booking(uuid), public.daily_check_in(), public.my_token_balances(), public.redeem_reward(uuid),
  public.deliver_redemption(uuid), public.set_glory_title(text) to authenticated;
