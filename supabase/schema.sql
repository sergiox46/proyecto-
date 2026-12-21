-- =====================================================================
-- CanchaYa · Esquema para Supabase
-- Ejecuta este archivo en el editor SQL de tu proyecto Supabase.
-- =====================================================================

-- Perfiles de usuario (1 a 1 con auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null default 'Jugador',
  phone text,
  avatar_url text,
  role text not null default 'player' check (role in ('player', 'owner', 'admin')),
  created_at timestamptz not null default now()
);

-- Para dar permisos de administrador:
--   update public.profiles set role = 'admin' where id = '<uuid del usuario>';

-- Crea el perfil automáticamente al registrarse
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, name, phone)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'name', 'Jugador'), new.phone)
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Canchas
create table if not exists public.courts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references auth.users (id) on delete set null,
  name text not null,
  type text not null check (type in ('Fútbol 5', 'Fútbol 7', 'Fútbol 11')),
  price_per_hour integer not null check (price_per_hour > 0),
  rating numeric(2,1) not null default 0,
  reviews integer not null default 0,
  address text not null,
  city text,
  lat double precision not null,
  lng double precision not null,
  open_weekday smallint not null default 6 check (open_weekday between 0 and 23),
  close_weekday smallint not null default 23 check (close_weekday between 1 and 24),
  open_weekend smallint not null default 7 check (open_weekend between 0 and 23),
  close_weekend smallint not null default 22 check (close_weekend between 1 and 24),
  amenities text[] not null default '{}',
  description text,
  phone text,
  photos text[] not null default '{}',
  theme jsonb,
  created_at timestamptz not null default now()
);

-- Reservas (con anticipo). El anticipo se guarda en la fila: cambiar los ajustes
-- después no altera reservas ya creadas.
create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  user_id uuid not null references auth.users (id) on delete cascade,
  court_id uuid not null references public.courts (id) on delete cascade,
  date date not null,
  hours smallint[] not null,
  total integer not null,
  status text not null default 'confirmed' check (status in ('pending', 'confirmed', 'cancelled', 'rejected')),
  payment_method text not null default 'none' check (payment_method in ('none', 'card', 'transfer')),
  deposit integer not null default 0,
  balance integer not null default 0,
  deposit_rule text,
  payment_status text not null default 'not_required'
    check (payment_status in ('not_required', 'processing', 'pending', 'approved', 'rejected', 'failed', 'expired')),
  payment_reference text,
  payment_proof_url text,          -- ruta en el bucket privado payment-proofs
  provider_payment_id text,        -- p. ej. id del PaymentIntent de Stripe
  card_brand text,
  card_last4 text,
  paid_at timestamptz,
  reviewed_by uuid references auth.users (id),
  review_note text,
  created_at timestamptz not null default now()
);

-- Una fila por hora reservada: la restricción UNIQUE impide reservas dobles.
-- Es pública (sin datos personales) para pintar la disponibilidad.
create table if not exists public.booking_slots (
  court_id uuid not null references public.courts (id) on delete cascade,
  date date not null,
  hour smallint not null check (hour between 0 and 23),
  booking_id uuid not null references public.bookings (id) on delete cascade,
  primary key (court_id, date, hour)
);

create index if not exists bookings_user_idx on public.bookings (user_id, date desc);

-- ----------------------------- Seguridad (RLS) -----------------------------
alter table public.profiles enable row level security;
alter table public.courts enable row level security;
alter table public.bookings enable row level security;
alter table public.booking_slots enable row level security;

create policy "perfil propio: leer" on public.profiles for select using (auth.uid() = id);
create policy "perfil propio: crear" on public.profiles for insert with check (auth.uid() = id);
create policy "perfil propio: editar" on public.profiles for update using (auth.uid() = id);

create policy "canchas: todos leen" on public.courts for select using (true);
create policy "canchas: dueño publica" on public.courts for insert with check (auth.uid() = owner_id);
create policy "canchas: dueño edita" on public.courts for update using (auth.uid() = owner_id);

