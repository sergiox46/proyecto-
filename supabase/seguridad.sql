-- ============================================================================
-- Cancha PWA · Seguridad
-- Ejecutar al final, después de schema.sql, rls.sql, config.sql y membresias.sql.
-- Se puede volver a ejecutar completo. Si repites alguno de los otros, repite también este.
-- Al terminar, ejecuta verificar.sql: tiene que salir vacío.
--
--   1. RLS en todas las tablas y nada abierto por defecto.
--   2. Límite de intentos: contraseña, códigos, envíos por WhatsApp, PIN y canje de QR.
--   3. Panel de administración: PIN con bcrypt, WebAuthn y sesión corta en el servidor.
--   4. Reservas y planes: solo con funciones.
--   5. Textos limpios.
--   6. Comprobantes en un bucket privado.
-- ============================================================================
begin;

create extension if not exists pgcrypto with schema extensions;

-- ── 1. Cerrado por defecto ──────────────────────────────────────────────────

alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated;

-- ── 2. Límite de intentos ───────────────────────────────────────────────────
-- El intento se cuenta antes de comprobarlo y con la fila bloqueada: mandar cien a la vez no da cien oportunidades.

create table if not exists private.intentos (
  accion text not null,
  -- Huella del correo, teléfono, IP o usuario. El dato no se guarda.
  sujeto text not null,
  cuenta int not null default 0,
  desde timestamptz not null default now(),
  bloqueos int not null default 0,
  hasta timestamptz,
  primary key (accion, sujeto)
);
create index if not exists intentos_desde_idx on private.intentos (desde);

-- Permiso de un solo uso para que Auth entregue una sesión. Lo da la función "entrar".
create table if not exists private.pases_entrada (
  sujeto text primary key,
  vence timestamptz not null
);

-- Los teléfonos se comparan solo por sus números: Auth los guarda sin el "+".
create or replace function private.huella(p text) returns text
language sql immutable set search_path = '' as $$
  select encode(sha256(convert_to(
    case when p like '%@%' then lower(btrim(p)) when p ~ '^\+?[0-9 ()-]+$' then regexp_replace(p, '[^0-9]', '', 'g') else btrim(p) end, 'UTF8')), 'hex')
$$;

-- Devuelve {permitido, quedan, espera}. Al gastar el último intento empieza el bloqueo, y cada
-- bloqueo seguido dura el doble, hasta una hora.
create or replace function private.tomar_intento(p_accion text, p_sujeto text, p_max int, p_ventana interval, p_bloqueo interval) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v private.intentos;
  v_huella text := private.huella(p_sujeto);
begin
  delete from private.intentos where ctid = any (array(
    select ctid from private.intentos where desde < now() - interval '2 days' and coalesce(hasta, now()) <= now() limit 20 for update skip locked));
  insert into private.intentos (accion, sujeto) values (p_accion, v_huella) on conflict do nothing;
  select * into v from private.intentos where accion = p_accion and sujeto = v_huella for update;
  if v.hasta > now() then
    return jsonb_build_object('permitido', false, 'quedan', 0, 'espera', ceil(extract(epoch from v.hasta - now()))::int);
  end if;
  if v.desde < now() - interval '1 day' then
    v.bloqueos := 0;
  end if;
  if v.hasta is not null or v.desde <= now() - p_ventana then
    v.cuenta := 0;
    v.desde := now();
    v.hasta := null;
  end if;
  v.cuenta := v.cuenta + 1;
  if v.cuenta >= p_max then
    v.hasta := now() + least(p_bloqueo * power(2, least(v.bloqueos, 6)), interval '1 hour');
    v.bloqueos := v.bloqueos + 1;
  end if;
  update private.intentos set cuenta = v.cuenta, desde = v.desde, bloqueos = v.bloqueos, hasta = v.hasta
  where accion = p_accion and sujeto = v_huella;
  return jsonb_build_object('permitido', true, 'quedan', greatest(p_max - v.cuenta, 0),
                            'espera', coalesce(ceil(extract(epoch from v.hasta - now()))::int, 0));
end $$;

create or replace function private.soltar_intentos(p_accion text, p_sujeto text) returns void
language sql security definer set search_path = '' as $$
  delete from private.intentos where accion = p_accion and sujeto = private.huella(p_sujeto)
$$;

