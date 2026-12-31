-- ============================================================================
-- Cancha PWA · Esquema
-- Ejecutar primero este archivo y después rls.sql.
-- RLS queda encendido aquí mismo: entre un archivo y otro nadie puede leer nada.
-- ============================================================================
begin;

create extension if not exists btree_gist with schema extensions;

-- Funciones internas. Este esquema no se expone en la API.
create schema if not exists private;
revoke all on schema private from public;

-- ── Tipos ───────────────────────────────────────────────────────────────────

create type public.user_role as enum ('jugador', 'canchero', 'admin', 'creador');
create type public.membership_status as enum ('activa', 'suspendida', 'cancelada');
create type public.match_format as enum ('futbol5', 'futbol7', 'futbol11');
create type public.pitch_surface as enum ('sintetica', 'natural', 'losa');
create type public.pitch_weather as enum ('normal', 'lluvia', 'cerrada_por_clima');
create type public.reservation_status as enum (
  'hold_5m', 'pendiente_comprobante', 'confirmada', 'reprogramada_lluvia', 'no_llego', 'cancelada'
);
-- app: la hace el jugador. asistida: la carga el canchero y pide anticipo.
-- de_palabra: acuerdo verbal, sin anticipo.
create type public.reservation_origin as enum ('app', 'asistida', 'de_palabra');
create type public.match_category as enum ('infantil', 'juvenil', 'libre');
create type public.challenge_status as enum ('abierta', 'aceptada', 'jugada', 'cancelada');
create type public.team_member_status as enum ('invitado', 'activo');
create type public.player_position as enum ('portero', 'defensa', 'medio', 'delantero');
create type public.fitting_type as enum ('jugador_busca_equipo', 'equipo_busca_jugador', 'refuerzo');
create type public.fitting_status as enum ('abierto', 'en_conversacion', 'cerrado');

-- ── Perfiles ────────────────────────────────────────────────────────────────

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  nombre text not null check (char_length(btrim(nombre)) between 1 and 80),
  usuario text not null unique check (usuario ~ '^[a-z0-9_.]{3,20}$'),
  avatar_url text,
  zona text,
  ciudad text,
  edad smallint check (edad between 5 and 100),
  telefono text check (char_length(telefono) <= 25),
  xp integer not null default 0 check (xp >= 0),
  nivel integer not null generated always as (1 + xp / 100) stored,
  partidos_jugados integer not null default 0 check (partidos_jugados >= 0),
  partidos_ganados integer not null default 0 check (partidos_ganados between 0 and partidos_jugados),
  racha integer not null default 0 check (racha >= 0),
  contador_10_1 smallint not null default 0 check (contador_10_1 between 0 and 10),
  rol public.user_role not null default 'jugador',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on column public.profiles.usuario is 'Sin la @, en minúsculas. La app la agrega al mostrarlo.';
comment on column public.profiles.contador_10_1 is 'Partidos acumulados hacia el 10+1. Se detiene en 10; el canje aún no está definido.';

-- ── Membresías y canchas ────────────────────────────────────────────────────

create table public.memberships (
  id uuid primary key default gen_random_uuid(),
  canchero_id uuid not null references public.profiles (id) on delete restrict,
  estado public.membership_status not null default 'activa',
  vence_en timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, canchero_id)
);
create index memberships_canchero_idx on public.memberships (canchero_id);

create table public.pitches (
  id uuid primary key default gen_random_uuid(),
  canchero_id uuid not null references public.profiles (id) on delete restrict,
  membresia_id uuid not null,
  nombre text not null check (char_length(btrim(nombre)) between 1 and 80),
  formato public.match_format not null,
  superficie public.pitch_surface not null default 'sintetica',
  -- Ubicación
  zona text not null,
  ciudad text not null,
  direccion text,
  lat double precision check (lat between -90 and 90),
  lng double precision check (lng between -180 and 180),
  zona_horaria text not null default 'America/El_Salvador',
  -- Horario y tarifa
  apertura time not null default '16:00',
  cierre time not null default '23:30',
  turno_min smallint not null default 90 check (turno_min between 30 and 240),
  tarifa_hora numeric(10, 2) not null check (tarifa_hora >= 0),
  tarifa_noche_hora numeric(10, 2) check (tarifa_noche_hora >= 0),
  noche_desde time not null default '18:00',
  recargo_fin_semana_hora numeric(10, 2) not null default 0 check (recargo_fin_semana_hora >= 0),
  anticipo_pct smallint not null default 0 check (anticipo_pct between 0 and 100),
  reglas text,
  -- Clima e iluminación
  techada boolean not null default false,
  iluminacion boolean not null default true,
  clima public.pitch_weather not null default 'normal',
  activa boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((lat is null) = (lng is null)),
  -- La membresía tiene que ser del mismo canchero.
  foreign key (membresia_id, canchero_id) references public.memberships (id, canchero_id) on delete restrict
);
comment on column public.pitches.cierre is 'Si es menor o igual que apertura, el cierre es al día siguiente.';

