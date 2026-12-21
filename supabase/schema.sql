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
  created_at timestamptz not null default now()
);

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

-- Reservas
create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  user_id uuid not null references auth.users (id) on delete cascade,
  court_id uuid not null references public.courts (id) on delete cascade,
  date date not null,
  hours smallint[] not null,
  total integer not null,
  status text not null default 'confirmed' check (status in ('confirmed', 'cancelled')),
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
-- Las reservas se crean/cancelan solo mediante las funciones de abajo.

-- ------------------------------ Funciones RPC ------------------------------
create or replace function public.create_booking(p_court_id uuid, p_date date, p_hours smallint[])
returns public.bookings language plpgsql security definer set search_path = public as $$
declare
  v_court public.courts;
  v_booking public.bookings;
  v_open smallint;
  v_close smallint;
  v_hour smallint;
  v_code text;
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

  v_code := 'CY-' || upper(substr(md5(random()::text), 1, 5));

  insert into public.bookings (code, user_id, court_id, date, hours, total)
  values (v_code, auth.uid(), p_court_id, p_date, p_hours, v_court.price_per_hour * array_length(p_hours, 1))
  returning * into v_booking;

  begin
    insert into public.booking_slots (court_id, date, hour, booking_id)
    select p_court_id, p_date, h, v_booking.id from unnest(p_hours) as h;
  exception when unique_violation then
    raise exception 'Alguien acaba de reservar uno de esos horarios. Elige otro.';
  end;

  return v_booking;
end $$;

create or replace function public.cancel_booking(p_booking_id uuid)
returns public.bookings language plpgsql security definer set search_path = public as $$
declare v_booking public.bookings;
begin
  update public.bookings set status = 'cancelled'
  where id = p_booking_id and user_id = auth.uid() and status = 'confirmed'
  returning * into v_booking;
  if not found then raise exception 'No se encontró la reserva.'; end if;
  delete from public.booking_slots where booking_id = p_booking_id;
  return v_booking;
end $$;

grant execute on function public.create_booking(uuid, date, smallint[]) to authenticated;
grant execute on function public.cancel_booking(uuid) to authenticated;

-- ----------------------------- Almacenamiento ------------------------------
insert into storage.buckets (id, name, public) values ('court-photos', 'court-photos', true)
on conflict (id) do nothing;

create policy "fotos: todos leen" on storage.objects for select using (bucket_id = 'court-photos');
create policy "fotos: usuarios suben a su carpeta" on storage.objects for insert to authenticated
  with check (bucket_id = 'court-photos' and (storage.foldername(name))[1] = auth.uid()::text);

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
