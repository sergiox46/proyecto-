-- Bienvenida con Flash, colores por nivel, accesorios del avatar y mensajes automáticos.

-- ---------------------------------------------------------------------------
-- Datos que pregunta Flash al empezar. player_cards no los expone: son privados.
-- ---------------------------------------------------------------------------
create function private.valid_sports(p_sports text[])
returns boolean language sql immutable set search_path = '' as $$
  select p_sports <@ array['football', 'basketball', 'volleyball', 'padel', 'tennis', 'other'];
$$;
alter table public.profiles
  add column sports text[] not null default '{}' check (private.valid_sports(sports)),
  add column location text check (char_length(location) between 1 and 80),
  add column age integer check (age between 10 and 99),
  add column onboarding_completed boolean not null default false,
  add column equipped_gear text[] not null default '{}' check (cardinality(equipped_gear) <= 3);
-- Permite "Ahora no" sin responder nada.
-- La restricción de sports se evalúa con los permisos de quien edita su perfil.
grant execute on function private.valid_sports(text[]) to authenticated;
grant update (onboarding_completed) on public.profiles to authenticated;

-- ---------------------------------------------------------------------------
-- Rangos: Bronce 1-4, Plata 5-9, Oro 10-19, Leyenda 20+. Mismos cortes que src/lib/levels.ts.
-- ---------------------------------------------------------------------------
create function private.tier_for(p_level integer)
returns text language sql immutable set search_path = '' as $$
  select case when p_level >= 20 then 'legend' when p_level >= 10 then 'gold' when p_level >= 5 then 'silver' else 'bronze' end;
$$;
alter table public.profiles drop constraint profiles_accent_color_check;
update public.profiles set accent_color = private.tier_for(level);
alter table public.profiles alter column accent_color set default 'bronze',
  add constraint profiles_accent_color_check check (accent_color in ('bronze', 'silver', 'gold', 'legend'));