create policy "reservas: propias" on public.bookings for select using (auth.uid() = user_id);
create policy "slots: todos leen" on public.booking_slots for select using (true);

-- Ajustes de anticipo y pagos (una sola fila). Todos leen; solo admin edita.
create table if not exists public.app_settings (
  id smallint primary key default 1 check (id = 1),
  value jsonb not null,
  updated_at timestamptz not null default now()
);
insert into public.app_settings (id, value) values (1, '{
  "depositRequired": true, "depositType": "percent", "depositPercent": 30, "depositFixed": 50000,
  "methods": {"card": true, "transfer": true},
  "transfer": {"bank": "", "accountType": "Ahorros", "accountNumber": "", "holder": "", "holderId": "",
               "instructions": "Usa tu código de reserva como referencia."}
}') on conflict (id) do nothing;
alter table public.app_settings enable row level security;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

-- Nadie puede asignarse un rol a sí mismo: solo un admin (o el editor SQL) cambia roles.
create or replace function public.protect_profile_role()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if; -- editor SQL / service role
  if tg_op = 'INSERT' and new.role <> 'player' and not public.is_admin() then new.role := 'player'; end if;
  if tg_op = 'UPDATE' and new.role is distinct from old.role and not public.is_admin() then
    raise exception 'No puedes cambiar tu rol.';
  end if;
  return new;
end $$;
drop trigger if exists protect_profile_role on public.profiles;
create trigger protect_profile_role before insert or update on public.profiles
  for each row execute function public.protect_profile_role();

create policy "ajustes: todos leen" on public.app_settings for select using (true);
create policy "ajustes: admin edita" on public.app_settings for update using (public.is_admin()) with check (public.is_admin());

-- PIN del panel: se guarda como hash bcrypt y NUNCA es legible desde el cliente (sin políticas).
create extension if not exists pgcrypto;
create table if not exists public.admin_secrets (
  id smallint primary key default 1 check (id = 1),
  pin_hash text not null
);
alter table public.admin_secrets enable row level security;
-- Define o cambia el PIN (ejecútalo en el editor SQL; NO uses 1234 en producción):
--   insert into public.admin_secrets (id, pin_hash) values (1, crypt('1234', gen_salt('bf')))
--   on conflict (id) do update set pin_hash = excluded.pin_hash;

create table if not exists public.admin_pin_attempts (
  user_id uuid primary key references auth.users (id) on delete cascade,
  fails smallint not null default 0,
  locked_until timestamptz
);
alter table public.admin_pin_attempts enable row level security;
-- Las reservas se crean/cancelan solo mediante las funciones de abajo.

-- ------------------------------ Funciones RPC ------------------------------
create or replace function public.create_booking(
  p_court_id uuid, p_date date, p_hours smallint[],
  p_method text default 'none', p_reference text default null, p_proof_path text default null
)
returns public.bookings language plpgsql security definer set search_path = public as $$
declare
  v_court public.courts;
  v_booking public.bookings;
  v_cfg jsonb;
  v_open smallint;
  v_close smallint;
  v_hour smallint;
  v_total integer;
  v_deposit integer := 0;
  v_required boolean;
  v_method text;
  v_rule text := 'none';
