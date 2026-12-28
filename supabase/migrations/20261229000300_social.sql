-- Amigos, equipos, campeonatos y chat.

-- ---------------------------------------------------------------------------
-- Amigos
-- ---------------------------------------------------------------------------
create table public.friendships (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.profiles (id) on delete cascade,
  addressee_id uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  check (requester_id <> addressee_id)
);
create unique index friendships_pair on public.friendships (least(requester_id, addressee_id), greatest(requester_id, addressee_id));
create index on public.friendships (addressee_id);

create function private.are_friends(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.friendships where status = 'accepted'
    and least(requester_id, addressee_id) = least(a, b) and greatest(requester_id, addressee_id) = greatest(a, b));
$$;

create function public.search_players(p_query text)
returns setof public.player_cards language sql stable security definer set search_path = '' as $$
  select * from public.player_cards
  where char_length(ltrim(btrim(p_query), '@')) >= 2 and id <> auth.uid()
    and starts_with(username, lower(ltrim(btrim(p_query), '@')))
  order by username limit 15;
$$;

create function public.send_friend_request(p_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  existing public.friendships;
begin
  if auth.uid() is null or p_user = auth.uid() then raise exception 'No autorizado' using errcode = '42501'; end if;
  select * into existing from public.friendships
  where least(requester_id, addressee_id) = least(p_user, auth.uid()) and greatest(requester_id, addressee_id) = greatest(p_user, auth.uid());
  if found then
    -- Si la otra persona ya te había invitado, esto equivale a aceptar.
    if existing.addressee_id = auth.uid() and existing.status = 'pending' then perform public.respond_friend_request(existing.id, true); end if;
    return;
  end if;
  if (select count(*) from public.friendships where requester_id = auth.uid() and status = 'pending') >= 50 then
    raise exception 'Tienes demasiadas solicitudes pendientes' using errcode = '22023';
  end if;
  insert into public.friendships (requester_id, addressee_id) values (auth.uid(), p_user);
  perform private.notify(p_user, 'friend', 'Nueva solicitud de amistad', (select coalesce('@' || username, full_name, 'Un jugador') from public.profiles where id = auth.uid()), '/comunidad');
end;
$$;

create function public.respond_friend_request(p_id uuid, p_accept boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  f public.friendships;
begin
  select * into f from public.friendships where id = p_id and addressee_id = auth.uid() and status = 'pending' for update;
  if not found then raise exception 'Esa solicitud ya no existe' using errcode = 'P0002'; end if;
  if not p_accept then delete from public.friendships where id = p_id; return; end if;
  update public.friendships set status = 'accepted' where id = p_id;
  perform private.notify(f.requester_id, 'friend', 'Aceptaron tu solicitud', (select coalesce('@' || username, full_name, 'Un jugador') from public.profiles where id = auth.uid()), '/comunidad');
end;
$$;

-- Amigos, si están en línea y en qué cancha juegan ahora (solo si comparten su actividad).
create function public.my_friends()
returns table (friendship_id uuid, status text, incoming boolean, id uuid, full_name text, username text, avatar_url text, level integer,
  accent_color text, online boolean, playing_at text)
language sql stable security definer set search_path = '' as $$
  select f.id, f.status, f.addressee_id = auth.uid(), p.id, p.full_name, p.username, p.avatar_url, p.level, p.accent_color,
    f.status = 'accepted' and p.share_activity and coalesce(p.last_seen_at > now() - interval '3 minutes', false),
    case when f.status = 'accepted' and p.share_activity then (
      select fl.name from public.bookings b join public.fields fl on fl.id = b.field_id
      where b.player_id = p.id and b.status = 'confirmed'
        and private.local_now() between b.booking_date + b.start_time and b.booking_date + b.end_time limit 1) end
  from public.friendships f
  join public.profiles p on p.id = case when f.requester_id = auth.uid() then f.addressee_id else f.requester_id end
  where auth.uid() in (f.requester_id, f.addressee_id)
  order by 10 desc, p.username;
$$;

create function public.heartbeat()
returns void language sql security definer set search_path = '' as $$
  update public.profiles set last_seen_at = now() where id = auth.uid();
$$;

-- ---------------------------------------------------------------------------
-- Equipos
-- ---------------------------------------------------------------------------
create table public.teams (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 40),
  crest_url text check (private.is_safe_url(crest_url)),
  sport text not null check (sport in ('football', 'basketball', 'volleyball', 'padel', 'tennis', 'other')),
  captain_id uuid references public.profiles (id) on delete set null,
  invite_code text not null unique default encode(extensions.gen_random_bytes(9), 'hex'),
  matches_played integer not null default 0,
  streak_count integer not null default 0,
  last_match_week date,
  created_at timestamptz not null default now()
);
create table public.team_members (
  team_id uuid not null references public.teams (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (team_id, user_id)
);
create index on public.team_members (user_id);
alter table public.bookings add foreign key (team_id) references public.teams (id) on delete set null;

create function private.in_team(p_team uuid, p_user uuid default auth.uid())
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.team_members where team_id = p_team and user_id = p_user);
$$;
create function private.is_captain(p_team uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.teams where id = p_team and captain_id = auth.uid());
$$;
create function private.check_booking_team()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not private.in_team(new.team_id, new.player_id) then raise exception 'No perteneces a ese equipo' using errcode = '42501'; end if;
  return new;
end;
$$;
create trigger bookings_team before insert on public.bookings for each row when (new.team_id is not null) execute function private.check_booking_team();

-- ---------------------------------------------------------------------------
-- Campeonatos
-- ---------------------------------------------------------------------------
create table public.tournaments (
  id uuid primary key default gen_random_uuid(),
  organizer_id uuid not null references public.profiles (id) on delete restrict,
  field_id uuid references public.fields (id) on delete set null,
  name text not null check (char_length(btrim(name)) between 3 and 80),
  description text not null default '' check (char_length(description) <= 1000),
  sport text not null check (sport in ('football', 'basketball', 'volleyball', 'padel', 'tennis', 'other')),
  format text not null check (format in ('league', 'knockout')),
  max_teams integer not null check (max_teams between 2 and 32),
  entry_fee numeric(10, 2) not null default 0 check (entry_fee >= 0),
  prize text not null default '' check (char_length(prize) <= 200),
  start_date date not null,
  end_date date not null,
  status text not null default 'open' check (status in ('open', 'in_progress', 'completed', 'cancelled')),
  champion_team_id uuid references public.teams (id) on delete set null,
  created_at timestamptz not null default now(),
  check (end_date >= start_date)
);
create table public.tournament_teams (
  tournament_id uuid not null references public.tournaments (id) on delete cascade,
  team_id uuid not null references public.teams (id) on delete cascade,
  paid boolean not null default false,
  registered_at timestamptz not null default now(),
  primary key (tournament_id, team_id)
);
create index on public.tournament_teams (team_id);
create table public.tournament_matches (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments (id) on delete cascade,
  round integer not null,
  position integer not null,
  home_team_id uuid references public.teams (id) on delete set null,
  away_team_id uuid references public.teams (id) on delete set null,
  home_score integer check (home_score between 0 and 999),
  away_score integer check (away_score between 0 and 999),
  played_at timestamptz,
  unique (tournament_id, round, position)
);
create function private.organizes(p_tournament uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.tournaments t where t.id = p_tournament and (t.organizer_id = auth.uid() or private.admin_unlocked()));
$$;

-- ---------------------------------------------------------------------------
-- Chat
-- ---------------------------------------------------------------------------
create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('direct', 'field', 'team', 'tournament', 'support')),
  field_id uuid references public.fields (id) on delete cascade,
  player_id uuid references public.profiles (id) on delete cascade,
  team_id uuid unique references public.teams (id) on delete cascade,
  tournament_id uuid unique references public.tournaments (id) on delete cascade,
  direct_key text unique,
  last_message_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (field_id, player_id)
);
create unique index one_support_chat on public.conversations (player_id) where kind = 'support';
create table public.conversation_members (
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  last_read_at timestamptz not null default now(),
  primary key (conversation_id, user_id)
);
create index on public.conversation_members (user_id);
create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  sender_id uuid references public.profiles (id) on delete set null,
  is_bot boolean not null default false,
  body text not null default '' check (char_length(body) <= 2000),
  image_path text,
  created_at timestamptz not null default clock_timestamp(),
  check (btrim(body) <> '' or image_path is not null)
);
create index on public.messages (conversation_id, created_at desc);
create index on public.messages (sender_id, created_at desc);