-- Límite del plan: una sola cancha activa por membresía.
create unique index pitches_una_activa_por_membresia on public.pitches (membresia_id) where activa;
create index pitches_canchero_idx on public.pitches (canchero_id);
create index pitches_membresia_idx on public.pitches (membresia_id, canchero_id);
create index pitches_busqueda_idx on public.pitches (ciudad, zona) where activa;

-- ── Promociones ─────────────────────────────────────────────────────────────

create table public.promotions (
  id uuid primary key default gen_random_uuid(),
  pitch_id uuid not null references public.pitches (id) on delete cascade,
  titulo text not null default 'Oferta relámpago',
  descuento_pct smallint not null check (descuento_pct in (25, 50, 75)),
  start_time timestamptz not null,
  end_time timestamptz not null,
  activa boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_time > start_time)
);
comment on table public.promotions is 'El descuento se aplica solo a reservas que caben enteras entre start_time y end_time.';
create index promotions_pitch_idx on public.promotions (pitch_id, start_time) where activa;

-- ── Reservas ────────────────────────────────────────────────────────────────

create table public.reservations (
  id uuid primary key default gen_random_uuid(),
  pitch_id uuid not null references public.pitches (id) on delete restrict,
  -- Vacío cuando el canchero reserva para alguien sin cuenta.
  jugador_id uuid references public.profiles (id) on delete set null,
  creada_por uuid references public.profiles (id) on delete set null,
  origen public.reservation_origin not null default 'app',
  start_time timestamptz not null,
  end_time timestamptz not null,
  estado public.reservation_status not null default 'hold_5m',
  hold_expira_en timestamptz,
  codigo_checkin text not null check (codigo_checkin ~ '^[0-9]{4}$'),
  check_in_en timestamptz,
  contacto_nombre text not null check (char_length(btrim(contacto_nombre)) between 1 and 80),
  contacto_telefono text check (char_length(contacto_telefono) <= 25),
  precio_total numeric(10, 2) not null check (precio_total >= 0),
  anticipo_monto numeric(10, 2) not null default 0,
  promocion_id uuid references public.promotions (id) on delete set null,
  comprobante_path text,
  reprogramada_de uuid unique references public.reservations (id) on delete restrict,
  motivo_cancelacion text,
  notas text,
  -- Día en la cancha; evita códigos repetidos en la misma jornada.
  fecha_local date not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_time > start_time and end_time <= start_time + interval '6 hours'),
  check (anticipo_monto between 0 and precio_total),
  check (estado <> 'hold_5m' or hold_expira_en is not null),
  -- Solo los estados que ocupan la cancha chocan. Sin este filtro, una reserva
  -- cancelada dejaría el horario bloqueado para siempre.
  constraint reservations_sin_doble_reserva exclude using gist (
    pitch_id with =,
    tstzrange(start_time, end_time) with &&
  ) where (estado in ('hold_5m', 'pendiente_comprobante', 'confirmada'))
);

create unique index reservations_codigo_del_dia on public.reservations (pitch_id, fecha_local, codigo_checkin)
  where estado in ('hold_5m', 'pendiente_comprobante', 'confirmada');
-- Un jugador aparta un horario a la vez: nadie acapara la agenda.
create unique index reservations_un_hold_por_jugador on public.reservations (jugador_id) where estado = 'hold_5m';
create index reservations_jugador_idx on public.reservations (jugador_id, start_time desc);
create index reservations_agenda_idx on public.reservations (pitch_id, start_time);
create index reservations_creada_por_idx on public.reservations (creada_por);
create index reservations_promocion_idx on public.reservations (promocion_id);

-- ── Equipos ─────────────────────────────────────────────────────────────────

