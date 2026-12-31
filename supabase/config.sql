-- ============================================================================
-- Cancha PWA · Configuración de la app
-- Ejecutar después de schema.sql y rls.sql. Se puede volver a ejecutar completo.
-- Si vuelves a ejecutar rls.sql, ejecuta otra vez este archivo: aquel retira
-- los permisos de las funciones internas. Después de este va membresias.sql.
--
-- La app cambia valores con cambiar_config():
--   · Valor normal: se aplica al momento y queda en audit_logs y en el historial.
--   · Valor crítico (is_critical): abre una solicitud en admin_change_requests y
--     se aplica sola, con su historial, al aprobarse por votación.
-- Los cargos y las membresías siguen el mismo camino con proponer_rol() y
-- proponer_membresia(). Proponer cuenta como voto a favor.
--
-- Las claves, sus límites y la marca is_critical solo cambian desde el editor SQL.
-- No guardes aquí contraseñas, PIN ni llaves de otros servicios.
-- ============================================================================
begin;

-- ── Tablas ──────────────────────────────────────────────────────────────────

create table if not exists public.app_config (
  key text primary key check (key ~ '^[a-z0-9_.]{2,60}$'),
  category text not null check (category in ('marca', 'precios', 'reglas', 'flash', 'roles', 'acceso', 'seguridad')),
  value jsonb not null,
  -- Exige consenso de varios admins.
  is_critical boolean not null default false,
  updated_by uuid references public.profiles (id),
  updated_at timestamptz not null default now()
);
-- Límites que también revisa la base: valor de un número o largo de un texto.
alter table public.app_config add column if not exists minimo integer;
alter table public.app_config add column if not exists maximo integer;
-- Las versiones anteriores no tenían la categoría de formas de entrar.
alter table public.app_config drop constraint if exists app_config_category_check;
alter table public.app_config add constraint app_config_category_check
  check (category in ('marca', 'precios', 'reglas', 'flash', 'roles', 'acceso', 'seguridad'));

-- La primera versión de este archivo la llamaba app_config_requests.
do $$ begin
  if to_regclass('public.app_config_requests') is not null and to_regclass('public.admin_change_requests') is null then
    alter table public.app_config_requests rename to admin_change_requests;
    drop index if exists public.app_config_requests_una_abierta;
  end if;
end $$;

create table if not exists public.admin_change_requests (
  id uuid primary key default gen_random_uuid(),
  -- Solo en las solicitudes de tipo config.
  config_key text references public.app_config (key),
  -- Valor nuevo, rol nuevo o estado nuevo de la membresía, según el tipo.
  new_value jsonb not null,
  motivo text check (char_length(motivo) <= 300),
  estado text not null default 'abierta' check (estado in ('abierta', 'aprobada', 'rechazada', 'cancelada')),
  requested_by uuid not null references public.profiles (id),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  check ((estado = 'abierta') = (resolved_at is null))
);
alter table public.admin_change_requests alter column config_key drop not null;
alter table public.admin_change_requests add column if not exists tipo text not null default 'config';
-- La persona afectada, cuando es un cargo o una membresía.
alter table public.admin_change_requests add column if not exists objetivo_id uuid references public.profiles (id);
alter table public.admin_change_requests add column if not exists pitch_id uuid references public.pitches (id);
alter table public.admin_change_requests drop constraint if exists admin_change_requests_tipo;
alter table public.admin_change_requests add constraint admin_change_requests_tipo check (
  (tipo = 'config' and config_key is not null and objetivo_id is null)
  or (tipo in ('rol', 'membresia') and config_key is null and objetivo_id is not null)
  -- Condiciones de la membresía de una cancha; las aplica membresias.sql.
  or (tipo = 'cancha' and config_key is null and objetivo_id is null and pitch_id is not null));
-- Una sola votación abierta por valor y por persona.
create unique index if not exists admin_change_requests_una_por_valor on public.admin_change_requests (config_key) where estado = 'abierta';
create unique index if not exists admin_change_requests_una_por_persona on public.admin_change_requests (objetivo_id) where estado = 'abierta';

create unique index if not exists admin_change_requests_una_por_cancha on public.admin_change_requests (pitch_id) where estado = 'abierta';

-- La llave primaria impide votar dos veces.
create table if not exists public.app_config_votes (
  request_id uuid not null references public.admin_change_requests (id),
  admin_id uuid not null references public.profiles (id),
  a_favor boolean not null,
  voted_at timestamptz not null default now(),
  primary key (request_id, admin_id)
);