-- El color solo cambia por esta función, que compara con el nivel real.
revoke update (accent_color) on public.profiles from authenticated;
create function public.set_profile_color(p_color text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  needed integer := case p_color when 'bronze' then 1 when 'silver' then 5 when 'gold' then 10 when 'legend' then 20 end;
begin
  if needed is null then raise exception 'Ese color no existe' using errcode = '22023'; end if;
  update public.profiles set accent_color = p_color where id = auth.uid() and level >= needed;
  if not found then raise exception 'Sube al nivel % para desbloquear este brillo', needed using errcode = '42501'; end if;
end;
$$;

create or replace function private.add_xp(p_user uuid, p_amount integer)
returns void language plpgsql security definer set search_path = '' as $$
declare
  before_level integer;
  after_level integer;
begin
  select level into before_level from public.profiles where id = p_user for update;
  update public.profiles set xp_points = xp_points + p_amount, level = private.level_for(xp_points + p_amount) where id = p_user returning level into after_level;
  if after_level > before_level then
    perform private.notify(p_user, 'level_up', '¡Subiste al nivel ' || after_level || '!',
      case when private.tier_for(after_level) = private.tier_for(before_level) then 'Sigue jugando para mejorar tus alas.'
        else case private.tier_for(after_level) when 'silver' then 'Tus alas ahora son de Plata.' when 'gold' then 'Tus alas ahora son de Oro.' else 'Eres Leyenda.' end
          || ' Desbloqueaste su color para tu perfil.' end, '/perfil', true);
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Accesorios. Cada uno se desbloquea con un deporte elegido o con un logro ganado.
-- ---------------------------------------------------------------------------
create table private.gear (
  id text primary key,
  label text not null,
  badge text not null,
  sport text,
  achievement_key text references public.achievements (key) on delete cascade,
  sort integer not null,
  check (num_nonnulls(sport, achievement_key) = 1)
);
insert into private.gear (id, label, badge, sport, achievement_key, sort) values
  ('ball_football', 'Balón de fútbol', '⚽', 'football', null, 1),
  ('ball_basketball', 'Balón de básquet', '🏀', 'basketball', null, 2),
  ('ball_volleyball', 'Balón de vóley', '🏐', 'volleyball', null, 3),
  ('racket_padel', 'Pala de pádel', '🏓', 'padel', null, 4),
  ('racket_tennis', 'Raqueta', '🎾', 'tennis', null, 5),
  ('bag', 'Mochila', '🎒', 'other', null, 6),
  ('shirt', 'Camiseta', '👕', null, 'first_match', 10),
  ('clipboard', 'Pizarra táctica', '📋', null, 'own_team', 11),
  ('shoes', 'Zapatillas', '👟', null, 'three_sports', 12),
  ('handshake', 'Buen vestuario', '🤝', null, 'five_friends', 13),
  ('bolt', 'Rayo', '⚡', null, 'month_streak', 14),
  ('fire', 'Fuego', '🔥', null, 'week_of_fire', 15),
  ('cap', 'Gorra', '🧢', null, 'early_bird', 16),
  ('crown', 'Corona', '👑', null, 'synthetic_king', 17),
  ('medal', 'Medalla', '🏅', null, 'tournament_player', 18),
  ('trophy', 'Copa', '🏆', null, 'unbeaten', 19);

create function public.my_gear()
returns table (id text, label text, badge text, hint text, unlocked boolean)
language sql stable security definer set search_path = '' as $$
  select g.id, g.label, g.badge, case when g.sport is null then a.description else 'Suma este deporte' end,
    case when g.sport is null then exists (select 1 from public.player_achievements pa where pa.player_id = p.id and pa.achievement_key = g.achievement_key)
      else g.sport = any (p.sports) end
  from private.gear g join public.profiles p on p.id = auth.uid() left join public.achievements a on a.key = g.achievement_key
  order by g.sort;
$$;
create function public.equip_gear(p_ids text[])
returns void language plpgsql security definer set search_path = '' as $$
declare
  wanted text[] := array(select distinct x from unnest(p_ids) x where x is not null);
begin
  if cardinality(wanted) > 3 then raise exception 'Puedes llevar hasta 3 accesorios' using errcode = '22023'; end if;
  if exists (select 1 from unnest(wanted) x where not exists (select 1 from public.my_gear() g where g.id = x and g.unlocked)) then
    raise exception 'Aún no desbloqueas ese accesorio' using errcode = '42501';
  end if;
  update public.profiles set equipped_gear = wanted where id = auth.uid();
end;
$$;
create function public.save_player_setup(p_sports text[], p_location text default null, p_age integer default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(cardinality(p_sports), 0) = 0 or not private.valid_sports(p_sports) then raise exception 'Elige al menos un deporte' using errcode = '22023'; end if;
  if p_age is not null and p_age not between 10 and 99 then raise exception 'Escribe una edad entre 10 y 99' using errcode = '22023'; end if;
  update public.profiles set sports = array(select distinct x from unnest(p_sports) x), location = nullif(left(btrim(p_location), 80), ''),
    age = p_age, onboarding_completed = true where id = auth.uid();
  -- Quitar un deporte quita también su accesorio.
  update public.profiles set equipped_gear = array(select e from unnest(equipped_gear) e join public.my_gear() g on g.id = e and g.unlocked) where id = auth.uid();
end;
$$;
grant execute on function public.set_profile_color(text), public.my_gear(), public.equip_gear(text[]), public.save_player_setup(text[], text, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- Mensajes automáticos de Flash. La plantilla global vive en app_features_config (solo la edita un admin
-- con el panel desbloqueado) y la de cada cancha en fields.chatbot_*, incluida en la membresía.
-- ---------------------------------------------------------------------------
alter table public.app_features_config
  add column retention_enabled boolean not null default true,
  add column retention_days integer not null default 3 check (retention_days between 1 and 30),
  add column retention_message text not null default '¡Hey, {nombre}! Hace {dias} días que no pisas la cancha. ¿Armamos reta hoy en {cancha}?'
    check (char_length(retention_message) between 5 and 500);
drop trigger app_features_audit on public.app_features_config;
create trigger app_features_audit after update on public.app_features_config for each row
  execute function private.audit_columns('streak_enabled', 'streak_mascot_name', 'streak_grace_days', 'streak_reward_days', 'streak_reward_tokens',
    'xp_per_match', 'xp_per_week_streak', 'xp_per_tournament', 'loyalty_matches', 'coupon_percent', 'coupon_max_hours',
    'coupon_valid_days', 'tokens_enabled', 'chatbot_enabled', 'retention_enabled', 'retention_days', 'retention_message');
update public.fields set chatbot_inactive_days = 30 where chatbot_inactive_days > 30;
alter table public.fields drop constraint fields_chatbot_inactive_days_check,
  add constraint fields_chatbot_inactive_days_check check (chatbot_inactive_days between 1 and 30);

create function private.fill_message(p_template text, p_name text, p_days integer, p_field text)
returns text language sql immutable set search_path = '' as $$
  select left(replace(replace(replace(p_template, '{dias}', p_days::text), '{cancha}', p_field), '{nombre}', p_name), 2000);
$$;
create function private.messaged_lately(p_player uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.chatbot_reminders where player_id = p_player and sent_at > now() - interval '6 days 12 hours');
$$;

-- Un solo mensaje por ausencia y como mucho uno por semana para cada persona. La plantilla de la cancha manda sobre la global.
create or replace function private.run_chatbot()
returns integer language plpgsql security definer set search_path = '' as $$
declare
  cfg public.app_features_config;
  today date := private.local_now()::date;
  t record;
  cid uuid;
  msg text;
  sent integer := 0;
begin
  select * into cfg from public.app_features_config where id = 1;
  if not cfg.chatbot_enabled then return 0; end if;
  -- 1. Canchas con membresía: a sus clientes frecuentes (2+ partidos), por el chat de la cancha.
  for t in
    select distinct on (p.id) f.id as field_id, f.name as field_name, f.chatbot_message, p.id as player_id,
      coalesce(split_part(p.full_name, ' ', 1), p.username, 'crack') as player_name, today - max(b.booking_date) as days
    from public.fields f
    join public.bookings b on b.field_id = f.id and b.status = 'completed'
    join public.profiles p on p.id = b.player_id and p.allow_reminders
    where f.status = 'active' and f.chatbot_enabled and private.is_member(f.owner_id) and not private.messaged_lately(p.id)
      and not exists (select 1 from public.bookings n where n.field_id = f.id and n.player_id = p.id and n.status in ('pending_advance', 'confirmed'))
    group by f.id, p.id
    having count(*) >= 2 and today - max(b.booking_date) between f.chatbot_inactive_days and 60
      and not exists (select 1 from private.chatbot_reminders r where r.field_id = f.id and r.player_id = p.id and r.sent_at::date > max(b.booking_date))
    order by p.id, max(b.booking_date) desc
  loop
    msg := private.fill_message(t.chatbot_message, t.player_name, t.days, t.field_name);
    cid := private.field_chat(t.field_id, t.player_id);
    insert into public.messages (conversation_id, sender_id, is_bot, body) values (cid, null, true, msg);
    update public.conversations set last_message_at = now() where id = cid;
    perform private.notify(t.player_id, 'reminder', t.field_name, left(msg, 300), '/cancha/' || t.field_id);
    insert into private.chatbot_reminders (field_id, player_id) values (t.field_id, t.player_id)
    on conflict (field_id, player_id) do update set sent_at = now();
    sent := sent + 1;
  end loop;
  -- 2. Plantilla global: a quien no reserva en ninguna cancha, con la última donde jugó.
  if not cfg.retention_enabled then return sent; end if;
  for t in
    select l.*, f.name as field_name from (
      select distinct on (p.id) p.id as player_id, coalesce(split_part(p.full_name, ' ', 1), p.username, 'crack') as player_name,
        b.field_id, b.booking_date, today - b.booking_date as days
      from public.profiles p join public.bookings b on b.player_id = p.id and b.status = 'completed'
      where p.allow_reminders and not private.messaged_lately(p.id)
        and not exists (select 1 from public.bookings n where n.player_id = p.id and n.status in ('pending_advance', 'confirmed'))
      order by p.id, b.booking_date desc, b.start_time desc) l
    join public.fields f on f.id = l.field_id and f.status = 'active' and not (f.chatbot_enabled and private.is_member(f.owner_id))
    where l.days between cfg.retention_days and 60
      and not exists (select 1 from private.chatbot_reminders r where r.player_id = l.player_id and r.sent_at::date > l.booking_date)
  loop
    perform private.notify(t.player_id, 'reminder', 'Flash te extraña en la cancha',
      left(private.fill_message(cfg.retention_message, t.player_name, t.days, t.field_name), 300), '/cancha/' || t.field_id);
    insert into private.chatbot_reminders (field_id, player_id) values (t.field_id, t.player_id)
    on conflict (field_id, player_id) do update set sent_at = now();
    sent := sent + 1;
  end loop;
  return sent;
end;
$$;
