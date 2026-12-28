-- Canchas, verificación anti-estafas, reservas con anticipo, pagos y banners.
create extension if not exists btree_gist with schema extensions;

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null,
  title text not null,
  body text not null default '',
  link text,
  -- true: además del aviso, la app muestra una celebración.
  celebrate boolean not null default false,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.notifications (user_id, created_at desc);
create function private.notify(p_user uuid, p_kind text, p_title text, p_body text default '', p_link text default null, p_celebrate boolean default false)
returns void language sql security definer set search_path = '' as $$
  insert into public.notifications (user_id, kind, title, body, link, celebrate)
  select p_user, p_kind, p_title, p_body, p_link, p_celebrate where p_user is not null;
$$;

create function private.valid_photos(photos jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select jsonb_typeof(photos) = 'array' and jsonb_array_length(photos) <= 10
    and not exists (select 1 from jsonb_array_elements(photos) p where jsonb_typeof(p) <> 'string' or not private.is_safe_url(p #>> '{}'));
$$;
create function private.valid_links(links jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select jsonb_typeof(links) = 'object' and not exists (
    select 1 from jsonb_each(links) l
    where l.key not in ('instagram', 'facebook', 'tiktok', 'whatsapp', 'website', 'maps')
      or jsonb_typeof(l.value) <> 'string' or (l.value #>> '{}') !~ '^https://' or not private.is_safe_url(l.value #>> '{}'));
$$;

create table public.fields (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete restrict,
  name text not null check (char_length(btrim(name)) between 3 and 80),
  description text not null default '' check (char_length(description) <= 1000),
  location text not null check (char_length(btrim(location)) between 5 and 200),
  city text not null check (char_length(btrim(city)) between 2 and 80),
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  sport text not null check (sport in ('football', 'basketball', 'volleyball', 'padel', 'tennis', 'other')),
  surface_type text not null check (surface_type in ('synthetic', 'natural', 'cement', 'wood', 'clay', 'sand', 'other')),
  price_per_hour numeric(10, 2) not null check (price_per_hour between 0 and 100000),
  advance_percentage_override numeric(5, 2) check (advance_percentage_override between 0 and 100),
  photos_json jsonb not null default '[]' check (private.valid_photos(photos_json)),
  social_links_json jsonb not null default '{}' check (private.valid_links(social_links_json)),
  status text not null default 'pending_verification' check (status in ('pending_verification', 'active', 'rejected', 'suspended')),
  accepting_bookings boolean not null default true,
  accepts_coupons boolean not null default true,
  tokens_enabled boolean not null default true,
  tokens_per_match integer not null default 5 check (tokens_per_match between 0 and 100),
  chatbot_enabled boolean not null default false,
  chatbot_inactive_days integer not null default 3 check (chatbot_inactive_days between 1 and 90),
  chatbot_message text not null default '¡Hey, {nombre}! Hace {dias} días que no juegas en {cancha}. ¿Armamos reta esta semana?'
    check (char_length(chatbot_message) between 5 and 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.fields (owner_id);
create index on public.fields (status, sport);

-- Expediente privado: solo lo ven el anfitrión y los admins.
create table public.field_verifications (
  field_id uuid primary key references public.fields (id) on delete cascade,
  evidence_url text not null check (evidence_url ~ '^https://' and private.is_safe_url(evidence_url)),
  document_path text not null,
  submitted_at timestamptz not null default now(),
  reviewed_by uuid,
  reviewed_at timestamptz,
  rejection_reason text
);
-- Datos de cobro: solo los ve quien tiene una reserva.
create table public.field_payment_info (
  field_id uuid primary key references public.fields (id) on delete cascade,
  instructions text not null check (char_length(btrim(instructions)) between 5 and 1000)
);
create table public.field_hours (
  field_id uuid not null references public.fields (id) on delete cascade,
  weekday smallint not null check (weekday between 0 and 6), -- 0 = domingo
  open_time time not null,
  close_time time not null,
  primary key (field_id, weekday),
  check (close_time > open_time)
);
create table public.field_staff (
  field_id uuid not null references public.fields (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (field_id, user_id)
);
create index on public.field_staff (user_id);
create table public.favorite_fields (
  player_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  field_id uuid not null references public.fields (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (player_id, field_id)
);
create index on public.favorite_fields (field_id);

create function private.owns_field(p_field uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.fields where id = p_field and owner_id = auth.uid());
$$;
create function private.manages_field(p_field uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.owns_field(p_field)
    or exists (select 1 from public.field_staff where field_id = p_field and user_id = auth.uid());
$$;

-- Regla: 1 cuenta de anfitrión = 1 cancha (o las que un admin autorice en max_fields).
create function private.enforce_field_limit()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  allowed integer;
begin
  -- El bloqueo de fila evita que dos altas simultáneas se salten el límite.
  select max_fields into allowed from public.profiles where id = new.owner_id for update;
  if (select count(*) from public.fields where owner_id = new.owner_id) >= allowed then
    raise exception 'Tu cuenta permite publicar % cancha(s). Negocia un plan multi-cancha.', allowed using errcode = 'CY001';
  end if;
  return new;
end;
$$;
create trigger fields_limit before insert on public.fields for each row execute function private.enforce_field_limit();

-- Cambiar la identidad o el lugar de una cancha aprobada obliga a verificarla otra vez.
create function private.reverify_on_identity_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.status = 'active' and new.status = 'active'
     and (new.name, new.location, new.city, new.lat, new.lng) is distinct from (old.name, old.location, old.city, old.lat, old.lng) then
    new.status := 'pending_verification';
  end if;
  return new;
end;
$$;
create trigger fields_reverify before update on public.fields for each row execute function private.reverify_on_identity_change();
create trigger fields_touch before update on public.fields for each row execute function private.touch_updated_at();
create trigger fields_audit after insert or update or delete on public.fields for each row
  execute function private.audit_columns('owner_id', 'name', 'location', 'lat', 'lng', 'price_per_hour', 'advance_percentage_override', 'status');
create trigger field_payment_audit after insert or update or delete on public.field_payment_info for each row
  execute function private.audit_columns('field_id', 'instructions');
create trigger field_staff_audit after insert or delete on public.field_staff for each row
  execute function private.audit_columns('field_id', 'user_id');

create function public.register_field(p_field jsonb, p_evidence_url text, p_document_path text, p_payment_instructions text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  new_id uuid;
begin
  perform private.require_verified();
  if jsonb_array_length(coalesce(p_field -> 'photos_json', '[]')) < 2 then
    raise exception 'Sube al menos 2 fotos reales del lugar' using errcode = '22023';
  end if;
  if p_document_path is null or p_document_path not like auth.uid()::text || '/%'
     or not exists (select 1 from storage.objects where bucket_id = 'field-docs' and name = p_document_path) then
    raise exception 'Sube el documento que acredita la cancha' using errcode = '22023';
  end if;
  insert into public.fields (owner_id, name, description, location, city, lat, lng, sport, surface_type, price_per_hour, photos_json, social_links_json)
  values (auth.uid(), btrim(p_field ->> 'name'), coalesce(p_field ->> 'description', ''), btrim(p_field ->> 'location'), btrim(p_field ->> 'city'),
    (p_field ->> 'lat')::double precision, (p_field ->> 'lng')::double precision, p_field ->> 'sport', p_field ->> 'surface_type',
    (p_field ->> 'price_per_hour')::numeric, p_field -> 'photos_json', coalesce(p_field -> 'social_links_json', '{}'))
  returning id into new_id;
  insert into public.field_verifications (field_id, evidence_url, document_path) values (new_id, p_evidence_url, p_document_path);
  insert into public.field_payment_info values (new_id, p_payment_instructions);
  insert into public.field_hours select new_id, d, '08:00', '22:00' from generate_series(0, 6) d;
  return new_id;
end;
$$;

create function public.resubmit_field(p_field uuid, p_evidence_url text, p_document_path text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.owns_field(p_field) or p_document_path not like auth.uid()::text || '/%' then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  update public.fields set status = 'pending_verification' where id = p_field and status in ('rejected', 'pending_verification');
  if not found then raise exception 'Esta cancha no se puede reenviar' using errcode = '22023'; end if;
  update public.field_verifications set evidence_url = p_evidence_url, document_path = p_document_path,
    submitted_at = now(), reviewed_by = null, reviewed_at = null, rejection_reason = null where field_id = p_field;
end;
$$;

create function public.admin_review_field(p_field uuid, p_status text, p_reason text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  f public.fields;
begin
  perform private.require_admin();
  if p_status not in ('active', 'rejected', 'suspended') then raise exception 'Estado no válido' using errcode = '22023'; end if;
  if p_status <> 'active' and coalesce(btrim(p_reason), '') = '' then
    raise exception 'Explica el motivo al anfitrión' using errcode = '22023';
  end if;
  update public.fields set status = p_status where id = p_field returning * into f;
  if not found then raise exception 'La cancha no existe' using errcode = 'P0002'; end if;
  update public.field_verifications set reviewed_by = auth.uid(), reviewed_at = now(),
    rejection_reason = case when p_status <> 'active' then p_reason end where field_id = p_field;
  if p_status = 'active' then
    update public.profiles set role = 'owner' where id = f.owner_id and role = 'player';
  end if;
  perform private.notify(f.owner_id, 'field_review',
    case p_status when 'active' then '¡Tu cancha está verificada!' when 'rejected' then 'Tu cancha necesita cambios' else 'Tu cancha fue suspendida' end,
    case when p_status = 'active' then f.name || ' ya aparece en el mapa.' else p_reason end, '/anfitrion', p_status = 'active');
end;
$$;

create function public.add_field_staff(p_field uuid, p_username text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  target uuid;
begin
  if not private.owns_field(p_field) then raise exception 'No autorizado' using errcode = '42501'; end if;
  select id into target from public.profiles where username = lower(ltrim(btrim(p_username), '@')) and id <> auth.uid();
  if target is null then raise exception 'No encontramos ese @usuario' using errcode = 'P0002'; end if;
  insert into public.field_staff (field_id, user_id) values (p_field, target) on conflict do nothing;
  perform private.notify(target, 'staff', 'Ahora ayudas a administrar una cancha', (select name from public.fields where id = p_field), '/anfitrion');
end;
$$;

-- ---------------------------------------------------------------------------
-- Cupones (los genera la gamificación; las reservas los consumen)
-- ---------------------------------------------------------------------------
create table public.coupons (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.profiles (id) on delete cascade,
  code text not null unique default 'CANCHA-' || upper(encode(extensions.gen_random_bytes(5), 'hex')),
  milestone integer not null,
  discount_percent integer not null check (discount_percent between 1 and 100),
  max_hours integer not null default 1,
  status text not null default 'available' check (status in ('available', 'used')),
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  unique (player_id, milestone)
);

-- ---------------------------------------------------------------------------
-- Reservas
-- ---------------------------------------------------------------------------
create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  field_id uuid not null references public.fields (id) on delete restrict,
  player_id uuid references public.profiles (id) on delete set null,
  team_id uuid,
  booking_date date not null,
  start_time time not null,
  end_time time not null,
  total_price numeric(10, 2) not null check (total_price >= 0),
  discount numeric(10, 2) not null default 0,
  coupon_id uuid references public.coupons (id) on delete set null,
  -- Copia del porcentaje al reservar: un cambio posterior no altera reservas hechas.
  advance_percentage numeric(5, 2) not null,
  advance_due numeric(10, 2) not null,
  advance_paid numeric(10, 2) not null default 0,
  status text not null default 'pending_advance' check (status in ('pending_advance', 'confirmed', 'cancelled', 'completed')),
  payment_proof_url text, -- ruta en el bucket privado payment-proofs
  proof_rejection text,
  cancel_reason text,
  hold_expires_at timestamptz,
  policy_accepted_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_time > start_time),
  -- Imposible reservar dos veces el mismo horario, aunque lleguen a la vez.
  constraint bookings_no_overlap exclude using gist (
    field_id with =, tsrange(booking_date + start_time, booking_date + end_time) with &&
  ) where (status <> 'cancelled')
);
create index on public.bookings (player_id, booking_date desc);
create index on public.bookings (field_id, booking_date);
create index on public.bookings (status, booking_date);
create trigger bookings_touch before update on public.bookings for each row execute function private.touch_updated_at();
create trigger bookings_audit after insert or update or delete on public.bookings for each row
  execute function private.audit_columns('status', 'advance_paid', 'payment_proof_url', 'proof_rejection', 'total_price');

create function private.local_now()
returns timestamp language sql stable security definer set search_path = '' as $$
  select now() at time zone (select timezone from public.platform_settings where id = 1);
$$;

create function private.field_managers(p_field uuid)
returns setof uuid language sql stable security definer set search_path = '' as $$
  select owner_id from public.fields where id = p_field union select user_id from public.field_staff where field_id = p_field;
$$;

create function private.release_expired_holds(p_field uuid default null)
returns void language sql security definer set search_path = '' as $$
  update public.bookings set status = 'cancelled', cancel_reason = 'No se recibió el anticipo a tiempo'
  where status = 'pending_advance' and hold_expires_at < now() and payment_proof_url is null
    and (p_field is null or field_id = p_field);
$$;

create function public.create_booking(p_field uuid, p_date date, p_start time, p_end time, p_team uuid default null, p_coupon text default null, p_accept_policy boolean default false)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  f public.fields;
  s public.platform_settings;
  c public.coupons;
  hours numeric := extract(epoch from p_end - p_start) / 3600;
  price numeric;
  off numeric := 0;
  pct numeric;
  due numeric;
  new_id uuid;
begin
  perform private.require_verified();
  if not coalesce(p_accept_policy, false) then
    raise exception 'Acepta la política de seguridad para continuar' using errcode = '22023';
  end if;
  select * into f from public.fields where id = p_field;
  if not found or f.status <> 'active' or not f.accepting_bookings then
    raise exception 'Esta cancha no está recibiendo reservas' using errcode = '22023';
  end if;
  if hours not between 1 and 4 or mod(extract(epoch from p_start)::integer, 1800) <> 0 or mod((hours * 2)::numeric, 1) <> 0 then
    raise exception 'Reserva entre 1 y 4 horas, en bloques de 30 minutos' using errcode = '22023';
  end if;
  if p_date + p_start <= private.local_now() or p_date > private.local_now()::date + 60 then
    raise exception 'Elige un horario futuro, dentro de los próximos 60 días' using errcode = '22023';
  end if;
  if not exists (select 1 from public.field_hours h where h.field_id = p_field and h.weekday = extract(dow from p_date)
                 and p_start >= h.open_time and p_end <= h.close_time) then
    raise exception 'La cancha está cerrada en ese horario' using errcode = '22023';
  end if;
  -- Evita que alguien acapare horarios sin pagar.
  perform 1 from public.profiles where id = auth.uid() for update;
  if (select count(*) from public.bookings where player_id = auth.uid() and status = 'pending_advance') >= 3 then
    raise exception 'Tienes 3 reservas esperando anticipo. Complétalas o cancélalas primero.' using errcode = '22023';
  end if;
  perform private.release_expired_holds(p_field);
  select * into s from public.platform_settings where id = 1;
  price := round(f.price_per_hour * hours, 2);

  if nullif(btrim(p_coupon), '') is not null then
    select * into c from public.coupons where code = upper(btrim(p_coupon)) and player_id = auth.uid() for update;
    if not found or c.status <> 'available' or c.expires_at < now() then
      raise exception 'Ese cupón no es válido o ya venció' using errcode = '22023';
    end if;
    if not f.accepts_coupons then raise exception 'Esta cancha no acepta cupones' using errcode = '22023'; end if;
    off := round(f.price_per_hour * least(hours, c.max_hours) * c.discount_percent / 100, 2);
    update public.coupons set status = 'used' where id = c.id;
  end if;

  pct := coalesce(f.advance_percentage_override, s.default_advance_percentage);
  due := round((price - off) * pct / 100, 2);
  insert into public.bookings (field_id, player_id, team_id, booking_date, start_time, end_time, total_price, discount, coupon_id,
    advance_percentage, advance_due, status, hold_expires_at)
  values (p_field, auth.uid(), p_team, p_date, p_start, p_end, price - off, off, c.id, pct, due,
    case when due = 0 then 'confirmed' else 'pending_advance' end,
    case when due > 0 then now() + make_interval(mins => s.booking_hold_minutes) end)
  returning id into new_id;
  perform private.notify(m, 'booking', 'Nueva reserva en ' || f.name, to_char(p_date, 'DD/MM') || ' a las ' || to_char(p_start, 'HH24:MI'), '/anfitrion')
  from private.field_managers(p_field) m;
  if due = 0 then
    perform private.notify(auth.uid(), 'booking', '¡Reserva confirmada!', 'Te esperamos en ' || f.name || ' el ' || to_char(p_date, 'DD/MM') || ' a las ' || to_char(p_start, 'HH24:MI') || '.', '/reservas', true);
  end if;
  return new_id;
exception when exclusion_violation then
  raise exception 'Ese horario se acaba de ocupar. Elige otro.' using errcode = 'CY002';
end;
$$;

create function public.submit_payment_proof(p_booking uuid, p_path text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  b public.bookings;
begin
  if p_path not like p_booking::text || '/' || auth.uid()::text || '/%'
     or not exists (select 1 from storage.objects where bucket_id = 'payment-proofs' and name = p_path) then
    raise exception 'No encontramos el comprobante' using errcode = '22023';
  end if;
  update public.bookings set payment_proof_url = p_path, proof_rejection = null
  where id = p_booking and player_id = auth.uid() and status = 'pending_advance'
    and (hold_expires_at > now() or payment_proof_url is not null)
  returning * into b;
  if not found then raise exception 'Esta reserva ya no espera un anticipo' using errcode = '22023'; end if;
  perform private.notify(m, 'proof', 'Comprobante por revisar', 'Anticipo de $' || b.advance_due, '/anfitrion') from private.field_managers(b.field_id) m;
end;
$$;

create function public.review_payment_proof(p_booking uuid, p_accept boolean, p_reason text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  b public.bookings;
begin
  select * into b from public.bookings where id = p_booking for update;
  if not found or not private.manages_field(b.field_id) then raise exception 'No autorizado' using errcode = '42501'; end if;
  if b.status <> 'pending_advance' or b.payment_proof_url is null then
    raise exception 'No hay un comprobante por revisar' using errcode = '22023';
  end if;
  if p_accept then
    -- Una cancha suspendida o sin verificar no puede cobrar.
    if (select status from public.fields where id = b.field_id) <> 'active' then
      raise exception 'La cancha debe estar verificada para recibir pagos' using errcode = '42501';
    end if;
    update public.bookings set status = 'confirmed', advance_paid = advance_due, hold_expires_at = null where id = p_booking;
    perform private.notify(b.player_id, 'booking', '¡Reserva confirmada!', 'El anfitrión recibió tu anticipo.', '/reservas', true);
  else
    update public.bookings set payment_proof_url = null, proof_rejection = coalesce(nullif(btrim(p_reason), ''), 'No pudimos validar el pago'),
      hold_expires_at = now() + interval '2 hours' where id = p_booking;
    perform private.notify(b.player_id, 'booking', 'Revisa tu comprobante', coalesce(nullif(btrim(p_reason), ''), 'No pudimos validar el pago'), '/reservas');
  end if;
end;
$$;

create function public.cancel_booking(p_booking uuid, p_reason text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  b public.bookings;
  by_player boolean;
begin
  select * into b from public.bookings where id = p_booking for update;
  by_player := b.player_id = auth.uid();
  if not found or not (coalesce(by_player, false) or private.manages_field(b.field_id)) then raise exception 'No autorizado' using errcode = '42501'; end if;
  if b.status not in ('pending_advance', 'confirmed') then raise exception 'Esta reserva ya no se puede cancelar' using errcode = '22023'; end if;
  -- Después de la hora solo el anfitrión puede cancelar (el equipo no llegó).
  if by_player and not private.manages_field(b.field_id) and b.booking_date + b.start_time <= private.local_now() then
    raise exception 'El partido ya empezó' using errcode = '22023';
  end if;
  update public.bookings set status = 'cancelled', cancel_reason = left(nullif(btrim(p_reason), ''), 300) where id = p_booking;
  if by_player then
    perform private.notify(m, 'booking', 'Un jugador canceló su reserva', to_char(b.booking_date, 'DD/MM') || ' ' || to_char(b.start_time, 'HH24:MI'), '/anfitrion')
    from private.field_managers(b.field_id) m;
  else
    perform private.notify(b.player_id, 'booking', 'El anfitrión canceló tu reserva', coalesce(p_reason, ''), '/reservas');
  end if;
end;
$$;

-- Al liberarse un horario: devuelve el cupón y avisa a quienes guardaron la cancha.
create function private.on_booking_cancelled()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.coupons set status = 'available' where id = new.coupon_id;
  if new.booking_date + new.start_time > private.local_now() then
    perform private.notify(fav.player_id, 'availability', 'Se liberó un horario en ' || f.name,
      to_char(new.booking_date, 'DD/MM') || ' a las ' || to_char(new.start_time, 'HH24:MI'), '/cancha/' || f.id)
    from public.favorite_fields fav join public.fields f on f.id = fav.field_id
    where fav.field_id = new.field_id and fav.player_id is distinct from new.player_id and f.status = 'active';
  end if;
  return null;
end;
$$;
create trigger bookings_cancelled after update of status on public.bookings for each row
  when (new.status = 'cancelled' and old.status <> 'cancelled') execute function private.on_booking_cancelled();

-- Horarios ocupados, sin revelar quién reservó.
create function public.field_busy_slots(p_field uuid, p_date date)
returns table (start_time time, end_time time) language sql stable security definer set search_path = '' as $$
  select b.start_time, b.end_time from public.bookings b
  where b.field_id = p_field and b.booking_date = p_date and b.status <> 'cancelled'
    and not (b.status = 'pending_advance' and b.hold_expires_at < now() and b.payment_proof_url is null);
$$;

-- ---------------------------------------------------------------------------
-- Pagos con tarjeta. Solo la referencia de la pasarela: nunca números de tarjeta.
-- ---------------------------------------------------------------------------
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings (id) on delete restrict,
  provider text not null check (provider in ('stripe', 'paypal', 'onvo')),
  provider_ref text not null,
  amount numeric(10, 2) not null check (amount > 0),
  currency text not null default 'usd',
  status text not null check (status in ('paid', 'needs_refund')),
  created_at timestamptz not null default now(),
  unique (provider, provider_ref)
);
create trigger payments_audit after insert or update or delete on public.payments for each row
  execute function private.audit_columns('booking_id', 'amount', 'status', 'provider_ref');

-- La llama el webhook con service_role, después de validar la firma de la pasarela.
create function public.confirm_card_payment(p_booking uuid, p_provider text, p_ref text, p_amount numeric, p_currency text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  b public.bookings;
  ok boolean;
begin
  select * into b from public.bookings where id = p_booking for update;
  if not found then raise exception 'La reserva no existe' using errcode = 'P0002'; end if;
  if exists (select 1 from public.payments where provider = p_provider and provider_ref = p_ref) then return 'duplicate'; end if;
  ok := b.status = 'pending_advance' and p_amount >= b.advance_due and lower(p_currency) = 'usd'
    and (select status from public.fields where id = b.field_id) = 'active';
  insert into public.payments (booking_id, provider, provider_ref, amount, currency, status)
  values (p_booking, p_provider, p_ref, p_amount, lower(p_currency), case when ok then 'paid' else 'needs_refund' end);
  if not ok then return 'needs_refund'; end if;
  update public.bookings set status = 'confirmed', advance_paid = p_amount, hold_expires_at = null where id = p_booking;
  perform private.notify(b.player_id, 'booking', '¡Reserva confirmada!', 'Recibimos tu pago.', '/reservas', true);
  return 'paid';
end;
$$;

-- ---------------------------------------------------------------------------
-- Banners
-- ---------------------------------------------------------------------------
create table public.banners (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  title text not null default '' check (char_length(title) <= 80),
  image_url text not null check (private.is_safe_url(image_url)),
  redirect_url text not null check (redirect_url ~ '^https://' and private.is_safe_url(redirect_url)),
  active boolean not null default true,
  placement text not null default 'feed' check (placement in ('feed', 'field')),
  created_at timestamptz not null default now()
);
create trigger banners_audit after insert or update or delete on public.banners for each row
  execute function private.audit_columns('image_url', 'redirect_url', 'active', 'placement');

-- Un anfitrión con membresía vigente puede quitar la publicidad de su cancha.
create function public.visible_banners(p_placement text, p_field uuid default null)
returns table (id uuid, title text, image_url text, redirect_url text) language sql stable security definer set search_path = '' as $$
  select b.id, b.title, b.image_url, b.redirect_url from public.banners b
  where b.active and b.placement = p_placement
    and (select global_banners_enabled from public.platform_settings where platform_settings.id = 1)
    and not exists (
      select 1 from public.fields f join public.profiles p on p.id = f.owner_id
      where f.id = p_field and p.hide_external_banners and private.is_member(p.id))
  order by random() limit 5;
$$;

-- ---------------------------------------------------------------------------
-- Descubrimiento: destacadas cercanas (membresía) primero y luego por distancia
-- ---------------------------------------------------------------------------
create function public.discover_fields(p_lat double precision default null, p_lng double precision default null,
  p_sport text default null, p_query text default null, p_favorites boolean default false)
returns table (id uuid, name text, location text, city text, lat double precision, lng double precision, sport text, surface_type text,
  price_per_hour numeric, photos_json jsonb, social_links_json jsonb, distance_km double precision, featured boolean, is_favorite boolean)
language sql stable security definer set search_path = '' as $$
  with base as (
    select f.*, private.is_member(f.owner_id) as member,
      case when p_lat is not null and p_lng is not null then
        12742 * asin(least(1, sqrt(
          power(sin(radians(f.lat - p_lat) / 2), 2) + cos(radians(p_lat)) * cos(radians(f.lat)) * power(sin(radians(f.lng - p_lng) / 2), 2))))
      end as km,
      exists (select 1 from public.favorite_fields fav where fav.field_id = f.id and fav.player_id = auth.uid()) as fav
    from public.fields f
    where f.status = 'active'
      and (p_sport is null or f.sport = p_sport)
      and (nullif(btrim(p_query), '') is null
        or strpos(lower(f.name || ' ' || f.city || ' ' || f.location), lower(btrim(p_query))) > 0)
  )
  select b.id, b.name, b.location, b.city, b.lat, b.lng, b.sport, b.surface_type, b.price_per_hour, b.photos_json, b.social_links_json,
    b.km, b.member, b.fav
  from base b
  where not p_favorites or b.fav
  order by (b.member and coalesce(b.km, 0) <= 25) desc, b.km nulls last, b.created_at desc
  limit 100;
$$;

-- ---------------------------------------------------------------------------
-- Permisos y RLS
-- ---------------------------------------------------------------------------
alter table public.notifications enable row level security;
alter table public.fields enable row level security;
alter table public.field_verifications enable row level security;
alter table public.field_payment_info enable row level security;
alter table public.field_hours enable row level security;
alter table public.field_staff enable row level security;
alter table public.favorite_fields enable row level security;
alter table public.coupons enable row level security;
alter table public.bookings enable row level security;
alter table public.payments enable row level security;
alter table public.banners enable row level security;

grant select on public.notifications, public.fields, public.field_verifications, public.field_payment_info, public.field_hours,
  public.field_staff, public.favorite_fields, public.coupons, public.bookings, public.payments, public.banners to authenticated;
grant update (read_at) on public.notifications to authenticated;
grant update (name, description, location, city, lat, lng, sport, surface_type, price_per_hour, advance_percentage_override, photos_json,
  social_links_json, accepting_bookings, accepts_coupons, tokens_enabled, tokens_per_match, chatbot_enabled, chatbot_inactive_days, chatbot_message)
  on public.fields to authenticated;
grant update (instructions) on public.field_payment_info to authenticated;
grant insert, update, delete on public.field_hours to authenticated;
grant delete on public.field_staff to authenticated;
grant insert (field_id), delete on public.favorite_fields to authenticated;
grant insert (title, image_url, redirect_url, active, placement), update (title, image_url, redirect_url, active, placement), delete on public.banners to authenticated;

grant execute on function private.owns_field(uuid), private.manages_field(uuid) to authenticated;
-- Los CHECK de estas tablas se evalúan con los permisos de quien escribe.
grant execute on function private.valid_photos(jsonb), private.valid_links(jsonb) to authenticated;

create policy "Mis avisos" on public.notifications for select to authenticated using (user_id = (select auth.uid()));
create policy "Marcar mis avisos" on public.notifications for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "Ver canchas verificadas o propias" on public.fields for select to authenticated
  using (status = 'active' or private.manages_field(id) or (select private.admin_unlocked()));
create policy "Editar mis canchas" on public.fields for update to authenticated
  using (private.manages_field(id)) with check (private.manages_field(id));
create policy "Expediente: anfitrión y admin" on public.field_verifications for select to authenticated
  using (private.owns_field(field_id) or (select private.admin_unlocked()));
create policy "Datos de cobro: quien reservó y el anfitrión" on public.field_payment_info for select to authenticated
  using (private.owns_field(field_id) or (select private.admin_unlocked())
    or exists (select 1 from public.bookings b where b.field_id = field_payment_info.field_id and b.player_id = (select auth.uid()) and b.status in ('pending_advance', 'confirmed')));
create policy "Solo el dueño edita los datos de cobro" on public.field_payment_info for update to authenticated
  using (private.owns_field(field_id)) with check (private.owns_field(field_id));
create policy "Ver horarios" on public.field_hours for select to authenticated using (true);
create policy "Editar horarios" on public.field_hours for all to authenticated
  using (private.manages_field(field_id)) with check (private.manages_field(field_id));
create policy "Ver personal" on public.field_staff for select to authenticated using (private.manages_field(field_id));
create policy "Quitar personal" on public.field_staff for delete to authenticated using (private.owns_field(field_id) or user_id = (select auth.uid()));
create policy "Mis favoritos" on public.favorite_fields for all to authenticated
  using (player_id = (select auth.uid())) with check (player_id = (select auth.uid()));
create policy "Mis cupones" on public.coupons for select to authenticated using (player_id = (select auth.uid()));
create policy "Mis reservas o las de mi cancha" on public.bookings for select to authenticated
  using (player_id = (select auth.uid()) or private.manages_field(field_id) or (select private.admin_unlocked()));
create policy "Pagos: hereda de la reserva" on public.payments for select to authenticated
  using (exists (select 1 from public.bookings b where b.id = booking_id));
create policy "Ver mis banners" on public.banners for select to authenticated using (owner_id = (select auth.uid()) or (select private.admin_unlocked()));
create policy "Crear banners: anfitrión verificado o admin" on public.banners for insert to authenticated
  with check (owner_id = (select auth.uid()) and ((select private.admin_unlocked())
    or (placement = 'feed' and exists (select 1 from public.fields f where f.owner_id = (select auth.uid()) and f.status = 'active'))));
create policy "Editar banners" on public.banners for update to authenticated
  using (owner_id = (select auth.uid()) or (select private.admin_unlocked()))
  with check ((select private.admin_unlocked()) or (owner_id = (select auth.uid()) and placement = 'feed'));
create policy "Borrar banners" on public.banners for delete to authenticated using (owner_id = (select auth.uid()) or (select private.admin_unlocked()));

grant execute on function public.register_field(jsonb, text, text, text), public.resubmit_field(uuid, text, text), public.admin_review_field(uuid, text, text),
  public.add_field_staff(uuid, text), public.create_booking(uuid, date, time, time, uuid, text, boolean), public.submit_payment_proof(uuid, text),
  public.review_payment_proof(uuid, boolean, text), public.cancel_booking(uuid, text), public.field_busy_slots(uuid, date),
  public.visible_banners(text, uuid), public.discover_fields(double precision, double precision, text, text, boolean) to authenticated;
grant execute on function public.confirm_card_payment(uuid, text, text, numeric, text) to service_role;