-- La usan las Edge Functions "entrar" y "enviar-whatsapp" antes de cada intento. La acción 'sms' cuenta los envíos a un teléfono.
create or replace function private.acceso_tomar(p_accion text, p_sujeto text, p_ip text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v jsonb;
begin
  if p_accion = 'sms' then
    return private.tomar_intento('sms', p_sujeto, 5, interval '1 hour', interval '1 hour');
  end if;
  if p_accion not in ('clave', 'codigo') then
    raise exception 'Acción desconocida' using errcode = '22023';
  end if;
  -- Un tope amplio por conexión: en una cancha muchos comparten la misma red.
  if p_ip is not null then
    v := private.tomar_intento('ip', p_ip, 60, interval '15 minutes', interval '15 minutes');
    if not (v ->> 'permitido')::boolean then
      return v;
    end if;
  end if;
  v := private.tomar_intento(p_accion, p_sujeto, 5, interval '15 minutes', interval '15 minutes');
  if (v ->> 'permitido')::boolean then
    delete from private.pases_entrada where vence < now() - interval '1 hour';
    insert into private.pases_entrada (sujeto, vence) values (private.huella(p_sujeto), now() + interval '30 seconds')
    on conflict (sujeto) do update set vence = excluded.vence;
  end if;
  return v;
end $$;

create or replace function private.acceso_cerrar(p_accion text, p_sujeto text, p_bien boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from private.pases_entrada where sujeto = private.huella(p_sujeto);
  if p_bien then
    perform private.soltar_intentos(p_accion, p_sujeto);
  end if;
end $$;

-- Auth la llama antes de entregar cada sesión (Authentication > Hooks > Customize Access Token).
-- Con contraseña o código, solo la entrega si el intento pasó por "entrar". Así nadie se salta
-- el límite hablándole directo a la API de Auth, ni siquiera con la contraseña correcta.
create or replace function private.revisar_entrada(event jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_metodo text := event ->> 'authentication_method';
begin
  if v_metodo in ('password', 'otp') then
    delete from private.pases_entrada
    where vence > now() and sujeto in (private.huella(nullif(event -> 'claims' ->> 'email', '')), private.huella(nullif(event -> 'claims' ->> 'phone', '')));
    if not found then
      -- Las mismas palabras de Auth, para no confirmar que la contraseña era buena.
      return jsonb_build_object('error', jsonb_build_object('http_code', case v_metodo when 'password' then 400 else 403 end,
        'message', case v_metodo when 'password' then 'Invalid login credentials' else 'Token has expired or is invalid' end));
    end if;
  end if;
  return jsonb_build_object('claims', event -> 'claims');
end $$;

-- Solo en planes Team y Enterprise (Hooks > Password Verification Attempt): cuenta además los
-- fallos que lleguen directo a Auth.
create or replace function private.revisar_clave(event jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v jsonb;
begin
  v := private.tomar_intento('clave_directa', event ->> 'user_id', 5, interval '15 minutes', interval '15 minutes');
  if not (v ->> 'permitido')::boolean then
    return jsonb_build_object('error', jsonb_build_object('http_code', 429, 'message', 'Too many attempts'));
  end if;
  if (event ->> 'valid')::boolean then
    perform private.soltar_intentos('clave_directa', event ->> 'user_id');
  end if;
  return jsonb_build_object('decision', 'continue');
end $$;

-- ── 3. Panel de administración ──────────────────────────────────────────────

create table if not exists private.panel_pin (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  hash text not null,
  updated_at timestamptz not null default now()
);
create table if not exists private.panel_llaves (
  id text primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  clave_publica text not null,
  contador bigint not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists panel_llaves_user_idx on private.panel_llaves (user_id);
-- PIN correcto, a la espera de la huella. El reto sirve una vez.
create table if not exists private.panel_pasos (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  auth_session text not null,
  reto text not null,
  registro boolean not null,
  vence timestamptz not null
);
create table if not exists private.panel_sesiones (
  -- Solo la huella del token: leer esta tabla no sirve para entrar.
  token_hash text primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  auth_session text not null,
  vence timestamptz not null,
  tope timestamptz not null
);
create index if not exists panel_sesiones_user_idx on private.panel_sesiones (user_id);

create or replace function private.anotar_panel(p_usuario uuid, p_accion text, p_detalle jsonb default null) returns void
language sql security definer set search_path = '' as $$
  insert into public.audit_logs (actor_id, actor_rol, accion, tabla, registro_id, despues)
  select id, rol, p_accion, 'panel', id, p_detalle from public.profiles where id = p_usuario
$$;

-- Se ejecuta a mano en el editor SQL:  select private.fijar_pin('tu_usuario', '······');
-- Cambiar el PIN también borra las huellas registradas y cierra el panel.
create or replace function private.fijar_pin(p_usuario text, p_pin text) returns text
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if p_pin !~ '^[0-9]{6}$' then
    raise exception 'El PIN lleva 6 números' using errcode = '22023';
  end if;
  if p_pin ~ '^(.)\1+$' or p_pin ~ '^(..)\1+$' or '01234567890' like '%' || p_pin || '%' or '09876543210' like '%' || p_pin || '%' then
    raise exception 'Ese PIN es muy fácil de adivinar' using errcode = '22023';
  end if;
  select id into v_id from public.profiles where usuario = p_usuario and rol in ('admin', 'creador');
  if v_id is null then
    raise exception 'No hay un admin o creador con ese usuario' using errcode = 'P0001';
  end if;
  insert into private.panel_pin (user_id, hash) values (v_id, extensions.crypt(p_pin, extensions.gen_salt('bf', 12)))
  on conflict (user_id) do update set hash = excluded.hash, updated_at = now();
  delete from private.panel_llaves where user_id = v_id;
  delete from private.panel_pasos where user_id = v_id;
  delete from private.panel_sesiones where user_id = v_id;
  perform private.soltar_intentos('pin', v_id::text);
  return 'PIN guardado para ' || p_usuario;
end $$;

-- Primera barrera. La llama la Edge Function "panel" después de comprobar la sesión con Auth.
create or replace function private.panel_pin(p_usuario uuid, p_sesion text, p_pin text, p_reto text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_hash text;
  v jsonb;
  v_llaves jsonb;
begin
  if not exists (select 1 from public.profiles where id = p_usuario and rol in ('admin', 'creador')) then
    return jsonb_build_object('estado', 'sin_permiso');
  end if;
  select hash into v_hash from private.panel_pin where user_id = p_usuario;
  if v_hash is null then
    return jsonb_build_object('estado', 'sin_pin');
  end if;
  v := private.tomar_intento('pin', p_usuario::text, private.config_num('seguridad.intentos_pin', 5), interval '15 minutes',
                             make_interval(mins => private.config_num('seguridad.espera_pin', 1)));
  if not (v ->> 'permitido')::boolean then
    return jsonb_build_object('estado', 'bloqueado', 'espera', v -> 'espera');
  end if;
  if extensions.crypt(coalesce(p_pin, ''), v_hash) <> v_hash then
    perform private.anotar_panel(p_usuario, case when (v ->> 'espera')::int > 0 then 'PANEL_BLOQUEADO' else 'PANEL_PIN_FALLIDO' end);
    return jsonb_build_object('estado', 'incorrecto', 'quedan', v -> 'quedan', 'espera', v -> 'espera');
  end if;
  perform private.soltar_intentos('pin', p_usuario::text);
  select coalesce(jsonb_agg(id), '[]') into v_llaves from private.panel_llaves where user_id = p_usuario;
  insert into private.panel_pasos (user_id, auth_session, reto, registro, vence)
  values (p_usuario, p_sesion, p_reto, v_llaves = '[]', now() + interval '2 minutes')
  on conflict (user_id) do update set auth_session = excluded.auth_session, reto = excluded.reto, registro = excluded.registro, vence = excluded.vence;
  return jsonb_build_object('estado', 'bien', 'llaves', v_llaves);
end $$;

-- Entrega el reto pendiente y lo borra.
create or replace function private.panel_reto(p_usuario uuid, p_sesion text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v private.panel_pasos;
begin
  delete from private.panel_pasos where user_id = p_usuario and auth_session = p_sesion returning * into v;
  if v.user_id is null or v.vence <= now() then
    return null;
  end if;
  return jsonb_build_object('reto', v.reto, 'registro', v.registro, 'llaves', (
    select coalesce(jsonb_agg(jsonb_build_object('id', id, 'clave', clave_publica, 'contador', contador)), '[]')
    from private.panel_llaves where user_id = p_usuario));
end $$;

-- Segunda barrera superada: abre la sesión del panel. Con p_clave registra la primera huella.
create or replace function private.panel_abrir(p_usuario uuid, p_sesion text, p_llave text, p_clave text, p_contador bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_token text := encode(extensions.gen_random_bytes(32), 'hex');
  v_min int := private.config_num('seguridad.sesion_min', 5);
begin
  perform 1 from public.profiles where id = p_usuario and rol in ('admin', 'creador') for no key update;
  if not found then
    raise exception 'Sin permiso' using errcode = '42501';
  end if;
  if p_clave is not null then
    if exists (select 1 from private.panel_llaves where user_id = p_usuario) then
      raise exception 'Ya hay una huella registrada' using errcode = '42501';
    end if;
    insert into private.panel_llaves (id, user_id, clave_publica, contador) values (p_llave, p_usuario, p_clave, p_contador);
  else
    update private.panel_llaves set contador = p_contador where id = p_llave and user_id = p_usuario;
    if not found then
      raise exception 'Esa huella no es de esta cuenta' using errcode = '42501';
    end if;
  end if;
  delete from private.panel_sesiones where user_id = p_usuario or tope <= now();
  insert into private.panel_sesiones (token_hash, user_id, auth_session, vence, tope)
  values (private.huella(v_token), p_usuario, p_sesion, now() + make_interval(mins => v_min), now() + interval '1 hour');
  perform private.anotar_panel(p_usuario, 'PANEL_ABIERTO', jsonb_build_object('huella_nueva', p_clave is not null));
  return jsonb_build_object('token', v_token, 'minutos', v_min);
end $$;

-- La sesión del panel llega en la cabecera x-panel y vale solo junto a la sesión de Auth que la abrió.
create or replace function private.panel_actual() returns text
language sql stable security definer set search_path = '' as $$
  select s.token_hash from private.panel_sesiones s
  where s.token_hash = private.huella(nullif(current_setting('request.headers', true), '')::jsonb ->> 'x-panel')
    and s.user_id = (select auth.uid())
    and s.auth_session = nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'session_id'
    and s.vence > now() and s.tope > now()
$$;

-- Aquí está la doble barrera: sin el panel abierto, un admin tiene los mismos permisos que un jugador.
-- Robar su sesión normal no alcanza para leer datos ajenos, votar ni cambiar nada.
create or replace function private.es_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(private.mi_rol() in ('admin', 'creador'), false) and private.panel_actual() is not null
$$;

create or replace function private.panel_latido() returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update private.panel_sesiones set vence = least(tope, now() + make_interval(mins => private.config_num('seguridad.sesion_min', 5)))
  where token_hash = private.panel_actual();
  return found;
end $$;

create or replace function private.panel_cerrar() returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from private.panel_sesiones where token_hash = private.panel_actual();
  if found then
    perform private.anotar_panel(auth.uid(), 'PANEL_CERRADO');
  end if;
end $$;

-- ── 4. Reservas, planes y canje ─────────────────────────────────────────────
-- La app ya no escribe en reservations ni en memberships. Las reglas siguen en los triggers.

create or replace function private.reservar(p_pitch uuid, p_inicio timestamptz, p_fin timestamptz, p_origen public.reservation_origin,
  p_nombre text, p_telefono text, p_precio numeric, p_notas text) returns public.reservations
language plpgsql security definer set search_path = '' as $$
declare v public.reservations;
begin
  if auth.uid() is null then
    raise exception 'Inicia sesión' using errcode = '42501';
  end if;
  -- preparar_reserva bloquea la cancha, calcula el precio y revisa el horario.
  insert into public.reservations (pitch_id, jugador_id, origen, start_time, end_time, contacto_nombre, contacto_telefono, precio_total, notas)
  values (p_pitch, case when p_origen = 'app' then auth.uid() end, p_origen, p_inicio, p_fin, p_nombre, p_telefono, p_precio, p_notas)
  returning * into v;
  return v;
exception when exclusion_violation then
  raise exception 'Alguien acaba de tomar ese horario' using errcode = 'P0001';
end $$;

create or replace function private.cambiar_reserva(p_reserva uuid, p_estado public.reservation_status, p_motivo text) returns public.reservations
language plpgsql security definer set search_path = '' as $$
declare v public.reservations;
begin
  select * into v from public.reservations where id = p_reserva for update;
  if v.id is null or not (coalesce(v.jugador_id = auth.uid(), false) or private.gestiona_cancha(v.pitch_id)) then
    raise exception 'No puedes cambiar esta reserva' using errcode = '42501';
  end if;
  -- validar_cambio_reserva decide si se puede; membresia_por_reserva quita la membresía si no llegó.
  update public.reservations set estado = p_estado, motivo_cancelacion = coalesce(p_motivo, motivo_cancelacion)
  where id = v.id returning * into v;
  return v;
end $$;

create or replace function private.marcar_no_llego(p_reserva uuid) returns public.reservations
language plpgsql security definer set search_path = '' as $$
declare v public.reservations;
begin
  select * into v from public.reservations where id = p_reserva for update;
  if v.id is null or not private.gestiona_cancha(v.pitch_id) then
    raise exception 'No administras esta reserva' using errcode = '42501';
  end if;
  if v.estado <> 'confirmada' then
    raise exception 'Solo se marca la falta de una reserva confirmada' using errcode = 'P0001';
  end if;
  return private.cambiar_reserva(p_reserva, 'no_llego', null);
end $$;

create or replace function private.enviar_comprobante(p_reserva uuid, p_ruta text) returns public.reservations
language plpgsql security definer set search_path = '' as $$
declare v public.reservations;
begin
  select * into v from public.reservations where id = p_reserva for update;
  if v.id is null or v.jugador_id is distinct from auth.uid() then
    raise exception 'Esta reserva no es tuya' using errcode = '42501';
  end if;
  update public.reservations set comprobante_path = p_ruta, estado = case when estado = 'hold_5m' then 'pendiente_comprobante' else estado end
  where id = v.id returning * into v;
  return v;
end $$;

-- Un plan nace cuando se aprueba el cargo de canchero y se suspende por votación. Aquí solo se alarga.
create or replace function private.renovar_plan(p_plan uuid, p_vence timestamptz) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.es_staff() then
    raise exception 'Solo un admin renueva planes' using errcode = '42501';
  end if;
  if p_vence is null or p_vence <= now() or p_vence > now() + interval '2 years' then
    raise exception 'Elige una fecha dentro de los próximos 2 años' using errcode = '22023';
  end if;
  update public.memberships set vence_en = p_vence where id = p_plan;
  if not found then
    raise exception 'Ese plan no existe' using errcode = 'P0001';
  end if;
end $$;

-- El canje con límite de intentos. No lanza error al fallar: si lo hiciera, la cuenta de intentos se desharía.
create or replace function private.canjear_pase(p_pase text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v jsonb;
  v_m public.pitch_memberships;
begin
  if auth.uid() is null then
    raise exception 'Inicia sesión' using errcode = '42501';
  end if;
  v := private.tomar_intento('canje', auth.uid()::text, 5, interval '15 minutes', interval '15 minutes');
  if not (v ->> 'permitido')::boolean then
    return jsonb_build_object('ok', false, 'mensaje', 'Demasiados intentos. Espera unos minutos.', 'espera', v -> 'espera');
  end if;
  begin
    v_m := private.canjear_membresia(p_pase);
  exception when sqlstate 'P0001' or insufficient_privilege then
    return jsonb_build_object('ok', false, 'mensaje', sqlerrm, 'quedan', v -> 'quedan', 'espera', v -> 'espera');
  end;
  perform private.soltar_intentos('canje', auth.uid()::text);
  return jsonb_build_object('ok', true, 'membresia', to_jsonb(v_m));
end $$;

-- El momento en que se usó el QR, con el nombre que se suele buscar en una auditoría.
alter table public.membership_sales add column if not exists used_at timestamptz generated always as (redeemed_at) stored;

-- ── 5. Textos limpios ───────────────────────────────────────────────────────
-- La app siempre muestra los textos como texto, nunca como HTML. Esto protege además a
-- cualquier otra pantalla, correo o exportación que los use después.

create or replace function private.limpiar(p text, p_largo int) returns text
language plpgsql immutable set search_path = '' as $$
declare
  v text := p;
  v_antes text;
begin
  -- Fuera caracteres de control, invisibles y los que invierten el orden al leer.
  v := regexp_replace(v, '[\u0001-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u200B\u200E\u200F\u202A-\u202E\u2060-\u2069\uFEFF]', '', 'g');
  -- Fuera etiquetas. Se repite porque al quitar una se puede formar otra. "<3" se queda.
  loop
    v_antes := v;
    v := regexp_replace(v, '<[a-zA-Z/!?][^<>]*>?', '', 'g');
    exit when v = v_antes;
  end loop;
  return left(btrim(v), p_largo);
end $$;

-- Recibe "columna:largo". En las que terminan en _url solo acepta direcciones https.
create or replace function private.limpiar_textos() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v jsonb := to_jsonb(new);
  v_col text;
  v_texto text;
  a text;
begin
  foreach a in array tg_argv loop
    v_col := split_part(a, ':', 1);
    v_texto := v ->> v_col;
    continue when v_texto is null;
    if v_col like '%\_url' then
      v_texto := case when v_texto ~ '^https://[^\s<>"''\\]+$' and length(v_texto) <= split_part(a, ':', 2)::int then v_texto end;
    else
      v_texto := private.limpiar(v_texto, split_part(a, ':', 2)::int);
    end if;
    v := v || jsonb_build_object(v_col, v_texto);
  end loop;
  -- El nombre que mandan Google o Facebook puede quedar vacío; no debe impedir el alta.
  if tg_table_name = 'profiles' and tg_op = 'INSERT' and v ->> 'nombre' = '' then
    v := v || '{"nombre": "Jugador"}';
  end if;
  return jsonb_populate_record(new, v);
end $$;

-- "a_" para que corra antes que los demás triggers de la tabla.
do $$
declare r record;
begin
  for r in select * from (values
    ('profiles', '''nombre:80'', ''zona:80'', ''ciudad:80'', ''avatar_url:500'''),
    ('teams', '''nombre:60'', ''zona:80'', ''ciudad:80'', ''escudo_url:500'''),
    ('match_challenges', '''mensaje:280'''),
    ('player_fittings', '''zona:80'', ''detalle:280'''),
    ('pitches', '''nombre:80'', ''zona:80'', ''ciudad:80'', ''direccion:200'', ''reglas:1000'''),
    ('promotions', '''titulo:80'''),
    ('reservations', '''contacto_nombre:80'', ''contacto_telefono:25'', ''notas:300'', ''motivo_cancelacion:200'''),
    ('admin_change_requests', '''motivo:300''')) x(tabla, columnas)
  loop
    execute format('create or replace trigger a_limpiar before insert or update on public.%I for each row execute function private.limpiar_textos(%s)', r.tabla, r.columnas);
  end loop;
end $$;

-- ── 6. Comprobantes ─────────────────────────────────────────────────────────
-- Ruta: <cancha>/<quien sube>/<nombre al azar>.<jpg|png|webp|pdf>

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('comprobantes', 'comprobantes', false, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create or replace function private.ruta_comprobante(p_ruta text) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(p_ruta ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.(jpg|png|webp|pdf)$', false)
$$;

create or replace function private.puede_subir_comprobante(p_ruta text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not private.ruta_comprobante(p_ruta) or split_part(p_ruta, '/', 2) <> auth.uid()::text then
    return false;
  end if;
  return exists (select 1 from public.pitches where id = split_part(p_ruta, '/', 1)::uuid and activa)
    -- Nadie llena el almacenamiento: 20 por día.
    and (select count(*) < 20 from storage.objects
         where bucket_id = 'comprobantes' and owner_id = auth.uid()::text and created_at > now() - interval '1 day');
end $$;

-- Quien lo subió, el canchero de esa cancha y los admins con el panel abierto.
create or replace function private.ve_comprobante(p_ruta text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not private.ruta_comprobante(p_ruta) then
    return false;
  end if;
  return split_part(p_ruta, '/', 2) = auth.uid()::text or private.gestiona_cancha(split_part(p_ruta, '/', 1)::uuid);
end $$;

drop policy if exists "comprobantes: subir" on storage.objects;
create policy "comprobantes: subir" on storage.objects for insert to authenticated
  with check (bucket_id = 'comprobantes' and private.puede_subir_comprobante(name));
-- Solo sirve para pedir una dirección temporal: ni descargar directo ni listar la carpeta.
-- Sin políticas de UPDATE ni DELETE, un comprobante no se cambia ni se borra después de enviarlo.
drop policy if exists "comprobantes: ver con enlace temporal" on storage.objects;
create policy "comprobantes: ver con enlace temporal" on storage.objects for select to authenticated
  using (bucket_id = 'comprobantes' and storage.allow_any_operation(array['object.sign', 'object.sign_many']) and private.ve_comprobante(name));

-- Lo que se adjunta tiene que existir, ser de quien lo manda, de esa cancha y no haberse usado antes.
create or replace function private.comprobante_valido() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_ruta text := new.comprobante_path;
begin
  if v_ruta is null or auth.uid() is null or (tg_op = 'UPDATE' and v_ruta = old.comprobante_path)
     or to_jsonb(new) ->> 'reprogramada_de' is not null then
    return new;
  end if;
  if not private.ruta_comprobante(v_ruta) or split_part(v_ruta, '/', 1) <> new.pitch_id::text or not exists (
    select 1 from storage.objects where bucket_id = 'comprobantes' and name = v_ruta and owner_id = auth.uid()::text
      and metadata ->> 'mimetype' in ('image/jpeg', 'image/png', 'image/webp', 'application/pdf') and (metadata ->> 'size')::bigint between 1 and 5242880) then
    raise exception 'El comprobante no es válido' using errcode = 'P0001';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(v_ruta, 0));
  if exists (select 1 from public.reservations where comprobante_path = v_ruta) or exists (select 1 from public.membership_sales where comprobante_path = v_ruta) then
    raise exception 'Ese comprobante ya se usó' using errcode = 'P0001';
  end if;
  return new;
end $$;
create index if not exists reservations_comprobante_idx on public.reservations (comprobante_path) where comprobante_path is not null;
create index if not exists membership_sales_comprobante_idx on public.membership_sales (comprobante_path) where comprobante_path is not null;
create or replace trigger comprobante_valido before insert or update of comprobante_path on public.reservations
  for each row execute function private.comprobante_valido();
create or replace trigger comprobante_valido before insert or update of comprobante_path on public.membership_sales
  for each row execute function private.comprobante_valido();

-- ── Puertas ─────────────────────────────────────────────────────────────────

create or replace function public.reservar(p_pitch uuid, p_inicio timestamptz, p_fin timestamptz, p_origen public.reservation_origin default 'app',
  p_nombre text default null, p_telefono text default null, p_precio numeric default null, p_notas text default null) returns public.reservations
language sql set search_path = '' as $$ select private.reservar(p_pitch, p_inicio, p_fin, p_origen, p_nombre, p_telefono, p_precio, p_notas) $$;
create or replace function public.cambiar_reserva(p_reserva uuid, p_estado public.reservation_status, p_motivo text default null) returns public.reservations
language sql set search_path = '' as $$ select private.cambiar_reserva(p_reserva, p_estado, p_motivo) $$;
create or replace function public.marcar_no_llego(p_reserva uuid) returns public.reservations
language sql set search_path = '' as $$ select private.marcar_no_llego(p_reserva) $$;
create or replace function public.enviar_comprobante(p_reserva uuid, p_ruta text) returns public.reservations
language sql set search_path = '' as $$ select private.enviar_comprobante(p_reserva, p_ruta) $$;
create or replace function public.renovar_plan(p_plan uuid, p_vence timestamptz) returns void
language sql set search_path = '' as $$ select private.renovar_plan(p_plan, p_vence) $$;
create or replace function public.canjear_pase(p_pase text) returns jsonb
language sql set search_path = '' as $$ select private.canjear_pase(p_pase) $$;
create or replace function public.panel_latido() returns boolean
language sql set search_path = '' as $$ select private.panel_latido() $$;
create or replace function public.panel_cerrar() returns void
language sql set search_path = '' as $$ select private.panel_cerrar() $$;

create or replace function public.acceso_tomar(p_accion text, p_sujeto text, p_ip text default null) returns jsonb
language sql set search_path = '' as $$ select private.acceso_tomar(p_accion, p_sujeto, p_ip) $$;
create or replace function public.acceso_cerrar(p_accion text, p_sujeto text, p_bien boolean) returns void
language sql set search_path = '' as $$ select private.acceso_cerrar(p_accion, p_sujeto, p_bien) $$;
create or replace function public.panel_pin(p_usuario uuid, p_sesion text, p_pin text, p_reto text) returns jsonb
language sql set search_path = '' as $$ select private.panel_pin(p_usuario, p_sesion, p_pin, p_reto) $$;
create or replace function public.panel_reto(p_usuario uuid, p_sesion text) returns jsonb
language sql set search_path = '' as $$ select private.panel_reto(p_usuario, p_sesion) $$;
create or replace function public.panel_abrir(p_usuario uuid, p_sesion text, p_llave text, p_clave text, p_contador bigint) returns jsonb
language sql set search_path = '' as $$ select private.panel_abrir(p_usuario, p_sesion, p_llave, p_clave, p_contador) $$;

create or replace function public.hook_entrada(event jsonb) returns jsonb
language sql set search_path = '' as $$ select private.revisar_entrada(event) $$;
create or replace function public.hook_clave(event jsonb) returns jsonb
language sql set search_path = '' as $$ select private.revisar_clave(event) $$;

-- ── Permisos ────────────────────────────────────────────────────────────────

revoke insert, update on public.reservations, public.memberships from authenticated;
-- "revoke" de la tabla no quita lo que se dio por columna.
revoke insert (pitch_id, jugador_id, origen, start_time, end_time, contacto_nombre, contacto_telefono, precio_total, notas),
       update (estado, comprobante_path, motivo_cancelacion) on public.reservations from authenticated;
revoke insert (canchero_id, estado, vence_en), update (vence_en) on public.memberships from authenticated;
-- El canje sin límite de intentos queda solo por dentro.
revoke execute on function private.canjear_membresia(text), public.canjear_membresia(text) from authenticated;

do $$
declare
  f text;
  -- Las puede llamar la app con sesión.
  v_app text[] := array['reservar(uuid, timestamptz, timestamptz, public.reservation_origin, text, text, numeric, text)',
    'cambiar_reserva(uuid, public.reservation_status, text)', 'marcar_no_llego(uuid)', 'enviar_comprobante(uuid, text)',
    'renovar_plan(uuid, timestamptz)', 'canjear_pase(text)', 'panel_latido()', 'panel_cerrar()'];
  -- Solo las Edge Functions, con la clave secreta.
  v_servidor text[] := array['acceso_tomar(text, text, text)', 'acceso_cerrar(text, text, boolean)', 'panel_pin(uuid, text, text, text)',
    'panel_reto(uuid, text)', 'panel_abrir(uuid, text, text, text, bigint)'];
begin
  foreach f in array v_app || v_servidor loop
    execute format('revoke execute on function private.%s, public.%s from public, anon, authenticated, service_role', f, f);
  end loop;
  foreach f in array v_app loop
    execute format('grant execute on function private.%s, public.%s to authenticated', f, f);
  end loop;
  foreach f in array v_servidor loop
    execute format('grant execute on function private.%s, public.%s to service_role', f, f);
  end loop;
end $$;
revoke execute on function
  private.huella(text), private.tomar_intento(text, text, int, interval, interval), private.soltar_intentos(text, text), private.revisar_entrada(jsonb),
  private.revisar_clave(jsonb), private.anotar_panel(uuid, text, jsonb), private.fijar_pin(text, text), private.panel_actual(), private.limpiar(text, int),
  private.limpiar_textos(), private.ruta_comprobante(text), private.comprobante_valido(), private.puede_subir_comprobante(text), private.ve_comprobante(text),
  public.hook_entrada(jsonb), public.hook_clave(jsonb)
from public, anon, authenticated, service_role;
grant execute on function private.puede_subir_comprobante(text), private.ve_comprobante(text) to authenticated;

-- Quien ejecuta los hooks es Auth.
grant usage on schema public, private to supabase_auth_admin;
grant execute on function private.revisar_entrada(jsonb), private.revisar_clave(jsonb), public.hook_entrada(jsonb), public.hook_clave(jsonb) to supabase_auth_admin;

revoke all on all tables in schema private from public, anon, authenticated, service_role;

-- RLS en todas, también en las internas. Una tabla sin políticas no deja pasar a nadie.
do $$
declare t record;
begin
  for t in select n.nspname, c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname in ('public', 'private') and c.relkind in ('r', 'p') and not c.relrowsecurity
  loop
    execute format('alter table %I.%I enable row level security', t.nspname, t.relname);
  end loop;
end $$;

-- Los registros no se tocan desde la API, aunque alguien agregue una política por error.
-- Escriben solo los triggers; y otro trigger impide UPDATE, DELETE y TRUNCATE a cualquiera.
do $$
declare t text;
begin
  foreach t in array array['audit_logs', 'app_config_history', 'app_config_votes'] loop
    execute format('drop policy if exists "inmutable: sin altas" on public.%I', t);
    execute format('create policy "inmutable: sin altas" on public.%I as restrictive for insert to public with check (false)', t);
    execute format('drop policy if exists "inmutable: sin cambios" on public.%I', t);
    execute format('create policy "inmutable: sin cambios" on public.%I as restrictive for update to public using (false) with check (false)', t);
    execute format('drop policy if exists "inmutable: sin borrar" on public.%I', t);
    execute format('create policy "inmutable: sin borrar" on public.%I as restrictive for delete to public using (false)', t);
  end loop;
end $$;

commit;