begin
  if auth.uid() is null then raise exception 'Debes iniciar sesión para reservar.'; end if;
  if coalesce(array_length(p_hours, 1), 0) = 0 then raise exception 'Selecciona al menos un horario.'; end if;

  select * into v_court from public.courts where id = p_court_id;
  if not found then raise exception 'La cancha no existe.'; end if;

  if extract(isodow from p_date) in (6, 7) then
    v_open := v_court.open_weekend; v_close := v_court.close_weekend;
  else
    v_open := v_court.open_weekday; v_close := v_court.close_weekday;
  end if;

  foreach v_hour in array p_hours loop
    if v_hour < v_open or v_hour >= v_close then raise exception 'Horario fuera de servicio.'; end if;
    if (p_date + make_time(v_hour, 0, 0)) < (now() at time zone 'America/Bogota') then
      raise exception 'Ese horario ya pasó.';
    end if;
  end loop;

  -- Libera apartados de tarjeta vencidos (15 min sin pagar).
  perform public.release_expired_holds();

  -- Anticipo calculado en el servidor con los ajustes vigentes.
  v_total := v_court.price_per_hour * array_length(p_hours, 1);
  select value into v_cfg from public.app_settings where id = 1;
  v_required := coalesce((v_cfg ->> 'depositRequired')::boolean, false)
    and (coalesce((v_cfg -> 'methods' ->> 'card')::boolean, false) or coalesce((v_cfg -> 'methods' ->> 'transfer')::boolean, false));
  if v_required then
    if v_cfg ->> 'depositType' = 'fixed' then
      v_deposit := least(v_total, coalesce((v_cfg ->> 'depositFixed')::integer, 0));
      v_rule := 'fijo:' || (v_cfg ->> 'depositFixed');
    else
      v_deposit := least(v_total, round(v_total * coalesce((v_cfg ->> 'depositPercent')::numeric, 0) / 100 / 100) * 100);
      v_rule := 'porcentaje:' || (v_cfg ->> 'depositPercent');
    end if;
    v_required := v_deposit > 0;
  end if;

  if v_required then
    if p_method not in ('card', 'transfer') or not coalesce((v_cfg -> 'methods' ->> p_method)::boolean, false) then
      raise exception 'Elige un método de pago habilitado para el anticipo.';
    end if;
    if p_method = 'transfer' and coalesce(length(trim(p_reference)), 0) < 4 then
      raise exception 'Escribe el número de comprobante de la transferencia.';
    end if;
    v_method := p_method;
  else
    v_method := 'none'; v_deposit := 0;
  end if;

  insert into public.bookings (
    code, user_id, court_id, date, hours, total, status,
    payment_method, deposit, balance, deposit_rule, payment_status, payment_reference, payment_proof_url
  ) values (
    'CY-' || upper(substr(md5(random()::text), 1, 5)), auth.uid(), p_court_id, p_date, p_hours, v_total,
    case when v_method = 'none' then 'confirmed' else 'pending' end,
    v_method, v_deposit, v_total - v_deposit, v_rule,
    case v_method when 'none' then 'not_required' when 'card' then 'processing' else 'pending' end,
    nullif(trim(p_reference), ''), p_proof_path
  ) returning * into v_booking;

  begin
    insert into public.booking_slots (court_id, date, hour, booking_id)
    select p_court_id, p_date, h, v_booking.id from unnest(p_hours) as h;
  exception when unique_violation then
    raise exception 'Alguien acaba de reservar uno de esos horarios. Elige otro.';
  end;

  return v_booking;
end $$;

-- Apartados de tarjeta que nunca se pagaron.
create or replace function public.release_expired_holds()
returns void language sql security definer set search_path = public as $$
  with expired as (
    update public.bookings set status = 'cancelled', payment_status = 'expired'
    where status = 'pending' and payment_status = 'processing' and created_at < now() - interval '15 minutes'
    returning id
  )
  delete from public.booking_slots where booking_id in (select id from expired);
$$;