create function private.in_conversation(p_conversation uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.conversation_members where conversation_id = p_conversation and user_id = auth.uid());
$$;

-- El chat de equipo y de torneo sigue siempre a sus integrantes.
create function private.sync_team_chat()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    insert into public.conversation_members (conversation_id, user_id)
    select c.id, new.user_id from public.conversations c
    where c.team_id = new.team_id or c.tournament_id in (select tournament_id from public.tournament_teams where team_id = new.team_id)
    on conflict do nothing;
  else
    delete from public.conversation_members m using public.conversations c
    where m.conversation_id = c.id and m.user_id = old.user_id and (
      c.team_id = old.team_id
      or (c.tournament_id in (select tournament_id from public.tournament_teams where team_id = old.team_id)
        and not exists (select 1 from public.tournaments t where t.id = c.tournament_id and t.organizer_id = old.user_id)
        and not exists (select 1 from public.tournament_teams tt join public.team_members tm on tm.team_id = tt.team_id
                        where tt.tournament_id = c.tournament_id and tm.user_id = old.user_id)));
  end if;
  return null;
end;
$$;
create trigger team_members_chat after insert or delete on public.team_members for each row execute function private.sync_team_chat();

create function private.sync_tournament_chat()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    insert into public.conversation_members (conversation_id, user_id)
    select c.id, tm.user_id from public.conversations c join public.team_members tm on tm.team_id = new.team_id
    where c.tournament_id = new.tournament_id on conflict do nothing;
  else
    delete from public.conversation_members m using public.conversations c, public.tournaments t
    where c.tournament_id = old.tournament_id and t.id = old.tournament_id and m.conversation_id = c.id and m.user_id <> t.organizer_id
      and not exists (select 1 from public.tournament_teams tt join public.team_members tm on tm.team_id = tt.team_id
                      where tt.tournament_id = old.tournament_id and tm.user_id = m.user_id);
  end if;
  return null;
