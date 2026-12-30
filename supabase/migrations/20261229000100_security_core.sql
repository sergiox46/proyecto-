-- Candado del panel de administración, consenso entre admins y auditoría.
--
-- Todo se decide en el servidor. El cliente nunca declara "ya verifiqué el PIN" o "ya puse la huella":
--   * Biometría: Supabase Auth verifica la passkey y lo deja firmado en el JWT (claim amr).
--   * PIN: se compara aquí contra un hash bcrypt, con bloqueo por intentos.
create extension if not exists pgcrypto with schema extensions;

-- Denegar por defecto: cada tabla y función nueva necesita un GRANT explícito.
alter default privileges for role postgres revoke execute on functions from public;
alter default privileges for role postgres in schema public revoke execute on functions from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Columnas nuevas
-- ---------------------------------------------------------------------------
create function private.is_safe_url(url text)
returns boolean language sql immutable set search_path = '' as $$
  -- El segundo caso es el almacenamiento del Supabase local.
  select char_length(url) <= 2048 and url ~ '^(https://[^\s"<>]+|http://127\.0\.0\.1:54321/storage/[^\s"<>]+)$';
$$;

alter table public.profiles drop constraint profiles_avatar_url_check;
alter table public.profiles
  add constraint profiles_avatar_url_check check (private.is_safe_url(avatar_url)),
  add column username text unique check (username ~ '^[a-z0-9_]{3,20}$'),
  add column accent_color text not null default 'bib' check (accent_color in ('bib', 'sky', 'violet', 'rose', 'gold', 'turf')),
  add column glory_title text,
  add column last_seen_at timestamptz,
  add column share_activity boolean not null default true,
  add column allow_reminders boolean not null default true,
  add column last_match_week date,
  add column manually_verified boolean not null default false,
  -- Negocio del anfitrión
  add column max_fields integer not null default 1 check (max_fields between 1 and 100),
  add column hide_external_banners boolean not null default false,
  add column chatbot_addon_active boolean not null default false;

alter table public.platform_settings
  add column chatbot_addon_price_usd numeric(10, 2) not null default 5 check (chatbot_addon_price_usd >= 0),
  add column card_payments_enabled boolean not null default false,
  add column booking_hold_minutes integer not null default 120 check (booking_hold_minutes between 10 and 2880),
  add column timezone text not null default 'America/Guayaquil',
  add column safety_policy text not null default
    'CanchaYa conecta a jugadores con canchas; el servicio lo presta el anfitrión. Paga solo a canchas verificadas y con los datos que aparecen en esta pantalla, nunca con datos recibidos por chat. El anticipo se transfiere directamente al anfitrión, que responde por la reserva y por las devoluciones. Si algo no cuadra, no pagues y repórtalo.'
    check (char_length(safety_policy) between 20 and 5000);

create table public.app_features_config (
  id smallint primary key default 1 check (id = 1),
  -- Mascota de racha diaria
  streak_enabled boolean not null default true,
  streak_mascot_name text not null default 'Chispa' check (char_length(streak_mascot_name) between 1 and 30),
  streak_grace_days integer not null default 1 check (streak_grace_days between 0 and 7),
  streak_reward_days integer not null default 7 check (streak_reward_days between 1 and 365),
  streak_reward_tokens integer not null default 10 check (streak_reward_tokens between 0 and 1000),
  -- Experiencia
  xp_per_match integer not null default 100 check (xp_per_match between 0 and 10000),
  xp_per_week_streak integer not null default 50 check (xp_per_week_streak between 0 and 10000),
  xp_per_tournament integer not null default 300 check (xp_per_tournament between 0 and 10000),
  -- Lealtad
  loyalty_matches integer not null default 10 check (loyalty_matches between 1 and 100),
  coupon_percent integer not null default 100 check (coupon_percent between 1 and 100),
  coupon_max_hours integer not null default 1 check (coupon_max_hours between 1 and 4),
  coupon_valid_days integer not null default 60 check (coupon_valid_days between 1 and 365),
  -- Fichas y chatbot
  tokens_enabled boolean not null default true,
  chatbot_enabled boolean not null default true,
  updated_at timestamptz not null default now()
);
insert into public.app_features_config default values;
create trigger app_features_touch before update on public.app_features_config
  for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Auditoría inmutable. actor_id no es FK a propósito: el registro sobrevive a la cuenta.