create table public.teams (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (char_length(btrim(nombre)) between 1 and 60),
  capitan_id uuid not null references public.profiles (id) on delete cascade,
  escudo_url text,
  categoria public.match_category not null default 'libre',
  zona text,
  ciudad text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index teams_capitan_idx on public.teams (capitan_id);

create table public.team_members (
  team_id uuid not null references public.teams (id) on delete cascade,
  jugador_id uuid not null references public.profiles (id) on delete cascade,
  estado public.team_member_status not null default 'invitado',
  created_at timestamptz not null default now(),
  primary key (team_id, jugador_id)
);
create index team_members_jugador_idx on public.team_members (jugador_id);

-- ── Retas ───────────────────────────────────────────────────────────────────

create table public.match_challenges (
  id uuid primary key default gen_random_uuid(),
  equipo_local_id uuid not null references public.teams (id) on delete cascade,
  equipo_rival_id uuid references public.teams (id) on delete set null,
  categoria public.match_category not null default 'libre',
  formato public.match_format not null,
  start_time timestamptz not null,
  -- Publicar una reta no reserva la cancha.
  pitch_id uuid references public.pitches (id) on delete set null,
  mensaje text check (char_length(mensaje) <= 280),
  estado public.challenge_status not null default 'abierta',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (equipo_rival_id <> equipo_local_id)
);
create index match_challenges_abiertas_idx on public.match_challenges (categoria, start_time) where estado = 'abierta';
create index match_challenges_local_idx on public.match_challenges (equipo_local_id);
create index match_challenges_rival_idx on public.match_challenges (equipo_rival_id);
create index match_challenges_pitch_idx on public.match_challenges (pitch_id);

-- ── Fichajes ────────────────────────────────────────────────────────────────

create table public.player_fittings (
  id uuid primary key default gen_random_uuid(),
  tipo public.fitting_type not null,
  autor_id uuid not null references public.profiles (id) on delete cascade,
  team_id uuid references public.teams (id) on delete cascade,
  challenge_id uuid references public.match_challenges (id) on delete cascade,
  posicion public.player_position,
  categoria public.match_category not null default 'libre',
  zona text,
  detalle text check (char_length(detalle) <= 280),
  estado public.fitting_status not null default 'abierto',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((tipo = 'jugador_busca_equipo') = (team_id is null)),
  check ((tipo = 'refuerzo') = (challenge_id is not null))
);
create index player_fittings_abiertos_idx on public.player_fittings (tipo, created_at desc) where estado = 'abierto';
create index player_fittings_autor_idx on public.player_fittings (autor_id);
create index player_fittings_team_idx on public.player_fittings (team_id);
create index player_fittings_challenge_idx on public.player_fittings (challenge_id);

-- ── Auditoría ───────────────────────────────────────────────────────────────

create table public.audit_logs (
  id bigint generated always as identity primary key,
  -- Sin llave foránea: el registro sobrevive aunque se borre la cuenta.
  actor_id uuid,
  actor_rol public.user_role,
  accion text not null check (accion in ('INSERT', 'UPDATE', 'DELETE')),
  tabla text not null,
  registro_id uuid not null,
  antes jsonb,
  despues jsonb,
  created_at timestamptz not null default now()
);
create index audit_logs_registro_idx on public.audit_logs (tabla, registro_id, created_at desc);
create index audit_logs_fecha_idx on public.audit_logs (created_at desc);

alter table public.profiles enable row level security;
alter table public.memberships enable row level security;
alter table public.pitches enable row level security;
alter table public.promotions enable row level security;
alter table public.reservations enable row level security;
alter table public.teams enable row level security;
alter table public.team_members enable row level security;
alter table public.match_challenges enable row level security;
alter table public.player_fittings enable row level security;
alter table public.audit_logs enable row level security;

-- ============================================================================
-- Funciones de apoyo
-- Son SECURITY DEFINER para no caer en recursión de RLS; por eso viven en
-- "private" y siempre parten de auth.uid().
-- ============================================================================

create function private.mi_rol() returns public.user_role
language sql stable security definer set search_path = '' as $$
  select rol from public.profiles where id = (select auth.uid())
$$;

create function private.es_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(private.mi_rol() in ('admin', 'creador'), false)
$$;

create function private.mis_canchas() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select id from public.pitches
  where canchero_id = (select auth.uid()) and private.mi_rol() <> 'jugador'
$$;

create function private.gestiona_cancha(p_pitch uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.es_staff() or p_pitch in (select private.mis_canchas())
$$;

create function private.mis_equipos() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select id from public.teams where capitan_id = (select auth.uid())
$$;

create function private.membresia_vigente(p_membresia uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.memberships where id = p_membresia and estado = 'activa' and vence_en > now()
  )
$$;

create function private.calcular_precio(p public.pitches, p_inicio timestamptz, p_fin timestamptz) returns numeric
language sql stable set search_path = '' as $$
  select round(
    (
      case when l.inicio::time >= p.noche_desde or l.inicio::time < p.apertura
        then coalesce(p.tarifa_noche_hora, p.tarifa_hora) else p.tarifa_hora end
      + case when extract(isodow from l.inicio) >= 6 then p.recargo_fin_semana_hora else 0 end
    ) * extract(epoch from p_fin - p_inicio) / 3600, 2)
  from (select p_inicio at time zone p.zona_horaria as inicio) l
$$;

-- ============================================================================
-- Triggers
-- En todos, auth.uid() vacío significa servidor (service_role o editor SQL):
-- ahí no se aplican las reglas por usuario.
-- ============================================================================

create function private.marcar_actualizacion() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ── Alta de usuario ─────────────────────────────────────────────────────────
-- El rol nunca se toma de los metadatos: el usuario puede escribirlos.

-- Alta automática: la primera vez que alguien entra, con cualquier método, nace su perfil
-- como jugador, con nivel 1, 0 XP y racha 0. Del proveedor solo se toman nombre, foto y
-- teléfono: esos datos los puede escribir el usuario, así que nunca deciden el rol.
-- "Jugador" es el nombre provisional; la app lo reconoce y pide el de verdad.
create function private.alta_perfil(new auth.users) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_defecto text := 'jugador_' || substr(replace(new.id::text, '-', ''), 1, 12);
  v_usuario text := lower(ltrim(btrim(new.raw_user_meta_data ->> 'usuario'), '@'));
  v_nombre text := left(btrim(coalesce(new.raw_user_meta_data ->> 'nombre', new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', '')), 80);
  v_foto text := coalesce(new.raw_user_meta_data ->> 'avatar_url', new.raw_user_meta_data ->> 'picture');
  -- Supabase guarda el teléfono sin el signo más.
  v_telefono text := left('+' || nullif(ltrim(new.phone, '+'), ''), 25);
begin
  if v_usuario is null or v_usuario !~ '^[a-z0-9_.]{3,20}$' then
    v_usuario := v_defecto;
  end if;
  insert into public.profiles (id, nombre, usuario, avatar_url, telefono)
  values (new.id, coalesce(nullif(v_nombre, ''), 'Jugador'), v_usuario,
          v_foto, v_telefono)
  on conflict (usuario) do nothing;
  -- Un nombre de usuario ocupado no debe impedir el registro.
  if not found then
    insert into public.profiles (id, nombre, usuario, avatar_url, telefono)
    values (new.id, coalesce(nullif(v_nombre, ''), 'Jugador'), v_defecto,
            v_foto, v_telefono);
  end if;
end $$;

create function private.crear_perfil() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.alta_perfil(new);
  return new;
end $$;

create trigger crear_perfil after insert on auth.users
  for each row execute function private.crear_perfil();

-- Quien se registró antes de instalar este archivo.
select private.alta_perfil(u) from auth.users u where not exists (select 1 from public.profiles p where p.id = u.id);

-- ── Canchas ─────────────────────────────────────────────────────────────────

create function private.validar_cancha() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = new.zona_horaria) then
    raise exception 'Zona horaria no válida: %', new.zona_horaria using errcode = '22023';
  end if;
  if new.activa and (tg_op = 'INSERT' or not old.activa or new.membresia_id <> old.membresia_id)
     and not private.membresia_vigente(new.membresia_id) then
    raise exception 'La membresía no está vigente' using errcode = 'P0001';
  end if;
  return new;
end $$;

create trigger validar_cancha before insert or update of activa, membresia_id, zona_horaria on public.pitches
  for each row execute function private.validar_cancha();

-- ── Reservas: alta ──────────────────────────────────────────────────────────
-- El cliente manda cancha, horario y contacto. Precio, anticipo, código, estado
-- y vencimiento los decide el servidor.

create function private.preparar_reserva() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_gestor boolean;
  v_pitch public.pitches;
  v_original public.reservations;
  v_inicio timestamp;
  v_abre timestamp;
  v_cierra timestamp;
  v_minutos numeric;
  v_descuento smallint;
begin
  -- El candado pone en fila a quienes reservan la misma cancha a la vez. La restricción
  -- reservations_sin_doble_reserva queda como última palabra.
  select * into v_pitch from public.pitches where id = new.pitch_id for no key update;
  if not found or not v_pitch.activa or not private.membresia_vigente(v_pitch.membresia_id) then
    raise exception 'La cancha no está disponible' using errcode = 'P0001';
  end if;
  v_gestor := v_uid is null or private.gestiona_cancha(new.pitch_id);

  v_inicio := new.start_time at time zone v_pitch.zona_horaria;
  new.fecha_local := v_inicio::date;
  new.creada_por := v_uid;
  new.check_in_en := null;
  new.hold_expira_en := null;

  -- Los apartados vencidos liberan su horario en cuanto alguien intenta reservar.
  update public.reservations
  set estado = 'cancelada', motivo_cancelacion = 'hold_vencido'
  where estado = 'hold_5m' and hold_expira_en <= now()
    and (pitch_id = new.pitch_id or jugador_id = coalesce(new.jugador_id, v_uid));

  if new.reprogramada_de is not null then
    -- Solo llega aquí reprogramar_por_lluvia(): conserva precio, anticipo y contacto.
    select * into strict v_original from public.reservations where id = new.reprogramada_de;
    new.jugador_id := v_original.jugador_id;
    new.origen := v_original.origen;
    new.contacto_nombre := v_original.contacto_nombre;
    new.contacto_telefono := v_original.contacto_telefono;
    new.precio_total := v_original.precio_total;
    new.anticipo_monto := v_original.anticipo_monto;
    new.promocion_id := v_original.promocion_id;
    new.comprobante_path := v_original.comprobante_path;
    new.estado := 'confirmada';
  else
    if new.origen <> 'app' and not v_gestor then
      raise exception 'Solo el canchero puede cargar reservas asistidas o de palabra' using errcode = '42501';
    end if;

    select id, descuento_pct into new.promocion_id, v_descuento
    from public.promotions
    where pitch_id = new.pitch_id and activa and start_time <= new.start_time and end_time >= new.end_time
    order by descuento_pct desc limit 1;

    -- El canchero puede pactar otro precio; el jugador no.
    if new.origen = 'app' or new.precio_total is null then
      new.precio_total := round(
        private.calcular_precio(v_pitch, new.start_time, new.end_time) * (100 - coalesce(v_descuento, 0)) / 100, 2);
    else
      new.promocion_id := null;
    end if;
    new.anticipo_monto := case when new.origen = 'de_palabra' then 0
                               else round(new.precio_total * v_pitch.anticipo_pct / 100, 2) end;

    if new.origen = 'app' then
      new.jugador_id := coalesce(v_uid, new.jugador_id);
      new.estado := 'hold_5m';
      new.hold_expira_en := now() + interval '5 minutes';

      if v_pitch.clima = 'cerrada_por_clima' and new.start_time < now() + interval '12 hours' then
        raise exception 'La cancha está cerrada por clima' using errcode = 'P0001';
      end if;
      if new.start_time <= now() or new.start_time > now() + interval '60 days' then
        raise exception 'El horario debe ser futuro y dentro de los próximos 60 días' using errcode = 'P0001';
      end if;
      -- Debe caer en los turnos de la cancha, aunque el cierre sea pasada la medianoche.
      v_abre := (v_inicio - v_pitch.apertura::interval)::date + v_pitch.apertura;
      v_cierra := v_abre::date + v_pitch.cierre
                  + case when v_pitch.cierre <= v_pitch.apertura then interval '1 day' else interval '0' end;
      v_minutos := extract(epoch from new.end_time - new.start_time) / 60;
      if v_inicio + (new.end_time - new.start_time) > v_cierra
         or v_minutos % v_pitch.turno_min <> 0
         or (extract(epoch from v_inicio - v_abre) / 60) % v_pitch.turno_min <> 0 then
        raise exception 'Ese horario no coincide con los turnos de la cancha' using errcode = 'P0001';
      end if;
    else
      new.estado := case when new.anticipo_monto > 0 then 'pendiente_comprobante' else 'confirmada' end;
    end if;

    if new.jugador_id is not null then
      select coalesce(nullif(btrim(new.contacto_nombre), ''), nombre), coalesce(new.contacto_telefono, telefono)
      into new.contacto_nombre, new.contacto_telefono
      from public.profiles where id = new.jugador_id;
    end if;
  end if;

  if new.end_time <= now() then
    raise exception 'Ese horario ya pasó' using errcode = 'P0001';
  end if;

  for i in 1..50 loop
    new.codigo_checkin := lpad(floor(random() * 10000)::int::text, 4, '0');
    exit when not exists (
      select 1 from public.reservations
      where pitch_id = new.pitch_id and fecha_local = new.fecha_local and codigo_checkin = new.codigo_checkin
        and estado in ('hold_5m', 'pendiente_comprobante', 'confirmada')
    );
  end loop;
  return new;
end $$;

create trigger preparar_reserva before insert on public.reservations
  for each row execute function private.preparar_reserva();

-- ── Reservas: cambios de estado ─────────────────────────────────────────────

create function private.validar_cambio_reserva() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_vencido boolean := old.estado = 'hold_5m' and old.hold_expira_en <= now();
  v_permitido boolean;
begin
  if auth.uid() is null or (v_vencido and new.estado = 'cancelada') then
    return new;
  end if;

  if new.comprobante_path is distinct from old.comprobante_path
     and old.estado not in ('hold_5m', 'pendiente_comprobante') then
    raise exception 'Ya no se puede cambiar el comprobante' using errcode = 'P0001';
  end if;
  if new.estado = old.estado then
    return new;
  end if;

  if private.gestiona_cancha(old.pitch_id) then
    v_permitido := case old.estado
      when 'hold_5m' then new.estado in ('confirmada', 'cancelada')
      when 'pendiente_comprobante' then new.estado in ('confirmada', 'cancelada')
      when 'confirmada' then old.check_in_en is null and (
        new.estado in ('reprogramada_lluvia', 'cancelada') or (new.estado = 'no_llego' and old.start_time <= now()))
      when 'no_llego' then new.estado = 'confirmada'
      else false end;
  else
    v_permitido := case old.estado
      when 'hold_5m' then new.estado = 'cancelada' or new.estado = 'pendiente_comprobante'
      when 'pendiente_comprobante' then new.estado = 'cancelada'
      when 'confirmada' then new.estado = 'cancelada' and old.start_time > now() and old.check_in_en is null
      else false end;
    if v_vencido then
      raise exception 'El apartado venció. Vuelve a elegir horario' using errcode = 'P0001';
    end if;
    if new.estado = 'pendiente_comprobante' and new.anticipo_monto > 0 and new.comprobante_path is null then
      raise exception 'Falta el comprobante del anticipo' using errcode = 'P0001';
    end if;
  end if;

  if not v_permitido then
    raise exception 'No se puede pasar de % a %', old.estado, new.estado using errcode = 'P0001';
  end if;
  return new;
end $$;

create trigger validar_cambio_reserva before update on public.reservations
  for each row execute function private.validar_cambio_reserva();

-- Cada llegada registrada suma partido, 10 XP y avance del 10+1.
create function private.sumar_partido() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles
  set partidos_jugados = partidos_jugados + 1, xp = xp + 10, contador_10_1 = least(contador_10_1 + 1, 10)
  where id = new.jugador_id;
  return null;
end $$;

create trigger sumar_partido after update of check_in_en on public.reservations
  for each row when (old.check_in_en is null and new.check_in_en is not null and new.jugador_id is not null)
  execute function private.sumar_partido();

-- ── Equipos y retas ─────────────────────────────────────────────────────────

create function private.agregar_capitan() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.team_members (team_id, jugador_id, estado) values (new.id, new.capitan_id, 'activo');
  return null;
end $$;

create trigger agregar_capitan after insert on public.teams
  for each row execute function private.agregar_capitan();

create function private.validar_cambio_reta() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- Si el equipo rival se retira o se borra, la reta vuelve a buscar rival.
  if new.equipo_rival_id is null and new.estado = 'aceptada' then
    new.estado := 'abierta';
  end if;
  if auth.uid() is null or private.es_staff() then
    return new;
  end if;

  if old.estado <> 'abierta' and (new.start_time, new.pitch_id, new.formato, new.categoria)
     is distinct from (old.start_time, old.pitch_id, old.formato, old.categoria) then
    raise exception 'La reta ya fue aceptada; no se pueden cambiar sus datos' using errcode = 'P0001';
  end if;
  if new.estado <> old.estado and not (
    (old.estado = 'abierta' and new.estado = 'aceptada' and new.equipo_rival_id is not null)
    or (old.estado = 'aceptada' and new.estado = 'abierta' and new.equipo_rival_id is null)
    or (old.estado in ('abierta', 'aceptada') and new.estado = 'cancelada')
    or (old.estado = 'aceptada' and new.estado = 'jugada' and old.start_time <= now())
  ) then
    raise exception 'No se puede pasar de % a %', old.estado, new.estado using errcode = 'P0001';
  end if;
  return new;
end $$;

create trigger validar_cambio_reta before update on public.match_challenges
  for each row execute function private.validar_cambio_reta();

-- ── Auditoría ───────────────────────────────────────────────────────────────
-- En los UPDATE se guardan solo las columnas que cambiaron. Teléfono y edad no
-- se copian: como el registro no se borra, quedarían ahí para siempre.

create function private.auditar() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_ocultas text[] := array['telefono', 'contacto_telefono', 'edad', 'nivel', 'updated_at'];
  v_antes jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) - v_ocultas end;
  v_despues jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) - v_ocultas end;
  v_id uuid := coalesce(v_despues, v_antes) ->> 'id';
  v_antes_dif jsonb;
begin
  if tg_op = 'UPDATE' then
    select jsonb_object_agg(a.key, a.value) into v_antes_dif
    from jsonb_each(v_antes) a where a.value is distinct from v_despues -> a.key;
    if v_antes_dif is null then
      return null;
    end if;
    select jsonb_object_agg(d.key, d.value) into v_despues
    from jsonb_each(v_despues) d where v_antes_dif ? d.key;
    v_antes := v_antes_dif;
  end if;
  insert into public.audit_logs (actor_id, actor_rol, accion, tabla, registro_id, antes, despues)
  values (auth.uid(), private.mi_rol(), tg_op, tg_table_name, v_id, v_antes, v_despues);
  return null;
end $$;

create function private.impedir_cambios() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'audit_logs es inmutable' using errcode = '42501';
end $$;

create trigger audit_logs_inmutable before update or delete on public.audit_logs
  for each row execute function private.impedir_cambios();
create trigger audit_logs_sin_truncate before truncate on public.audit_logs
  for each statement execute function private.impedir_cambios();

do $$
declare t text;
begin
  foreach t in array array['profiles', 'memberships', 'pitches', 'promotions', 'reservations', 'teams', 'match_challenges', 'player_fittings'] loop
    execute format('create trigger marcar_actualizacion before update on public.%I for each row execute function private.marcar_actualizacion()', t);
    execute format('create trigger auditar after insert or update or delete on public.%I for each row execute function private.auditar()', t);
  end loop;
end $$;

-- ============================================================================
-- Operaciones que RLS sola no puede expresar.
-- La lógica está en "private"; en "public" queda la puerta que llama la app.
-- ============================================================================

-- Horarios tomados, sin revelar quién reservó.
create function private.horarios_ocupados(p_pitch uuid, p_desde timestamptz, p_hasta timestamptz)
returns table (start_time timestamptz, end_time timestamptz)
language sql stable security definer set search_path = '' as $$
  select r.start_time, r.end_time from public.reservations r
  where auth.uid() is not null and r.pitch_id = p_pitch
    and tstzrange(r.start_time, r.end_time) && tstzrange(p_desde, p_hasta)
    and (r.estado in ('pendiente_comprobante', 'confirmada') or (r.estado = 'hold_5m' and r.hold_expira_en > now()))
  order by r.start_time
$$;

-- Teléfono y edad: solo el dueño de la cuenta y el staff.
create function private.perfil_completo(p_id uuid) returns setof public.profiles
language sql stable security definer set search_path = '' as $$
  select * from public.profiles where id = p_id and (id = (select auth.uid()) or private.es_staff())
$$;

create function private.hacer_check_in(p_pitch uuid, p_codigo text) returns public.reservations
language plpgsql security definer set search_path = '' as $$
declare v public.reservations;
begin
  if not private.gestiona_cancha(p_pitch) then
    raise exception 'No administras esta cancha' using errcode = '42501';
  end if;
  update public.reservations set check_in_en = now()
  where id = (
    select id from public.reservations
    where pitch_id = p_pitch and codigo_checkin = p_codigo and estado = 'confirmada' and check_in_en is null
      and now() between start_time - interval '1 hour' and end_time
    order by start_time limit 1 for update
  ) returning * into v;
  if v.id is null then
    raise exception 'Código no válido para este momento' using errcode = 'P0001';
  end if;
  return v;
end $$;

create function private.reprogramar_por_lluvia(p_reserva uuid, p_nuevo_inicio timestamptz) returns public.reservations
language plpgsql security definer set search_path = '' as $$
declare v public.reservations; v_nueva public.reservations;
begin
  select * into v from public.reservations where id = p_reserva for update;
  if not found or not private.gestiona_cancha(v.pitch_id) then
    raise exception 'No administras esta reserva' using errcode = '42501';
  end if;
  -- También sirve para dar fecha a una que ya se había marcado por lluvia.
  if v.estado not in ('confirmada', 'reprogramada_lluvia') or v.check_in_en is not null then
    raise exception 'Solo se reprograman reservas confirmadas' using errcode = 'P0001';
  end if;
  update public.reservations set estado = 'reprogramada_lluvia' where id = v.id;
  insert into public.reservations (pitch_id, start_time, end_time, reprogramada_de)
  values (v.pitch_id, p_nuevo_inicio, p_nuevo_inicio + (v.end_time - v.start_time), v.id)
  returning * into v_nueva;
  return v_nueva;
end $$;

create function private.aceptar_reta(p_reta uuid, p_equipo uuid) returns public.match_challenges
language plpgsql security definer set search_path = '' as $$
declare v public.match_challenges;
begin
  if p_equipo not in (select private.mis_equipos()) then
    raise exception 'Solo el capitán puede aceptar retas' using errcode = '42501';
  end if;
  update public.match_challenges set equipo_rival_id = p_equipo, estado = 'aceptada'
  where id = p_reta and estado = 'abierta' and start_time > now() and equipo_local_id not in (select private.mis_equipos())
  returning * into v;
  if v.id is null then
    raise exception 'Esta reta ya no está disponible' using errcode = 'P0001';
  end if;
  return v;
end $$;

create function private.retirarse_de_reta(p_reta uuid) returns public.match_challenges
language plpgsql security definer set search_path = '' as $$
declare v public.match_challenges;
begin
  update public.match_challenges set equipo_rival_id = null, estado = 'abierta'
  where id = p_reta and estado = 'aceptada' and equipo_rival_id in (select private.mis_equipos())
  returning * into v;
  if v.id is null then
    raise exception 'Tu equipo no juega esta reta' using errcode = 'P0001';
  end if;
  return v;
end $$;

-- El creador asigna cualquier rol. El admin solo mueve entre jugador y canchero.
create function private.cambiar_rol(p_usuario uuid, p_rol public.user_role) returns void
language plpgsql security definer set search_path = '' as $$
declare v_mio public.user_role := private.mi_rol();
begin
  if v_mio is null or v_mio not in ('admin', 'creador') or p_usuario = auth.uid() then
    raise exception 'No puedes cambiar este rol' using errcode = '42501';
  end if;
  update public.profiles set rol = p_rol
  where id = p_usuario
    and (v_mio = 'creador' or (rol in ('jugador', 'canchero') and p_rol in ('jugador', 'canchero')));
  if not found then
    raise exception 'No puedes cambiar este rol' using errcode = '42501';
  end if;
end $$;

create function public.horarios_ocupados(p_pitch uuid, p_desde timestamptz, p_hasta timestamptz)
returns table (start_time timestamptz, end_time timestamptz)
language sql stable set search_path = '' as $$ select * from private.horarios_ocupados(p_pitch, p_desde, p_hasta) $$;

create function public.perfil_completo(p_id uuid default auth.uid()) returns setof public.profiles
language sql stable set search_path = '' as $$ select * from private.perfil_completo(p_id) $$;

create function public.hacer_check_in(p_pitch uuid, p_codigo text) returns public.reservations
language sql set search_path = '' as $$ select private.hacer_check_in(p_pitch, p_codigo) $$;

create function public.reprogramar_por_lluvia(p_reserva uuid, p_nuevo_inicio timestamptz) returns public.reservations
language sql set search_path = '' as $$ select private.reprogramar_por_lluvia(p_reserva, p_nuevo_inicio) $$;

create function public.aceptar_reta(p_reta uuid, p_equipo uuid) returns public.match_challenges
language sql set search_path = '' as $$ select private.aceptar_reta(p_reta, p_equipo) $$;

create function public.retirarse_de_reta(p_reta uuid) returns public.match_challenges
language sql set search_path = '' as $$ select private.retirarse_de_reta(p_reta) $$;

create function public.cambiar_rol(p_usuario uuid, p_rol public.user_role) returns void
language sql set search_path = '' as $$ select private.cambiar_rol(p_usuario, p_rol) $$;

commit;