create table if not exists public.app_config_history (
  id uuid primary key default gen_random_uuid(),
  config_key text not null references public.app_config (key),
  old_value jsonb,
  new_value jsonb not null,
  -- Vacío si el cambio no pasó por votación.
  change_request_id uuid references public.admin_change_requests (id),
  -- Vacío si se hizo desde el servidor o el editor SQL.
  changed_by uuid references public.profiles (id),
  changed_at timestamptz not null default now()
);
-- La hora real, para ordenar bien varios cambios de una misma transacción.
alter table public.app_config_history alter column changed_at set default clock_timestamp();
create index if not exists app_config_history_key_idx on public.app_config_history (config_key, changed_at desc);

alter table public.app_config enable row level security;
alter table public.admin_change_requests enable row level security;
alter table public.app_config_votes enable row level security;
alter table public.app_config_history enable row level security;

-- ── Historial automático e inmutable ────────────────────────────────────────

create or replace function private.problema_config(v public.app_config, p jsonb) returns text
language plpgsql immutable set search_path = '' as $$
declare e jsonb;
begin
  if jsonb_typeof(p) <> jsonb_typeof(v.value) then
    return 'El valor no es del tipo correcto';
  end if;
  if v.key like 'marca.color%' and (p #>> '{}') !~ '^#[0-9a-f]{6}$' then
    return 'El color no es válido';
  end if;
  if v.maximo is null then
    return null;
  end if;
  case jsonb_typeof(p)
    when 'string' then
      if char_length(p #>> '{}') > v.maximo or (v.minimo > 0 and btrim(p #>> '{}') = '') then
        return 'El texto está vacío o es muy largo';
      end if;
    when 'number' then
      if p::numeric not between v.minimo and v.maximo or p::numeric <> trunc(p::numeric) then
        return format('Usa un número entero de %s a %s', v.minimo, v.maximo);
      end if;
    when 'array' then
      if jsonb_array_length(p) not between 1 and 6 then
        return 'Deja entre 1 y 6 opciones';
      end if;
      for e in select value from jsonb_array_elements(p) loop
        if jsonb_typeof(e) <> jsonb_typeof(v.value -> 0) then
          return 'Una opción no es válida';
        elsif jsonb_typeof(e) = 'number' and (e::numeric not between v.minimo and v.maximo or e::numeric <> trunc(e::numeric)) then
          return format('Usa números enteros de %s a %s', v.minimo, v.maximo);
        elsif jsonb_typeof(e) = 'object' and (coalesce(btrim(e ->> 'titulo'), '') = '' or coalesce(btrim(e ->> 'texto'), '') = ''
              or char_length(e ->> 'titulo') > 24 or char_length(e ->> 'texto') > v.maximo) then
          return 'Cada mensaje lleva título y texto';
        end if;
      end loop;
    else null;
  end case;
  return null;
end $$;

create or replace function private.firmar_config() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_problema text;
begin
  if tg_op = 'UPDATE' and new.value is distinct from old.value then
    v_problema := private.problema_config(old, new.value);
    if v_problema is not null then
      raise exception '%', v_problema using errcode = '22023';
    end if;
  end if;
  new.updated_by := auth.uid();
  new.updated_at := now();
  return new;
end $$;

create or replace function private.guardar_historial_config() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  insert into public.app_config_history (config_key, old_value, new_value, change_request_id, changed_by)
  values (
    new.key, case when tg_op = 'UPDATE' then old.value end, new.value,
    nullif(current_setting('cancha.solicitud_config', true), '')::uuid, auth.uid()
  ) returning id into v_id;
  if tg_op = 'UPDATE' then
    insert into public.audit_logs (actor_id, actor_rol, accion, tabla, registro_id, antes, despues)
    values (auth.uid(), private.mi_rol(), 'UPDATE', 'app_config', v_id, jsonb_build_object(new.key, old.value), jsonb_build_object(new.key, new.value));
  end if;
  return null;
end $$;

create or replace function private.impedir_cambios_config() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception '% es inmutable', tg_table_name using errcode = '42501';
end $$;

create or replace trigger firmar_config before insert or update on public.app_config
  for each row execute function private.firmar_config();
create or replace trigger historial_config_alta after insert on public.app_config
  for each row execute function private.guardar_historial_config();
create or replace trigger historial_config_cambio after update on public.app_config
  for each row when (old.value is distinct from new.value) execute function private.guardar_historial_config();

create or replace trigger historial_inmutable before update or delete on public.app_config_history
  for each row execute function private.impedir_cambios_config();
create or replace trigger historial_sin_truncate before truncate on public.app_config_history
  for each statement execute function private.impedir_cambios_config();
create or replace trigger votos_inmutables before update or delete on public.app_config_votes
  for each row execute function private.impedir_cambios_config();
create or replace trigger votos_sin_truncate before truncate on public.app_config_votes
  for each statement execute function private.impedir_cambios_config();

-- Las solicitudes también quedan en audit_logs.
create or replace trigger auditar after insert or update or delete on public.admin_change_requests
  for each row execute function private.auditar();

-- ── Cambiar, votar y cancelar ───────────────────────────────────────────────

create or replace function private.config_num(p_key text, p_defecto int) returns int
language sql stable security definer set search_path = '' as $$
  select coalesce((select (value #>> '{}')::int from public.app_config where key = p_key and jsonb_typeof(value) = 'number'), p_defecto)
$$;

-- Nombres de la primera versión.
drop function if exists public.votar_config(uuid, boolean);
drop function if exists private.votar_config(uuid, boolean);
drop function if exists public.cancelar_config(uuid);
drop function if exists private.cancelar_config(uuid);

create or replace function private.aplicar_solicitud(v public.admin_change_requests) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_valor text := v.new_value #>> '{}';
  v_vence timestamptz := now() + make_interval(days => private.config_num('reglas.membresia_dias', 30));
begin
  if v.tipo = 'config' then
    perform set_config('cancha.solicitud_config', v.id::text, true);
    update public.app_config set value = v.new_value where key = v.config_key;
    perform set_config('cancha.solicitud_config', '', true);
    return;
  end if;
  if v.tipo = 'cancha' then
    perform private.aplicar_reglas_cancha(v.pitch_id, v.new_value);
    return;
  end if;
  if v.tipo = 'rol' then
    update public.profiles set rol = v_valor::public.user_role where id = v.objetivo_id;
    if v_valor = 'canchero' then
      update public.memberships set estado = 'activa', vence_en = v_vence where canchero_id = v.objetivo_id;
      if not found then
        insert into public.memberships (canchero_id, vence_en) values (v.objetivo_id, v_vence);
      end if;
      return;
    end if;
  end if;
  -- Dejar de ser canchero también suspende su membresía.
  update public.memberships set estado = (case when v.tipo = 'membresia' then v_valor else 'suspendida' end)::public.membership_status
  where canchero_id = v.objetivo_id;
  if v.tipo = 'rol' or v_valor = 'suspendida' then
    update public.pitches set activa = false where canchero_id = v.objetivo_id and activa;
  end if;
end $$;

create or replace function private.votar_solicitud(p_solicitud uuid, p_a_favor boolean) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v public.admin_change_requests;
  v_total int;
  v_si int;
  v_no int;
  v_faltan int;
begin
  if not private.es_staff() then
    raise exception 'Solo votan los admins y el creador' using errcode = '42501';
  end if;
  -- El candado pone en fila los votos simultáneos.
  select * into v from public.admin_change_requests where id = p_solicitud for update;
  if v.id is null or v.estado <> 'abierta' then
    raise exception 'Esta solicitud ya no está abierta' using errcode = 'P0001';
  end if;
  if v.objetivo_id = auth.uid() then
    raise exception 'No puedes votar sobre ti' using errcode = '42501';
  end if;
  insert into public.app_config_votes (request_id, admin_id, a_favor) values (v.id, auth.uid(), p_a_favor)
  on conflict do nothing;
  if not found then
    raise exception 'Ya votaste esta solicitud' using errcode = 'P0001';
  end if;

  -- Cuentan los votos de quienes siguen siendo admin o creador, menos la persona afectada.
  select count(*), count(*) filter (where x.a_favor), count(*) filter (where not x.a_favor)
  into v_total, v_si, v_no
  from public.profiles p left join public.app_config_votes x on x.admin_id = p.id and x.request_id = v.id
  where p.rol in ('admin', 'creador') and p.id is distinct from v.objetivo_id;
  -- Mayoría y al menos el quórum; si hay menos gente, todos. Un ajuste nunca pasa con una sola persona.
  -- Un cargo sí: el creador tiene que poder nombrar al primer admin.
  v_faltan := greatest(
    case when v.tipo in ('config', 'cancha') then 2 else 1 end,
    least(v_total, greatest(private.config_num('seguridad.quorum', 2), v_total / 2 + 1)));

  if v_si >= v_faltan then
    v.estado := 'aprobada';
    perform private.aplicar_solicitud(v);
  elsif v_no > 0 and v_no > v_total - v_faltan then
    v.estado := 'rechazada';
  end if;
  if v.estado <> 'abierta' then
    update public.admin_change_requests set estado = v.estado, resolved_at = now() where id = v.id;
  end if;
  return v.estado;
end $$;

-- Devuelve vacío si el cambio ya se aplicó, o el id de la solicitud si hay que votarlo.
create or replace function private.cambiar_config(p_key text, p_value jsonb, p_motivo text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v public.app_config;
  v_id uuid;
  v_problema text;
begin
  if not private.es_staff() then
    raise exception 'Solo los admins y el creador cambian la configuración' using errcode = '42501';
  end if;
  select * into v from public.app_config where key = p_key for update;
  if v.key is null then
    raise exception 'Esa configuración no existe' using errcode = 'P0001';
  end if;
  if p_value is null or p_value = v.value then
    raise exception 'No hay ningún cambio que guardar' using errcode = 'P0001';
  end if;
  v_problema := private.problema_config(v, p_value);
  if v_problema is not null then
    raise exception '%', v_problema using errcode = '22023';
  end if;
  if not v.is_critical then
    update public.app_config set value = p_value where key = p_key;
    return null;
  end if;

  if exists (select 1 from public.admin_change_requests where config_key = p_key and estado = 'abierta') then
    raise exception 'Ya hay una votación abierta para esta configuración' using errcode = 'P0001';
  end if;
  insert into public.admin_change_requests (config_key, new_value, motivo, requested_by)
  values (p_key, p_value, nullif(btrim(p_motivo), ''), auth.uid()) returning id into v_id;
  perform private.votar_solicitud(v_id, true);
  return v_id;
end $$;

-- Vuelve al valor anterior. Si es crítico, también pasa por votación.
create or replace function private.restaurar_config(p_key text, p_motivo text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_previo jsonb;
begin
  if not private.es_staff() then
    raise exception 'Solo los admins y el creador cambian la configuración' using errcode = '42501';
  end if;
  select old_value into v_previo from public.app_config_history
  where config_key = p_key and old_value is not null order by changed_at desc limit 1;
  if v_previo is null then
    raise exception 'No hay un valor anterior' using errcode = 'P0001';
  end if;
  return private.cambiar_config(p_key, v_previo, coalesce(p_motivo, 'Restaurar el valor anterior'));
end $$;

create or replace function private.proponer_persona(p_tipo text, p_usuario uuid, p_valor text, p_motivo text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_rol public.user_role;
  v_id uuid;
begin
  if not private.es_staff() or p_usuario = auth.uid() then
    raise exception 'No puedes proponer este cambio' using errcode = '42501';
  end if;
  select rol into v_rol from public.profiles where id = p_usuario for update;
  if v_rol is null or v_rol = 'creador' or p_valor = 'creador' then
    raise exception 'No puedes proponer este cambio' using errcode = '42501';
  end if;
  if (p_tipo = 'rol' and v_rol::text = p_valor)
     or (p_tipo = 'membresia' and not exists (select 1 from public.memberships where canchero_id = p_usuario and estado::text <> p_valor)) then
    raise exception 'No hay ningún cambio que proponer' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.admin_change_requests where objetivo_id = p_usuario and estado = 'abierta') then
    raise exception 'Ya hay una votación abierta sobre esta persona' using errcode = 'P0001';
  end if;
  insert into public.admin_change_requests (tipo, objetivo_id, new_value, motivo, requested_by)
  values (p_tipo, p_usuario, to_jsonb(p_valor), nullif(btrim(p_motivo), ''), auth.uid()) returning id into v_id;
  perform private.votar_solicitud(v_id, true);
  return v_id;
end $$;

-- schema.sql dejaba cambiar cargos sin votar. Desde aquí, la misma función abre una solicitud.
create or replace function private.cambiar_rol(p_usuario uuid, p_rol public.user_role) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.proponer_persona('rol', p_usuario, p_rol::text, null);
end $$;

-- Evita que una votación sin salida bloquee el valor (por ejemplo, si un admin deja el cargo).
create or replace function private.cancelar_solicitud(p_solicitud uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.admin_change_requests set estado = 'cancelada', resolved_at = now()
  where id = p_solicitud and estado = 'abierta' and private.es_staff()
    and (requested_by = auth.uid() or private.mi_rol() = 'creador');
  if not found then
    raise exception 'No puedes cancelar esta solicitud' using errcode = '42501';
  end if;
end $$;

create or replace function public.cambiar_config(p_key text, p_value jsonb, p_motivo text default null) returns uuid
language sql set search_path = '' as $$ select private.cambiar_config(p_key, p_value, p_motivo) $$;
create or replace function public.restaurar_config(p_key text, p_motivo text default null) returns uuid
language sql set search_path = '' as $$ select private.restaurar_config(p_key, p_motivo) $$;
create or replace function public.proponer_rol(p_usuario uuid, p_rol public.user_role, p_motivo text default null) returns uuid
language sql set search_path = '' as $$ select private.proponer_persona('rol', p_usuario, p_rol::text, p_motivo) $$;
create or replace function public.proponer_membresia(p_canchero uuid, p_estado public.membership_status, p_motivo text default null) returns uuid
language sql set search_path = '' as $$ select private.proponer_persona('membresia', p_canchero, p_estado::text, p_motivo) $$;
create or replace function public.votar_solicitud(p_solicitud uuid, p_a_favor boolean) returns text
language sql set search_path = '' as $$ select private.votar_solicitud(p_solicitud, p_a_favor) $$;
create or replace function public.cancelar_solicitud(p_solicitud uuid) returns void
language sql set search_path = '' as $$ select private.cancelar_solicitud(p_solicitud) $$;

-- ── Valores iniciales ───────────────────────────────────────────────────────
-- Los mismos de src/lib/config.ts. Volver a ejecutar no pisa lo que ya cambiaste.

insert into public.app_config (key, category, is_critical, minimo, maximo, value) values
  ('marca.saludo_manana', 'marca', false, 1, 40, '"Buenos días"'),
  ('marca.saludo_tarde', 'marca', false, 1, 40, '"Buenas tardes"'),
  ('marca.saludo_noche', 'marca', false, 1, 40, '"Buenas noches"'),
  ('marca.saludo_emoji', 'marca', false, 0, 8, '"⚽"'),
  ('marca.banner_jugador', 'marca', false, 0, 140, '""'),
  ('marca.banner_canchero', 'marca', false, 0, 140, '""'),
  ('marca.boton_reservar', 'marca', false, 1, 40, '"⚡ RESERVAR CANCHA 🏟️"'),
  ('marca.boton_repetir', 'marca', false, 1, 40, '"🔄 REPETIR MI TURNO 📅"'),
  ('marca.boton_retas', 'marca', false, 1, 40, '"🔥 PUBLICAR RETA ⚔️"'),
  ('marca.boton_fichajes', 'marca', false, 1, 40, '"👥 FICHAR / BUSCAR EQUIPO 👟"'),
  ('marca.boton_promo', 'marca', false, 1, 40, '"⚡ TOMAR PROMO ⚽"'),
  ('marca.filtro_cerca', 'marca', false, 1, 40, '"📍 Cerca de mí"'),
  ('marca.filtro_dia', 'marca', false, 1, 40, '"🔥 Ofertas del día"'),
  ('marca.filtro_equipos', 'marca', false, 1, 40, '"🏆 Mis Equipos"'),
  ('marca.rapida_confirmo', 'marca', false, 1, 40, '"✅ Confirmo asistencia"'),
  ('marca.rapida_no_puedo', 'marca', false, 1, 40, '"❌ Ya no puedo"'),
  ('marca.rapida_manana', 'marca', false, 1, 40, '"⚽ Mañana a esta hora"'),
  ('marca.rapida_tarde', 'marca', false, 1, 40, '"⏰ Llego 10 min tarde"'),
  ('marca.rapida_falta', 'marca', false, 1, 40, '"🚨 Falta 1 jugador"'),
  ('marca.rapida_comprobante', 'marca', false, 1, 40, '"🧾 Subir comprobante 💸"'),
  ('marca.color_jugador', 'marca', false, null, null, '"#00ff66"'),
  ('marca.color_jugador_2', 'marca', false, null, null, '"#5ce0a0"'),
  ('marca.color_canchero', 'marca', false, null, null, '"#ffb224"'),
  ('marca.color_canchero_2', 'marca', false, null, null, '"#ffd976"'),
  ('marca.color_creador', 'marca', false, null, null, '"#b18cff"'),
  ('marca.color_creador_2', 'marca', false, null, null, '"#3fd8f0"'),
  ('precios.hora_minima', 'precios', true, 0, 500, '0'),
  ('reglas.tope_canchas', 'reglas', true, 1, 10, '1'),
  ('precios.anticipo_minimo', 'precios', true, 0, 100, '0'),
  ('precios.anticipos', 'precios', false, 0, 100, '[0,30,50,100]'),
  ('reglas.cerca_km', 'reglas', false, 1, 50, '2'),
  ('reglas.membresia_dias', 'reglas', false, 1, 366, '30'),
  ('reglas.lluvia_activa', 'reglas', false, null, null, 'true'),
  ('reglas.lluvia_dias', 'reglas', false, 1, 60, '14'),
  ('reglas.lluvia_mensaje', 'reglas', false, 1, 200, '"Por la lluvia movimos tu turno: {cuando}. Tu nuevo código es {codigo}."'),
  ('precios.descuentos', 'precios', true, 5, 90, '[25,50,75]'),
  ('reglas.apartado_min', 'reglas', false, 2, 30, '5'),
  ('reglas.cupon_meta', 'reglas', true, 2, 20, '10'),
  ('reglas.xp_partido', 'reglas', false, 0, 100, '10'),
  ('reglas.xp_nivel', 'reglas', false, 10, 1000, '100'),
  ('reglas.racha_meta', 'reglas', false, 2, 20, '3'),
  ('reglas.xp_racha', 'reglas', false, 0, 100, '0'),
  ('flash.activa', 'flash', false, null, null, 'true'),
  ('flash.titulo', 'flash', false, 1, 40, '"¿Qué armamos hoy? 👟"'),
  ('flash.boton_reservar', 'flash', false, 1, 40, '"🟢 Reservar ya"'),
  ('flash.boton_reta', 'flash', false, 1, 40, '"🔍 Buscar reta"'),
  ('flash.boton_ofertas', 'flash', false, 1, 40, '"🎟️ Ofertas hoy"'),
  ('flash.dias_inactividad', 'flash', false, 3, 90, '14'),
  ('flash.plantillas_falto', 'flash', false, 1, 300, '[{"titulo":"Te esperamos","texto":"Hola, {nombre}. Los esperamos en {cancha} y no llegaron. ¿Todo bien? Les aparto otro horario si quieren."},{"titulo":"Otra fecha","texto":"Hola, {nombre}. ¿Movemos el partido en {cancha} para esta semana?"}]'),
  ('flash.plantillas_inactivo', 'flash', false, 1, 300, '[{"titulo":"Se te extraña","texto":"Hola, {nombre}. Hace {dias} días que no juegan en {cancha}. ¿Armamos partido esta semana?"},{"titulo":"Horario libre","texto":"Hola, {nombre}. Hay horarios libres esta semana en {cancha}. ¿Les aparto uno?"}]'),
  ('flash.periodo_dias', 'flash', false, 7, 90, '30'),
  ('flash.alerta_ausencias', 'flash', false, 1, 100, '20'),
  ('flash.alerta_membresia', 'flash', false, 1, 30, '7'),
  ('acceso.google', 'acceso', false, null, null, 'true'),
  ('acceso.facebook', 'acceso', false, null, null, 'true'),
  ('acceso.correo', 'acceso', false, null, null, 'true'),
  ('acceso.telefono', 'acceso', false, null, null, 'true'),
  ('seguridad.quorum', 'seguridad', true, 2, 10, '2'),
  ('seguridad.sesion_min', 'seguridad', true, 1, 30, '5'),
  ('seguridad.intentos_pin', 'seguridad', true, 3, 10, '5'),
  ('seguridad.espera_pin', 'seguridad', true, 1, 30, '1')
on conflict (key) do update
set category = excluded.category, is_critical = excluded.is_critical, minimo = excluded.minimo, maximo = excluded.maximo
where (app_config.category, app_config.is_critical, app_config.minimo, app_config.maximo)
  is distinct from (excluded.category, excluded.is_critical, excluded.minimo, excluded.maximo);

-- ── Formas de entrar ────────────────────────────────────────────────────────
-- Apagarlas todas dejaría fuera a todo el mundo, también a los admins.

create or replace function private.acceso_segun_config() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if jsonb_typeof(new.value) <> 'boolean' then
    raise exception 'Una forma de entrar solo se enciende o se apaga' using errcode = '22023';
  end if;
  -- El candado evita que dos admins apaguen a la vez las dos últimas.
  perform pg_advisory_xact_lock(hashtext('app_config.acceso'));
  if new.value = 'false' and not exists (select 1 from public.app_config where key like 'acceso.%' and key <> new.key and value = 'true') then
    raise exception 'Deja al menos una forma de entrar' using errcode = '22023';
  end if;
  return new;
end $$;
create or replace trigger acceso_segun_config before update of value on public.app_config
  for each row when (new.category = 'acceso') execute function private.acceso_segun_config();

-- ── Las reglas del servidor leen la configuración ───────────────────────────

-- Cuántas canchas abiertas permite una membresía. Reemplaza el índice de una sola.
drop index if exists public.pitches_una_activa_por_membresia;
create or replace function private.cancha_segun_config() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_minimo int := private.config_num('precios.hora_minima', 0);
begin
  if new.activa and (tg_op = 'INSERT' or not old.activa or new.membresia_id <> old.membresia_id) then
    -- El candado evita que dos altas simultáneas pasen el tope.
    perform 1 from public.memberships where id = new.membresia_id for update;
    if (select count(*) from public.pitches where membresia_id = new.membresia_id and activa and id <> new.id)
       >= private.config_num('reglas.tope_canchas', 1) then
      raise exception 'Tu membresía no permite más canchas abiertas' using errcode = '23505';
    end if;
  end if;
  if (tg_op = 'INSERT' or (new.tarifa_hora, new.tarifa_noche_hora) is distinct from (old.tarifa_hora, old.tarifa_noche_hora))
     and least(new.tarifa_hora, new.tarifa_noche_hora) < v_minimo then
    raise exception 'El precio mínimo por hora es %', v_minimo using errcode = '23514';
  end if;
  return new;
end $$;
create or replace trigger cancha_segun_config before insert or update of activa, membresia_id, tarifa_hora, tarifa_noche_hora on public.pitches
  for each row execute function private.cancha_segun_config();

-- Descuentos permitidos.
alter table public.promotions drop constraint if exists promotions_descuento_pct_check;
alter table public.promotions add constraint promotions_descuento_pct_check check (descuento_pct between 5 and 90);
create or replace function private.promo_segun_config() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.app_config where key = 'precios.descuentos' and value @> to_jsonb(new.descuento_pct)) then
    raise exception 'Ese descuento no está permitido' using errcode = '23514';
  end if;
  return new;
end $$;
create or replace trigger promo_segun_config before insert or update of descuento_pct on public.promotions
  for each row execute function private.promo_segun_config();

-- Tiempo apartado, anticipo mínimo y lluvia. Corre después de preparar_reserva (orden alfabético).
create or replace function private.reserva_segun_config() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_pct int;
  v_zona text;
begin
  select greatest(anticipo_pct, private.config_num('precios.anticipo_minimo', 0)), zona_horaria into v_pct, v_zona
  from public.pitches where id = new.pitch_id;
  if new.reprogramada_de is not null then
    if (select value = 'false' from public.app_config where key = 'reglas.lluvia_activa') then
      raise exception 'Los cambios por lluvia están pausados' using errcode = 'P0001';
    end if;
    if new.fecha_local > (now() at time zone v_zona)::date + private.config_num('reglas.lluvia_dias', 14) then
      raise exception 'Esa fecha está fuera del plazo por lluvia' using errcode = 'P0001';
    end if;
  elsif new.origen = 'app' then
    new.hold_expira_en := now() + make_interval(mins => private.config_num('reglas.apartado_min', 5));
    new.anticipo_monto := round(new.precio_total * v_pct / 100, 2);
  end if;
  return new;
end $$;
create or replace trigger reserva_segun_config before insert on public.reservations
  for each row execute function private.reserva_segun_config();

-- XP y racha.
comment on column public.profiles.contador_10_1 is 'Sin uso: el 10+1 se lleva en tokens por cancha, en pitch_memberships.';
create or replace function private.sumar_partido() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles
  set partidos_jugados = partidos_jugados + 1,
      xp = xp + private.config_num('reglas.xp_partido', 10)
           + case when racha >= private.config_num('reglas.racha_meta', 3) then private.config_num('reglas.xp_racha', 0) else 0 end
  where id = new.jugador_id;
  return null;
end $$;

-- El nivel deja de ser una fórmula fija.
alter table public.profiles alter column nivel drop expression if exists;
alter table public.profiles alter column nivel set default 1;
create or replace function private.nivel_segun_config() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.nivel := 1 + new.xp / private.config_num('reglas.xp_nivel', 100);
  return new;
end $$;
create or replace trigger nivel_segun_config before insert or update of xp on public.profiles
  for each row execute function private.nivel_segun_config();
create or replace function private.recalcular_niveles() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles set nivel = 1 + xp / (new.value #>> '{}')::int where nivel <> 1 + xp / (new.value #>> '{}')::int;
  return null;
end $$;
create or replace trigger recalcular_niveles after update of value on public.app_config
  for each row when (new.key = 'reglas.xp_nivel' and new.value is distinct from old.value) execute function private.recalcular_niveles();

-- ── Permisos ────────────────────────────────────────────────────────────────
-- La app solo lee las tablas. Escribe únicamente con las funciones de arriba, así
-- nadie se salta la votación ni toca el historial.

revoke all on public.app_config, public.admin_change_requests, public.app_config_votes, public.app_config_history
from public, anon, authenticated, service_role;
grant select on public.app_config, public.admin_change_requests, public.app_config_votes, public.app_config_history
to authenticated, service_role;
grant insert, update on public.app_config to service_role;
-- La pantalla de acceso se ve sin sesión: solo puede leer qué formas de entrar hay.
grant select (key, value) on public.app_config to anon;

-- Suspender o reactivar se vota. La fecha de vencimiento la sigue poniendo un admin.
revoke update (estado) on public.memberships from authenticated;

revoke execute on function
  private.problema_config(public.app_config, jsonb), private.config_num(text, int), private.aplicar_solicitud(public.admin_change_requests),
  private.firmar_config(), private.guardar_historial_config(), private.impedir_cambios_config(),
  private.acceso_segun_config(), private.cancha_segun_config(), private.promo_segun_config(), private.reserva_segun_config(), private.nivel_segun_config(), private.recalcular_niveles(),
  private.cambiar_config(text, jsonb, text), private.restaurar_config(text, text), private.proponer_persona(text, uuid, text, text),
  private.votar_solicitud(uuid, boolean), private.cancelar_solicitud(uuid),
  public.cambiar_config(text, jsonb, text), public.restaurar_config(text, text), public.proponer_rol(uuid, public.user_role, text),
  public.proponer_membresia(uuid, public.membership_status, text), public.votar_solicitud(uuid, boolean), public.cancelar_solicitud(uuid)
from public, anon;
grant execute on function
  private.cambiar_config(text, jsonb, text), private.restaurar_config(text, text), private.proponer_persona(text, uuid, text, text),
  private.votar_solicitud(uuid, boolean), private.cancelar_solicitud(uuid),
  public.cambiar_config(text, jsonb, text), public.restaurar_config(text, text), public.proponer_rol(uuid, public.user_role, text),
  public.proponer_membresia(uuid, public.membership_status, text), public.votar_solicitud(uuid, boolean), public.cancelar_solicitud(uuid)
to authenticated;

-- ── Políticas ───────────────────────────────────────────────────────────────

drop policy if exists "config: ver" on public.app_config;
create policy "config: ver" on public.app_config for select to authenticated
  using (category in ('marca', 'precios', 'reglas', 'flash', 'acceso') or (select private.es_staff()));
drop policy if exists "solicitudes de config: ver" on public.admin_change_requests;
create policy "solicitudes de config: ver" on public.admin_change_requests for select to authenticated
  using ((select private.es_staff()));
drop policy if exists "config: formas de entrar" on public.app_config;
create policy "config: formas de entrar" on public.app_config for select to anon
  using (category = 'acceso');
drop policy if exists "votos de config: ver" on public.app_config_votes;
create policy "votos de config: ver" on public.app_config_votes for select to authenticated
  using ((select private.es_staff()));
drop policy if exists "historial de config: ver" on public.app_config_history;
create policy "historial de config: ver" on public.app_config_history for select to authenticated
  using ((select private.es_staff()));

commit;