-- ---------------------------------------------------------------------------
create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid,
  actor_role text,
  action text not null,
  entity_table text,
  entity_id uuid,
  old_data jsonb,
  new_data jsonb,
  ip_address inet,
  user_agent text,
  created_at timestamptz not null default now()
);
create index on public.audit_logs (created_at desc);
create index on public.audit_logs (actor_id);

create function private.audit(p_action text, p_table text default null, p_id uuid default null, p_old jsonb default null, p_new jsonb default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  headers jsonb := nullif(current_setting('request.headers', true), '')::jsonb;
  ip inet;
begin
  begin
    ip := btrim(split_part(headers ->> 'x-forwarded-for', ',', 1))::inet;
  exception when others then ip := null;
  end;
  insert into public.audit_logs (actor_id, actor_role, action, entity_table, entity_id, old_data, new_data, ip_address, user_agent)
  values (
    auth.uid(),
    coalesce((select role::text from public.profiles where id = auth.uid()), 'system'),
    p_action, p_table, p_id, p_old, p_new, ip, left(headers ->> 'user-agent', 300)
  );
end;
$$;

create function private.block_mutation()
returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'El registro de auditoría no se puede modificar' using errcode = '42501';
end;
$$;
create trigger audit_logs_immutable before update or delete on public.audit_logs
  for each row execute function private.block_mutation();
create trigger audit_logs_no_truncate before truncate on public.audit_logs
  for each statement execute function private.block_mutation();

-- Registra los cambios en las columnas indicadas como argumentos del trigger.
create function private.audit_columns()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  before_row jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) else '{}' end;
  after_row  jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) else '{}' end;
  old_diff jsonb := '{}';
  new_diff jsonb := '{}';
  col text;
begin
  foreach col in array tg_argv loop
    if before_row -> col is distinct from after_row -> col then
      old_diff := old_diff || jsonb_build_object(col, before_row -> col);
      new_diff := new_diff || jsonb_build_object(col, after_row -> col);
    end if;
  end loop;
  if new_diff <> '{}' then
    perform private.audit(
      upper(tg_table_name) || '_' || tg_op, tg_table_name,
      case when coalesce(after_row ->> 'id', before_row ->> 'id') ~ '^[0-9a-f-]{36}$'
        then coalesce(after_row ->> 'id', before_row ->> 'id')::uuid end,
      old_diff, new_diff);
  end if;
  return null;
end;
$$;
create trigger profiles_audit after update or delete on public.profiles for each row
  execute function private.audit_columns('role', 'membership_active', 'membership_expires_at', 'manually_verified', 'max_fields', 'chatbot_addon_active');
create trigger platform_settings_audit after update on public.platform_settings for each row
  execute function private.audit_columns('membership_price_usd', 'membership_duration_days', 'default_advance_percentage',
    'global_banners_enabled', 'chatbot_addon_price_usd', 'card_payments_enabled', 'booking_hold_minutes', 'timezone', 'safety_policy');
create trigger app_features_audit after update on public.app_features_config for each row
  execute function private.audit_columns('streak_enabled', 'streak_mascot_name', 'streak_grace_days', 'streak_reward_days', 'streak_reward_tokens',
    'xp_per_match', 'xp_per_week_streak', 'xp_per_tournament', 'loyalty_matches', 'coupon_percent', 'coupon_max_hours',
    'coupon_valid_days', 'tokens_enabled', 'chatbot_enabled');

-- ---------------------------------------------------------------------------
-- Candado: passkey reciente + PIN => desbloqueo de 30 minutos para ESA sesión
-- ---------------------------------------------------------------------------
create table private.admin_pins (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  pin_hash text not null,
  failed_attempts integer not null default 0,
  locked_until timestamptz
);
create table private.admin_unlocks (
  session_id uuid primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  expires_at timestamptz not null
);
-- Solo el seed local la pone en true. En la nube la simulación de biometría siempre se rechaza.
create table private.security_flags (
  id smallint primary key default 1 check (id = 1),
  allow_simulated_biometrics boolean not null default false
);
insert into private.security_flags default values;

create function private.session_id()
returns uuid language sql stable set search_path = '' as $$
  select (auth.jwt() ->> 'session_id')::uuid;
$$;