-- El cliente avisa que el cobro con tarjeta falló: se libera el horario.
create or replace function public.release_hold(p_booking_id uuid, p_message text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.bookings set status = 'cancelled', payment_status = 'failed', review_note = p_message
  where id = p_booking_id and user_id = auth.uid() and status = 'pending' and payment_status = 'processing';
  delete from public.booking_slots where booking_id = p_booking_id
    and exists (select 1 from public.bookings b where b.id = p_booking_id and b.status = 'cancelled');
end $$;

-- Lo llama el webhook de Stripe (con la service role key) cuando el pago se aprueba.
create or replace function public.confirm_card_payment(p_booking_id uuid, p_provider_id text, p_brand text, p_last4 text)
returns public.bookings language plpgsql security definer set search_path = public as $$
declare v_booking public.bookings;
begin
  update public.bookings set status = 'confirmed', payment_status = 'approved', provider_payment_id = p_provider_id,
    card_brand = p_brand, card_last4 = p_last4, paid_at = now()
  where id = p_booking_id and payment_method = 'card' and status = 'pending'
  returning * into v_booking;
  return v_booking;
end $$;
revoke execute on function public.confirm_card_payment(uuid, text, text, text) from public, anon, authenticated;

create or replace function public.cancel_booking(p_booking_id uuid)
returns public.bookings language plpgsql security definer set search_path = public as $$
declare v_booking public.bookings;
begin
  update public.bookings set status = 'cancelled'
  where id = p_booking_id and user_id = auth.uid() and status in ('confirmed', 'pending')
  returning * into v_booking;
  if not found then raise exception 'No se encontró la reserva.'; end if;
  delete from public.booking_slots where booking_id = p_booking_id;
  return v_booking;
end $$;

-- ------------------------------- Funciones admin ------------------------------
create or replace function public.verify_admin_pin(p_pin text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_hash text;
  v_try public.admin_pin_attempts;
  v_max constant smallint := 5;
begin
  if not public.is_admin() then raise exception 'Acceso denegado: tu cuenta no tiene permisos de administrador.'; end if;
  select pin_hash into v_hash from public.admin_secrets where id = 1;
  if v_hash is null then raise exception 'El PIN de administrador no está configurado.'; end if;

  insert into public.admin_pin_attempts (user_id) values (auth.uid()) on conflict (user_id) do nothing;
  select * into v_try from public.admin_pin_attempts where user_id = auth.uid() for update;

  if v_try.locked_until is not null and v_try.locked_until > now() then
    return jsonb_build_object('ok', false, 'remaining', 0, 'locked_until', v_try.locked_until);
  end if;

  if crypt(p_pin, v_hash) = v_hash then
    update public.admin_pin_attempts set fails = 0, locked_until = null where user_id = auth.uid();
    return jsonb_build_object('ok', true);
  end if;

  if v_try.locked_until is not null then v_try.fails := 0; end if;
  v_try.fails := v_try.fails + 1;
  if v_try.fails >= v_max then
    update public.admin_pin_attempts set fails = 0, locked_until = now() + interval '60 seconds' where user_id = auth.uid();
    return jsonb_build_object('ok', false, 'remaining', 0, 'locked_until', now() + interval '60 seconds');
  end if;
  update public.admin_pin_attempts set fails = v_try.fails, locked_until = null where user_id = auth.uid();
  return jsonb_build_object('ok', false, 'remaining', v_max - v_try.fails, 'locked_until', null);
end $$;

create or replace function public.admin_list_bookings()
returns table (
  id uuid, code text, user_id uuid, user_name text, user_contact text, court_id uuid, date date, hours smallint[],
  total integer, status text, payment_method text, deposit integer, balance integer, deposit_rule text,
  payment_status text, payment_reference text, payment_proof_url text, provider_payment_id text,
  card_brand text, card_last4 text, paid_at timestamptz, review_note text, created_at timestamptz
) language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Acceso denegado.'; end if;
  perform public.release_expired_holds();
  return query
    select b.id, b.code, b.user_id, coalesce(p.name, 'Jugador'), coalesce(p.phone, u.email::text), b.court_id, b.date, b.hours,
      b.total, b.status, b.payment_method, b.deposit, b.balance, b.deposit_rule,
      b.payment_status, b.payment_reference, b.payment_proof_url, b.provider_payment_id,
      b.card_brand, b.card_last4, b.paid_at, b.review_note, b.created_at
    from public.bookings b
    left join public.profiles p on p.id = b.user_id
    left join auth.users u on u.id = b.user_id
    where b.date >= current_date - 30
    order by b.created_at desc;
end $$;

create or replace function public.admin_review_transfer(p_booking_id uuid, p_approve boolean, p_note text default '')
returns public.bookings language plpgsql security definer set search_path = public as $$
declare v_booking public.bookings;
begin
  if not public.is_admin() then raise exception 'Acceso denegado.'; end if;
  update public.bookings set
    status = case when p_approve then 'confirmed' else 'rejected' end,
    payment_status = case when p_approve then 'approved' else 'rejected' end,
    paid_at = case when p_approve then now() else null end,
    reviewed_by = auth.uid(),
    review_note = nullif(p_note, '')
  where id = p_booking_id and payment_method = 'transfer' and status = 'pending'
  returning * into v_booking;
  if not found then raise exception 'Esta reserva ya fue revisada.'; end if;
  if not p_approve then delete from public.booking_slots where booking_id = p_booking_id; end if;
  return v_booking;
end $$;

grant execute on function public.create_booking(uuid, date, smallint[], text, text, text) to authenticated;
grant execute on function public.cancel_booking(uuid) to authenticated;
grant execute on function public.release_hold(uuid, text) to authenticated;
grant execute on function public.verify_admin_pin(text) to authenticated;
grant execute on function public.admin_list_bookings() to authenticated;
grant execute on function public.admin_review_transfer(uuid, boolean, text) to authenticated;

-- ----------------------------- Almacenamiento ------------------------------
insert into storage.buckets (id, name, public) values ('court-photos', 'court-photos', true)
on conflict (id) do nothing;

create policy "fotos: todos leen" on storage.objects for select using (bucket_id = 'court-photos');
create policy "fotos: usuarios suben a su carpeta" on storage.objects for insert to authenticated
  with check (bucket_id = 'court-photos' and (storage.foldername(name))[1] = auth.uid()::text);

-- Comprobantes de transferencia: bucket privado. El jugador sube a su carpeta; solo admin lee.
insert into storage.buckets (id, name, public) values ('payment-proofs', 'payment-proofs', false)
on conflict (id) do nothing;
create policy "comprobantes: jugador sube" on storage.objects for insert to authenticated
  with check (bucket_id = 'payment-proofs' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "comprobantes: admin lee" on storage.objects for select to authenticated
  using (bucket_id = 'payment-proofs' and public.is_admin());

-- ------------------------------ Datos de ejemplo ----------------------------
insert into public.courts (name, type, price_per_hour, rating, reviews, address, city, lat, lng,
  open_weekday, close_weekday, open_weekend, close_weekend, amenities, description) values
  ('La Bombonera 5', 'Fútbol 5', 90000, 4.8, 214, 'Cra. 15 #93-47, Chicó Norte', 'Bogotá', 4.6767, -74.0484, 6, 23, 7, 22,
    '{parqueo,iluminacion,duchas,tienda,camerinos}', 'Grama sintética de última generación y graderías.'),
  ('Estadio Rincón del Gol', 'Fútbol 7', 140000, 4.6, 158, 'Av. Suba #116-20, Suba', 'Bogotá', 4.7016, -74.0712, 7, 23, 7, 23,
    '{parqueo,iluminacion,tienda,camerinos}', 'Cancha amplia con iluminación LED.'),
  ('Arena Techada Galerías', 'Fútbol 5', 110000, 4.9, 302, 'Calle 53 #24-18, Galerías', 'Bogotá', 4.6421, -74.0763, 8, 23, 8, 22,
    '{iluminacion,duchas,tienda,camerinos,cubierta}', 'Cancha 100% techada. Balones y petos incluidos.'),
  ('Complejo El Campín 11', 'Fútbol 11', 320000, 4.5, 87, 'Cra. 30 #57-60, Teusaquillo', 'Bogotá', 4.6468, -74.0779, 6, 22, 6, 20,
    '{parqueo,iluminacion,duchas,camerinos}', 'Cancha reglamentaria con medidas FIFA.');