end;
$$;
create trigger tournament_teams_chat after insert or delete on public.tournament_teams for each row execute function private.sync_tournament_chat();

create function private.sync_staff_chat()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    insert into public.conversation_members (conversation_id, user_id)
    select id, new.user_id from public.conversations where field_id = new.field_id on conflict do nothing;
  else
    delete from public.conversation_members m using public.conversations c
    where c.field_id = old.field_id and m.conversation_id = c.id and m.user_id = old.user_id and c.player_id <> old.user_id;
  end if;
  return null;
end;
$$;
create trigger field_staff_chat after insert or delete on public.field_staff for each row execute function private.sync_staff_chat();

create function private.field_chat(p_field uuid, p_player uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  cid uuid;
begin
  insert into public.conversations (kind, field_id, player_id) values ('field', p_field, p_player)
  on conflict (field_id, player_id) do update set field_id = excluded.field_id returning id into cid;
  insert into public.conversation_members (conversation_id, user_id)
  select cid, p_player union select cid, m from private.field_managers(p_field) m on conflict do nothing;
  return cid;
end;
$$;

-- Jugador -> cancha, o anfitrión -> un jugador que reservó allí.
create function public.open_field_chat(p_field uuid, p_player uuid default null)
returns uuid language plpgsql security definer set search_path = '' as $$
begin
  if p_player is null or p_player = auth.uid() then
    if not exists (select 1 from public.fields where id = p_field and status = 'active') then raise exception 'La cancha no está disponible' using errcode = 'P0002'; end if;
    return private.field_chat(p_field, auth.uid());
  end if;
  if not private.manages_field(p_field) or not exists (select 1 from public.bookings where field_id = p_field and player_id = p_player) then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  return private.field_chat(p_field, p_player);
end;
$$;

create function public.open_direct_chat(p_user uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  cid uuid;
begin
  if not private.are_friends(auth.uid(), p_user) then raise exception 'Solo puedes escribir a tus amigos' using errcode = '42501'; end if;
  insert into public.conversations (kind, direct_key) values ('direct', least(auth.uid(), p_user)::text || ':' || greatest(auth.uid(), p_user)::text)
  on conflict (direct_key) do update set direct_key = excluded.direct_key returning id into cid;
  insert into public.conversation_members (conversation_id, user_id) values (cid, auth.uid()), (cid, p_user) on conflict do nothing;
  return cid;
end;
$$;

-- "Negociar plan multi-cancha": abre un chat con los administradores.
create function public.open_support_chat(p_first_message text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  cid uuid;
begin
  insert into public.conversations (kind, player_id) values ('support', auth.uid())
  on conflict (player_id) where kind = 'support' do update set player_id = excluded.player_id returning id into cid;
  insert into public.conversation_members (conversation_id, user_id)
  select cid, auth.uid() union select cid, id from public.profiles where role = 'admin' on conflict do nothing;
  if nullif(btrim(p_first_message), '') is not null then perform public.send_message(cid, p_first_message); end if;
  return cid;
end;
$$;
-- Quien deja de ser admin pierde los chats de soporte; quien empieza, los recibe.
create function private.sync_support_chats()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.role = 'admin' then
    insert into public.conversation_members (conversation_id, user_id) select id, new.id from public.conversations where kind = 'support' on conflict do nothing;
  elsif old.role = 'admin' then
    delete from public.conversation_members m using public.conversations c
    where c.id = m.conversation_id and c.kind = 'support' and m.user_id = new.id and c.player_id <> new.id;
  end if;
  return null;
end;
$$;
create trigger profiles_support_chats after update of role on public.profiles for each row
  when (old.role is distinct from new.role) execute function private.sync_support_chats();

create function public.send_message(p_conversation uuid, p_body text default '', p_image_path text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  new_id uuid;
begin
  if not private.in_conversation(p_conversation) then raise exception 'No autorizado' using errcode = '42501'; end if;
  if (select count(*) from public.messages where sender_id = auth.uid() and created_at > now() - interval '1 minute') >= 30 then
    raise exception 'Vas muy rápido. Espera un momento.' using errcode = '22023';
  end if;
  if p_image_path is not null and p_image_path not like p_conversation::text || '/' || auth.uid()::text || '/%' then
    raise exception 'Imagen no válida' using errcode = '22023';
  end if;
  insert into public.messages (conversation_id, sender_id, body, image_path) values (p_conversation, auth.uid(), btrim(coalesce(p_body, '')), p_image_path) returning id into new_id;
  update public.conversations set last_message_at = now() where id = p_conversation;
  update public.conversation_members set last_read_at = clock_timestamp() where conversation_id = p_conversation and user_id = auth.uid();
  return new_id;
end;
$$;

create function public.mark_conversation_read(p_conversation uuid)
returns void language sql security definer set search_path = '' as $$
  update public.conversation_members set last_read_at = clock_timestamp() where conversation_id = p_conversation and user_id = auth.uid();
$$;

create function public.my_conversations()
returns table (id uuid, kind text, title text, image_url text, team_id uuid, field_id uuid, tournament_id uuid, other_user_id uuid,
  last_message_at timestamptz, last_message text, unread integer)
language sql stable security definer set search_path = '' as $$
  select c.id, c.kind,
    case c.kind
      when 'team' then t.name when 'tournament' then tr.name
      when 'field' then case when c.player_id = auth.uid() then f.name else coalesce(pl.full_name, '@' || pl.username, 'Jugador') || ' · ' || f.name end
      when 'support' then case when c.player_id = auth.uid() then 'Soporte CanchaYa' else 'Soporte: ' || coalesce(pl.full_name, '@' || pl.username, 'Usuario') end
      else coalesce(o.full_name, '@' || o.username, 'Jugador') end,
    case c.kind when 'team' then t.crest_url when 'field' then f.photos_json ->> 0 when 'direct' then o.avatar_url end,
    c.team_id, c.field_id, c.tournament_id, o.id, c.last_message_at,
    (select case when m.body <> '' then left(m.body, 120) else 'Foto' end from public.messages m where m.conversation_id = c.id order by m.created_at desc limit 1),
    (select count(*)::integer from public.messages m where m.conversation_id = c.id and m.created_at > me.last_read_at and m.sender_id is distinct from auth.uid())
  from public.conversation_members me
  join public.conversations c on c.id = me.conversation_id
  left join public.teams t on t.id = c.team_id
  left join public.tournaments tr on tr.id = c.tournament_id
  left join public.fields f on f.id = c.field_id
  left join public.profiles pl on pl.id = c.player_id
  left join public.conversation_members om on c.kind = 'direct' and om.conversation_id = c.id and om.user_id <> auth.uid()
  left join public.profiles o on o.id = om.user_id
  where me.user_id = auth.uid()
  order by c.last_message_at desc limit 200;
$$;

-- ---------------------------------------------------------------------------
-- Operaciones de equipo
-- ---------------------------------------------------------------------------
create function public.create_team(p_name text, p_sport text, p_crest_url text default null, p_members uuid[] default '{}')
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  tid uuid;
begin
  perform private.require_verified();
  if (select count(*) from public.teams where captain_id = auth.uid()) >= 10 then raise exception 'Ya capitaneas 10 equipos' using errcode = '22023'; end if;
  if exists (select 1 from unnest(p_members) m where not private.are_friends(auth.uid(), m)) then
    raise exception 'Solo puedes agregar directamente a tus amigos' using errcode = '42501';
  end if;
  insert into public.teams (name, sport, crest_url, captain_id) values (btrim(p_name), p_sport, p_crest_url, auth.uid()) returning id into tid;
  insert into public.conversations (kind, team_id) values ('team', tid);
  insert into public.team_members (team_id, user_id) select tid, auth.uid() union select tid, unnest(p_members);
  perform private.notify(m, 'team', 'Te sumaron a ' || btrim(p_name), 'Ya tienes acceso al chat del equipo.', '/equipo/' || tid) from unnest(p_members) m where m <> auth.uid();
  return tid;
end;
$$;

create function public.team_invite_code(p_team uuid)
returns text language sql stable security definer set search_path = '' as $$
  select invite_code from public.teams where id = p_team and private.in_team(p_team);
$$;
create function public.reset_team_invite(p_team uuid)
returns void language sql security definer set search_path = '' as $$
  update public.teams set invite_code = encode(extensions.gen_random_bytes(9), 'hex') where id = p_team and captain_id = auth.uid();
$$;
create function public.join_team(p_code text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  tid uuid;
begin
  perform private.require_verified();
  select id into tid from public.teams where invite_code = p_code for update;
  if tid is null then raise exception 'Ese enlace ya no es válido' using errcode = 'P0002'; end if;
  if (select count(*) from public.team_members where team_id = tid) >= 40 then raise exception 'El equipo está completo' using errcode = '22023'; end if;
  insert into public.team_members (team_id, user_id) values (tid, auth.uid()) on conflict do nothing;
  return tid;
end;
$$;
-- El capitán agrega amigos; cada quien puede salir; el capitán puede retirar a otros.
create function public.add_team_member(p_team uuid, p_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_captain(p_team) or not private.are_friends(auth.uid(), p_user) then raise exception 'Solo el capitán puede agregar a sus amigos' using errcode = '42501'; end if;
  insert into public.team_members (team_id, user_id) values (p_team, p_user) on conflict do nothing;
  perform private.notify(p_user, 'team', 'Te sumaron a ' || (select name from public.teams where id = p_team), '', '/equipo/' || p_team);
end;
$$;
create function public.remove_team_member(p_team uuid, p_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_user <> auth.uid() and not private.is_captain(p_team) then raise exception 'No autorizado' using errcode = '42501'; end if;
  delete from public.team_members where team_id = p_team and user_id = p_user;
  -- Si se va el capitán, hereda el miembro más antiguo.
  update public.teams t set captain_id = (select user_id from public.team_members where team_id = p_team order by joined_at, user_id limit 1)
  where t.id = p_team and t.captain_id = p_user;
end;
$$;
create function public.team_history(p_team uuid)
returns table (id uuid, booking_date date, start_time time, field_name text, status text)
language sql stable security definer set search_path = '' as $$
  select b.id, b.booking_date, b.start_time, f.name, b.status from public.bookings b join public.fields f on f.id = b.field_id
  where b.team_id = p_team and private.in_team(p_team) and b.status in ('confirmed', 'completed')
  order by b.booking_date desc, b.start_time desc limit 50;
$$;

-- ---------------------------------------------------------------------------
-- Operaciones de torneo
-- ---------------------------------------------------------------------------
create function public.create_tournament(p jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  tid uuid;
  fid uuid := (p ->> 'field_id')::uuid;
begin
  perform private.require_verified();
  -- Solo una cancha verificada (o un admin) puede cobrar inscripciones.
  if not private.admin_unlocked() and not exists (select 1 from public.fields where id = fid and owner_id = auth.uid() and status = 'active') then
    raise exception 'Necesitas una cancha verificada para crear torneos' using errcode = '42501';
  end if;
  if (p ->> 'start_date')::date < private.local_now()::date then raise exception 'La fecha de inicio ya pasó' using errcode = '22023'; end if;
  insert into public.tournaments (organizer_id, field_id, name, description, sport, format, max_teams, entry_fee, prize, start_date, end_date)
  values (auth.uid(), fid, btrim(p ->> 'name'), coalesce(p ->> 'description', ''), p ->> 'sport', p ->> 'format', (p ->> 'max_teams')::integer,
    coalesce((p ->> 'entry_fee')::numeric, 0), coalesce(p ->> 'prize', ''), (p ->> 'start_date')::date, (p ->> 'end_date')::date) returning id into tid;
  with c as (insert into public.conversations (kind, tournament_id) values ('tournament', tid) returning id)
  insert into public.conversation_members (conversation_id, user_id) select id, auth.uid() from c;
  return tid;
end;
$$;

create function public.join_tournament(p_tournament uuid, p_team uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  t public.tournaments;
begin
  perform private.require_verified();
  select * into t from public.tournaments where id = p_tournament for update;
  if not found or t.status <> 'open' then raise exception 'Las inscripciones están cerradas' using errcode = '22023'; end if;
  if not private.is_captain(p_team) then raise exception 'Solo el capitán puede inscribir al equipo' using errcode = '42501'; end if;
  if (select sport from public.teams where id = p_team) <> t.sport then raise exception 'El equipo juega otro deporte' using errcode = '22023'; end if;
  if (select count(*) from public.tournament_teams where tournament_id = t.id) >= t.max_teams then raise exception 'Ya no quedan cupos' using errcode = '22023'; end if;
  insert into public.tournament_teams (tournament_id, team_id, paid) values (t.id, p_team, t.entry_fee = 0) on conflict do nothing;
  perform private.notify(t.organizer_id, 'tournament', 'Nuevo equipo en ' || t.name, (select name from public.teams where id = p_team), '/torneo/' || t.id);
end;
$$;
create function public.leave_tournament(p_tournament uuid, p_team uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not (private.is_captain(p_team) or private.organizes(p_tournament))
     or (select status from public.tournaments where id = p_tournament) <> 'open' then raise exception 'No se puede retirar el equipo' using errcode = '42501'; end if;
  delete from public.tournament_teams where tournament_id = p_tournament and team_id = p_team;
end;
$$;
create function public.set_tournament_payment(p_tournament uuid, p_team uuid, p_paid boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.organizes(p_tournament) then raise exception 'No autorizado' using errcode = '42501'; end if;
  update public.tournament_teams set paid = p_paid where tournament_id = p_tournament and team_id = p_team;
end;
$$;
create function public.cancel_tournament(p_tournament uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.organizes(p_tournament) then raise exception 'No autorizado' using errcode = '42501'; end if;
  update public.tournaments set status = 'cancelled' where id = p_tournament and status in ('open', 'in_progress');
end;
$$;

-- Genera los partidos: todos contra todos, o llaves con descansos ("bye") si no es potencia de 2.
create function public.start_tournament(p_tournament uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  t public.tournaments;
  ids uuid[];
  n integer;
  size integer := 1;
  rounds integer := 0;
  r integer;
  i integer;
  home uuid;
  away uuid;
begin
  select * into t from public.tournaments where id = p_tournament for update;
  if not private.organizes(p_tournament) then raise exception 'No autorizado' using errcode = '42501'; end if;
  if t.status <> 'open' then raise exception 'El torneo ya empezó' using errcode = '22023'; end if;
  select array_agg(team_id order by random()) into ids from public.tournament_teams where tournament_id = t.id and paid;
  n := coalesce(array_length(ids, 1), 0);
  if n < 2 then raise exception 'Hacen falta al menos 2 equipos con la inscripción pagada' using errcode = '22023'; end if;
  delete from public.tournament_teams where tournament_id = t.id and not paid;

  if t.format = 'league' then
    -- Método del círculo: nadie juega dos veces en la misma jornada.
    if n % 2 = 1 then ids := ids || null::uuid; n := n + 1; end if;
    for r in 1..n - 1 loop
      for i in 1..n / 2 loop
        home := ids[i]; away := ids[n + 1 - i];
        if home is not null and away is not null then
          insert into public.tournament_matches (tournament_id, round, position, home_team_id, away_team_id) values (t.id, r, i, home, away);
        end if;
      end loop;
      ids := ids[1:1] || ids[n:n] || ids[2:n - 1];
    end loop;
  else
    while size < n loop size := size * 2; rounds := rounds + 1; end loop;
    for r in 1..rounds loop
      for i in 1..size / power(2, r)::integer loop
        insert into public.tournament_matches (tournament_id, round, position) values (t.id, r, i);
      end loop;
    end loop;
    -- El partido i enfrenta a ids[i] con ids[size + 1 - i]; si no hay rival, avanza directo.
    for i in 1..size / 2 loop
      update public.tournament_matches set home_team_id = ids[i], away_team_id = ids[size + 1 - i] where tournament_id = t.id and round = 1 and position = i;
      if ids[size + 1 - i] is null then
        update public.tournament_matches set played_at = now() where tournament_id = t.id and round = 1 and position = i;
        perform private.advance_team(t.id, 1, i, ids[i]);
      end if;
    end loop;
  end if;
  update public.tournaments set status = 'in_progress' where id = t.id;
  perform private.notify(tm.user_id, 'tournament', 'Empieza ' || t.name, 'Ya puedes ver tus partidos.', '/torneo/' || t.id)
  from public.team_members tm join public.tournament_teams tt on tt.team_id = tm.team_id where tt.tournament_id = t.id;
end;
$$;
create function private.advance_team(p_tournament uuid, p_round integer, p_position integer, p_team uuid)
returns void language sql security definer set search_path = '' as $$
  update public.tournament_matches set
    home_team_id = case when p_position % 2 = 1 then p_team else home_team_id end,
    away_team_id = case when p_position % 2 = 0 then p_team else away_team_id end
  where tournament_id = p_tournament and round = p_round + 1 and position = (p_position + 1) / 2;
$$;

create function public.record_match_result(p_match uuid, p_home integer, p_away integer)
returns void language plpgsql security definer set search_path = '' as $$
declare
  m public.tournament_matches;
  t public.tournaments;
  champion uuid;
begin
  select * into m from public.tournament_matches where id = p_match for update;
  if not found or not private.organizes(m.tournament_id) then raise exception 'No autorizado' using errcode = '42501'; end if;
  select * into t from public.tournaments where id = m.tournament_id for update;
  if t.status <> 'in_progress' or m.home_team_id is null or m.away_team_id is null then raise exception 'Este partido no se puede registrar' using errcode = '22023'; end if;
  if t.format = 'knockout' then
    if p_home = p_away then raise exception 'En llaves no hay empate: registra el resultado con penales' using errcode = '22023'; end if;
    if exists (select 1 from public.tournament_matches n where n.tournament_id = t.id and n.round = m.round + 1 and n.position = (m.position + 1) / 2 and n.played_at is not null) then
      raise exception 'La siguiente ronda ya se jugó' using errcode = '22023';
    end if;
  end if;
  update public.tournament_matches set home_score = p_home, away_score = p_away, played_at = now() where id = p_match;
  if t.format = 'knockout' then
    perform private.advance_team(t.id, m.round, m.position, case when p_home > p_away then m.home_team_id else m.away_team_id end);
  end if;
  if exists (select 1 from public.tournament_matches where tournament_id = t.id and played_at is null) then return; end if;

  if t.format = 'knockout' then
    select case when home_score > away_score then home_team_id else away_team_id end into champion
    from public.tournament_matches where tournament_id = t.id order by round desc limit 1;
  else
    select team into champion from (
      select home_team_id as team, home_score as gf, away_score as ga from public.tournament_matches where tournament_id = t.id
      union all select away_team_id, away_score, home_score from public.tournament_matches where tournament_id = t.id) r
    group by team order by sum(case when gf > ga then 3 when gf = ga then 1 else 0 end) desc, sum(gf - ga) desc, sum(gf) desc, team limit 1;
  end if;
  update public.tournaments set status = 'completed', champion_team_id = champion where id = t.id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Permisos y RLS
-- ---------------------------------------------------------------------------
alter table public.friendships enable row level security;
alter table public.teams enable row level security;
alter table public.team_members enable row level security;
alter table public.tournaments enable row level security;
alter table public.tournament_teams enable row level security;
alter table public.tournament_matches enable row level security;
alter table public.conversations enable row level security;
alter table public.conversation_members enable row level security;
alter table public.messages enable row level security;

-- invite_code queda fuera: solo se obtiene con team_invite_code().
grant select (id, name, crest_url, sport, captain_id, matches_played, streak_count, created_at), update (name, crest_url) on public.teams to authenticated;
grant select, delete on public.friendships to authenticated;
grant select on public.team_members, public.tournaments, public.tournament_teams, public.tournament_matches,
  public.conversations, public.conversation_members, public.messages to authenticated;
grant execute on function private.in_team(uuid, uuid), private.is_captain(uuid), private.in_conversation(uuid) to authenticated;

create policy "Mis amistades" on public.friendships for select to authenticated using ((select auth.uid()) in (requester_id, addressee_id));
create policy "Terminar amistad" on public.friendships for delete to authenticated using ((select auth.uid()) in (requester_id, addressee_id));
create policy "Ver equipos" on public.teams for select to authenticated using (true);
create policy "El capitán edita" on public.teams for update to authenticated using (captain_id = (select auth.uid())) with check (captain_id = (select auth.uid()));
create policy "Ver plantillas" on public.team_members for select to authenticated using (true);
create policy "Ver torneos" on public.tournaments for select to authenticated using (true);
create policy "Ver inscritos" on public.tournament_teams for select to authenticated using (true);
create policy "Ver partidos" on public.tournament_matches for select to authenticated using (true);
create policy "Mis conversaciones" on public.conversations for select to authenticated using (private.in_conversation(id));
create policy "Miembros de mis conversaciones" on public.conversation_members for select to authenticated using (private.in_conversation(conversation_id));
create policy "Mensajes de mis conversaciones" on public.messages for select to authenticated using (private.in_conversation(conversation_id));

grant execute on function public.search_players(text), public.send_friend_request(uuid), public.respond_friend_request(uuid, boolean), public.my_friends(),
  public.heartbeat(), public.open_field_chat(uuid, uuid), public.open_direct_chat(uuid), public.open_support_chat(text), public.send_message(uuid, text, text),
  public.mark_conversation_read(uuid), public.my_conversations(), public.create_team(text, text, text, uuid[]), public.team_invite_code(uuid), public.reset_team_invite(uuid),
  public.join_team(text), public.add_team_member(uuid, uuid), public.remove_team_member(uuid, uuid), public.team_history(uuid), public.create_tournament(jsonb),
  public.join_tournament(uuid, uuid), public.leave_tournament(uuid, uuid), public.set_tournament_payment(uuid, uuid, boolean), public.cancel_tournament(uuid),
  public.start_tournament(uuid), public.record_match_result(uuid, integer, integer) to authenticated;