-- ¿Esta sesión se abrió con una passkey hace menos de max_age?
create function private.has_recent_passkey(max_age interval)
returns boolean language sql stable set search_path = '' as $$
  select exists (
    select 1 from jsonb_array_elements(coalesce(auth.jwt() -> 'amr', '[]')) factor
    where factor ->> 'method' = 'passkey'
      and to_timestamp((factor ->> 'timestamp')::bigint) > now() - max_age
  );
$$;

create function private.admin_unlocked()
returns boolean language sql stable security definer set search_path = '' as $$
  select private.is_admin() and exists (
    select 1 from private.admin_unlocks
    where session_id = private.session_id() and user_id = auth.uid() and expires_at > now()
  );
$$;

create function private.require_admin()
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.admin_unlocked() then
    raise exception 'Desbloquea el panel con tu biometría y tu PIN' using errcode = '42501';
  end if;
end;
$$;

-- Devuelve false (sin lanzar error) si falla: una excepción desharía el contador de intentos.
create function private.check_pin(p_pin text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  stored private.admin_pins;
begin
  select * into stored from private.admin_pins where user_id = auth.uid() for update;
  if not found or stored.locked_until > now() then return false; end if;
  if stored.pin_hash = extensions.crypt(p_pin, stored.pin_hash) then
    update private.admin_pins set failed_attempts = 0, locked_until = null where user_id = auth.uid();
    return true;
  end if;
  -- 3 fallos: 1 min; después 2, 4, 8... hasta 24 h.
  update private.admin_pins
  set failed_attempts = failed_attempts + 1,
      locked_until = case when failed_attempts + 1 >= 3
        then now() + least(interval '1 minute' * power(2, least(failed_attempts - 2, 12)), interval '24 hours') end
  where user_id = auth.uid();
  perform private.audit('ADMIN_PIN_FAILED');
  return false;
end;
$$;

create function public.admin_status()
returns jsonb language sql stable security definer set search_path = '' as $$
  select case when private.is_admin() then jsonb_build_object(
    'unlocked', private.admin_unlocked(),
    'has_pin', exists (select 1 from private.admin_pins where user_id = auth.uid()),
    'has_passkey_session', private.has_recent_passkey(interval '5 minutes'),
    'locked_until', (select locked_until from private.admin_pins where user_id = auth.uid() and locked_until > now()),
    'simulation_allowed', (select allow_simulated_biometrics from private.security_flags)
  ) end;
$$;

create function public.admin_unlock(p_pin text, p_simulate_biometrics boolean default false)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then
    raise exception 'Solo para administradores' using errcode = '42501';
  end if;
  if not private.has_recent_passkey(interval '5 minutes')
     and not (p_simulate_biometrics and (select allow_simulated_biometrics from private.security_flags)) then
    raise exception 'Primero confirma tu biometría' using errcode = '42501';
  end if;
  if not exists (select 1 from private.admin_pins where user_id = auth.uid()) then
    -- Primera vez: el PIN se crea aquí, ya con la passkey verificada.
    if p_pin !~ '^\d{6}$' or p_pin ~ '^(\d)\1{5}$' or p_pin in ('123456', '654321') then
      raise exception 'Elige un PIN de 6 dígitos que no sea obvio' using errcode = '22023';
    end if;
    insert into private.admin_pins (user_id, pin_hash)
    values (auth.uid(), extensions.crypt(p_pin, extensions.gen_salt('bf', 11)));
    perform private.audit('ADMIN_PIN_CREATED');
  elsif not private.check_pin(p_pin) then
    return public.admin_status();
  end if;
  delete from private.admin_unlocks where expires_at < now();
  insert into private.admin_unlocks values (private.session_id(), auth.uid(), now() + interval '30 minutes')
  on conflict (session_id) do update set user_id = excluded.user_id, expires_at = excluded.expires_at;
  perform private.audit('ADMIN_PANEL_UNLOCKED');
  return public.admin_status();
end;
$$;

create function public.admin_lock()
returns void language sql security definer set search_path = '' as $$
  delete from private.admin_unlocks where session_id = private.session_id() and user_id = auth.uid();
$$;

-- ---------------------------------------------------------------------------
-- Consenso: todos los admins deben aprobar los cambios críticos
-- ---------------------------------------------------------------------------
create table public.admin_change_requests (
  id uuid primary key default gen_random_uuid(),
  requested_by uuid not null,
  action_type text not null check (action_type in ('UPDATE_SETTINGS', 'GRANT_ADMIN', 'REMOVE_ADMIN', 'DELETE_USER')),
  target_id uuid,
  payload jsonb not null default '{}',
  reason text not null check (char_length(btrim(reason)) between 5 and 500),
  status text not null default 'pending' check (status in ('pending', 'rejected', 'executed', 'cancelled')),
  required_approvals integer not null default 1,
  current_approvals integer not null default 0,
  expires_at timestamptz not null default now() + interval '48 hours',
  executed_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.admin_change_requests (status);

-- pin_verified y biometric_verified los escribe admin_vote() después de comprobarlos.
create table public.admin_change_votes (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.admin_change_requests (id) on delete cascade,
  admin_id uuid not null,
  decision text not null check (decision in ('approve', 'reject')),
  comment text check (char_length(comment) <= 500),
  biometric_verified boolean not null,
  pin_verified boolean not null,
  voted_at timestamptz not null default now(),
  unique (request_id, admin_id)
);

create function private.apply_change(req public.admin_change_requests)
returns void language plpgsql security definer set search_path = '' as $$
declare
  allowed constant text[] := array['membership_price_usd', 'membership_duration_days', 'default_advance_percentage',
    'chatbot_addon_price_usd', 'card_payments_enabled', 'booking_hold_minutes', 'timezone', 'safety_policy'];
  next public.platform_settings;
  changed integer;
begin
  if req.action_type = 'UPDATE_SETTINGS' then
    if req.payload = '{}' or exists (select 1 from jsonb_object_keys(req.payload) k where k <> all (allowed)) then
      raise exception 'Configuración no válida' using errcode = '22023';
    end if;
    select (jsonb_populate_record(s, req.payload)).* into next from public.platform_settings s where s.id = 1;
    perform now() at time zone next.timezone; -- falla si la zona horaria no existe
    update public.platform_settings set
      membership_price_usd = next.membership_price_usd,
      membership_duration_days = next.membership_duration_days,
      default_advance_percentage = next.default_advance_percentage,
      chatbot_addon_price_usd = next.chatbot_addon_price_usd,
      card_payments_enabled = next.card_payments_enabled,
      booking_hold_minutes = next.booking_hold_minutes,
      timezone = next.timezone,
      safety_policy = next.safety_policy
    where id = 1;
    return;
  end if;

  if req.action_type = 'GRANT_ADMIN' then
    update public.profiles set role = 'admin' where id = req.target_id and role <> 'admin';
    get diagnostics changed = row_count;
  elsif req.action_type = 'REMOVE_ADMIN' then
    if (select count(*) from public.profiles where role = 'admin') < 2 then
      raise exception 'No se puede quitar al único administrador' using errcode = '22023';
    end if;
    update public.profiles set role = 'player' where id = req.target_id and role = 'admin';
    get diagnostics changed = row_count;
    delete from private.admin_unlocks where user_id = req.target_id;
    delete from private.admin_pins where user_id = req.target_id;
  elsif req.action_type = 'DELETE_USER' then
    if exists (select 1 from public.profiles where id = req.target_id and role = 'admin') then
      raise exception 'Primero quítale el rol de admin' using errcode = '22023';
    end if;
    if exists (select 1 from public.fields where owner_id = req.target_id) then
      raise exception 'Tiene canchas publicadas: suspéndelas y reasígnalas antes de eliminar la cuenta' using errcode = '22023';
    end if;
    delete from auth.users where id = req.target_id;
    get diagnostics changed = row_count;
  end if;
  if changed = 0 then
    raise exception 'El usuario no existe o el cambio ya está aplicado' using errcode = '22023';
  end if;
end;
$$;

create function public.admin_vote(p_request uuid, p_decision text, p_pin text, p_comment text default null)
returns text language plpgsql security definer set search_path = '' as $$
declare
  req public.admin_change_requests;
  total integer;
  approvals integer;
begin
  perform private.require_admin();
  if not private.check_pin(p_pin) then return 'wrong_pin'; end if;
  -- Serializa votos y cambios de admins para contar sobre un conjunto estable.
  perform pg_advisory_xact_lock(hashtext('admin_consensus'));
  select * into req from public.admin_change_requests where id = p_request for update;
  if not found or req.status <> 'pending' then
    raise exception 'Esta solicitud ya no está pendiente' using errcode = '22023';
  end if;
  if req.expires_at < now() then
    update public.admin_change_requests set status = 'cancelled' where id = p_request;
    return 'expired';
  end if;
  insert into public.admin_change_votes (request_id, admin_id, decision, comment, biometric_verified, pin_verified)
  values (p_request, auth.uid(), p_decision, p_comment, private.has_recent_passkey(interval '1 day'), true);
  perform private.audit('ADMIN_VOTE_CAST', 'admin_change_requests', p_request, null, jsonb_build_object('decision', p_decision, 'comment', p_comment));

  if p_decision = 'reject' then
    update public.admin_change_requests set status = 'rejected' where id = p_request;
    return 'rejected';
  end if;
  -- Se cuentan los admins de AHORA, no los que había al crear la solicitud.
  select count(*), count(v.id) into total, approvals
  from public.profiles p
  left join public.admin_change_votes v on v.admin_id = p.id and v.request_id = p_request and v.decision = 'approve'
  where p.role = 'admin';
  update public.admin_change_requests set required_approvals = total, current_approvals = approvals where id = p_request;
  if approvals < total then return 'pending'; end if;

  perform private.apply_change(req);
  update public.admin_change_requests set status = 'executed', executed_at = now() where id = p_request;
  perform private.audit('CHANGE_EXECUTED', 'admin_change_requests', p_request, null, req.payload || jsonb_build_object('action_type', req.action_type, 'target_id', req.target_id));
  return 'executed';
end;
$$;

-- Crea la solicitud y registra el voto a favor de quien la pide.
create function public.admin_request_change(p_action text, p_target uuid, p_payload jsonb, p_reason text, p_pin text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  req public.admin_change_requests;
begin
  perform private.require_admin();
  if not private.check_pin(p_pin) then return 'wrong_pin'; end if;
  insert into public.admin_change_requests (requested_by, action_type, target_id, payload, reason, required_approvals)
  values (auth.uid(), p_action, p_target, coalesce(p_payload, '{}'), p_reason, (select count(*) from public.profiles where role = 'admin'))
  returning * into req;
  -- Ensayo: aplica el cambio y lo deshace, para no someter a votación algo que no se puede ejecutar.
  begin
    perform private.apply_change(req);
    raise exception using errcode = 'CYDRY';
  exception when sqlstate 'CYDRY' then null;
  end;
  perform private.audit('CHANGE_REQUEST_CREATED', 'admin_change_requests', req.id, null,
    jsonb_build_object('action_type', p_action, 'target_id', p_target, 'payload', p_payload, 'reason', p_reason));
  return public.admin_vote(req.id, 'approve', p_pin);
end;
$$;

create function public.admin_cancel_request(p_request uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  update public.admin_change_requests set status = 'cancelled'
  where id = p_request and requested_by = auth.uid() and status = 'pending';
  if not found then raise exception 'Solo quien la creó puede cancelar una solicitud pendiente' using errcode = '42501'; end if;
  perform private.audit('CHANGE_REQUEST_CANCELLED', 'admin_change_requests', p_request);
end;
$$;

-- ---------------------------------------------------------------------------
-- Gestión de usuarios que no exige consenso
-- ---------------------------------------------------------------------------
create or replace function private.is_verified()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and ((email_verified and phone_verified) or manually_verified)
  );
$$;
create function private.require_verified()
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_verified() then
    raise exception 'Verifica tu correo y tu celular para continuar' using errcode = '42501';
  end if;
end;
$$;
create function private.is_member(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = p_user and membership_active and membership_expires_at > now());
$$;

create or replace function public.admin_set_role(target_user uuid, new_role public.user_role)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  -- Dar o quitar el rol de admin pasa siempre por admin_request_change().
  if new_role = 'admin' then
    raise exception 'Nombrar un admin requiere consenso' using errcode = '42501';
  end if;
  update public.profiles set role = new_role where id = target_user and role <> 'admin';
  if not found then
    raise exception 'El usuario no existe o es admin (requiere consenso)' using errcode = '42501';
  end if;
end;
$$;

drop function public.admin_set_membership(uuid, boolean);
create function public.admin_set_membership(target_user uuid, active boolean, with_chatbot boolean default false)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  update public.profiles p
  set membership_active = active,
      chatbot_addon_active = active and with_chatbot,
      membership_expires_at = case
        when active then greatest(now(), case when p.membership_active then p.membership_expires_at end)
          + make_interval(days => (select s.membership_duration_days from public.platform_settings s))
        else now() end
  where p.id = target_user;
  if not found then raise exception 'El usuario no existe' using errcode = 'P0002'; end if;
end;
$$;

create function public.admin_update_user(target_user uuid, p_manually_verified boolean default null, p_max_fields integer default null, p_chatbot boolean default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  update public.profiles set
    manually_verified = coalesce(p_manually_verified, manually_verified),
    max_fields = coalesce(p_max_fields, max_fields),
    chatbot_addon_active = coalesce(p_chatbot, chatbot_addon_active)
  where id = target_user;
end;
$$;

create function public.admin_search_users(p_query text default '')
returns table (id uuid, full_name text, username text, email text, phone text, role public.user_role, email_verified boolean, phone_verified boolean,
  manually_verified boolean, membership_active boolean, membership_expires_at timestamptz, chatbot_addon_active boolean, max_fields integer, matches_played integer)
language plpgsql stable security definer set search_path = '' as $$
declare
  pattern text := '%' || replace(replace(btrim(p_query), '\', '\\'), '%', '\%') || '%';
begin
  perform private.require_admin();
  return query
    select p.id, p.full_name, p.username, u.email::text, p.phone, p.role, p.email_verified, p.phone_verified, p.manually_verified,
      private.is_member(p.id), p.membership_expires_at, p.chatbot_addon_active, p.max_fields, p.matches_played
    from public.profiles p join auth.users u on u.id = p.id
    where p.full_name ilike pattern or p.username ilike pattern or u.email ilike pattern or p.phone ilike pattern
    order by p.created_at desc limit 50;
end;
$$;

-- Datos que otros jugadores sí pueden ver. Sin teléfono, correo ni membresía.
create view public.player_cards with (security_barrier) as
  select id, full_name, username, avatar_url, accent_color, glory_title, level, matches_played, streak_count from public.profiles;

-- ---------------------------------------------------------------------------
-- Permisos y RLS
-- ---------------------------------------------------------------------------
alter table public.app_features_config enable row level security;
alter table public.audit_logs enable row level security;
alter table public.admin_change_requests enable row level security;
alter table public.admin_change_votes enable row level security;

drop policy "Leer mi perfil, o todos si soy admin" on public.profiles;
drop policy "Editar mi perfil, o cualquiera si soy admin" on public.profiles;
drop policy "Solo admin edita la configuración" on public.platform_settings;
create policy "Leer mi perfil" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select private.admin_unlocked()));
create policy "Editar mi perfil" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

revoke update (membership_price_usd, membership_duration_days, default_advance_percentage) on public.platform_settings from authenticated;
create policy "Admin enciende o apaga banners" on public.platform_settings for update to authenticated
  using ((select private.admin_unlocked())) with check ((select private.admin_unlocked()));

grant update (username, accent_color, share_activity, allow_reminders, hide_external_banners) on public.profiles to authenticated;
grant select on public.player_cards, public.app_features_config, public.audit_logs,
  public.admin_change_requests, public.admin_change_votes to authenticated;
grant update on public.app_features_config to authenticated;

create policy "Todos leen las funciones activas" on public.app_features_config for select to authenticated using (true);
create policy "Admin edita las funciones" on public.app_features_config for update to authenticated
  using ((select private.admin_unlocked())) with check ((select private.admin_unlocked()));
create policy "Solo admin lee la auditoría" on public.audit_logs for select to authenticated using ((select private.admin_unlocked()));
create policy "Solo admin ve solicitudes" on public.admin_change_requests for select to authenticated using ((select private.admin_unlocked()));
create policy "Solo admin ve votos" on public.admin_change_votes for select to authenticated using ((select private.admin_unlocked()));

grant execute on function private.admin_unlocked(), private.is_safe_url(text) to authenticated;
grant execute on function public.admin_status(), public.admin_unlock(text, boolean), public.admin_lock(),
  public.admin_vote(uuid, text, text, text), public.admin_request_change(text, uuid, jsonb, text, text), public.admin_cancel_request(uuid),
  public.admin_set_membership(uuid, boolean, boolean), public.admin_update_user(uuid, boolean, integer, boolean),
  public.admin_search_users(text) to authenticated;
