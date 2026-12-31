-- ============================================================================
-- Cancha PWA · Membresía del jugador por cancha
-- Ejecutar después de schema.sql, rls.sql y config.sql. Se puede volver a ejecutar completo.
--
-- No confundir con "memberships", que es el plan del canchero con la app.
--
--   1. El canchero registra un pago (o valida una transferencia) y nace una venta.
--   2. La venta da un QR firmado y un código corto. Se canjean una sola vez.
--   3. Con membresía vigente se reserva sin anticipo; cada llegada suma un token.
--   4. "No llegó" la revoca, con tokens y racha en 0.
--
-- La app nunca escribe en estas tablas: todo pasa por las funciones del final, que
-- bloquean la fila antes de decidir. Dos canjes o dos faltas a la vez cuentan una.
-- ============================================================================
begin;

create extension if not exists pgcrypto with schema extensions;

-- Una versión anterior llamaba membership_mode_enabled a la primera condición.
do $$ begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'pitches' and column_name = 'membership_mode_enabled') then
    alter table public.pitches rename column membership_mode_enabled to membership_as_deposit_enabled;
    update public.admin_change_requests
    set new_value = (new_value - 'membership_mode_enabled') || jsonb_build_object('membership_as_deposit_enabled', new_value -> 'membership_mode_enabled')
    where tipo = 'cancha' and estado = 'abierta' and new_value ? 'membership_mode_enabled';
  end if;
end $$;

-- ── Condiciones de cada cancha ──────────────────────────────────────────────

alter table public.pitches
  -- La membresía hace las veces de anticipo.
  add column if not exists membership_as_deposit_enabled boolean not null default false,
  -- Quien no tiene membresía paga el anticipo de la cancha.
  add column if not exists require_deposit_for_non_members boolean not null default true,
  add column if not exists membership_price numeric(10, 2) not null default 120 check (membership_price between 1 and 5000),
  add column if not exists membership_duration_days smallint not null default 365 check (membership_duration_days between 1 and 1095),
  -- Quien no tiene membresía puede reservar. En "false", la cancha es solo para socios.
  add column if not exists allow_deposit_fallback boolean not null default true,
  add column if not exists tokens_for_free_match smallint not null default 10 check (tokens_for_free_match between 2 and 20),
  add column if not exists revoke_on_no_show boolean not null default true;

-- Una cancha nueva empieza con la meta que diga la configuración.
alter table public.pitches alter column tokens_for_free_match drop default;
create or replace function private.meta_inicial() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.tokens_for_free_match := coalesce(new.tokens_for_free_match, private.config_num('reglas.cupon_meta', 10));
  return new;
end $$;
create or replace trigger meta_inicial before insert on public.pitches
  for each row execute function private.meta_inicial();

-- ── Ventas y membresías ─────────────────────────────────────────────────────

create table if not exists public.membership_sales (
  id uuid primary key default gen_random_uuid(),
  pitch_id uuid not null references public.pitches (id) on delete restrict,
  -- Vacío si se vendió en caja: la activa quien escanee el QR.
  buyer_id uuid references public.profiles (id) on delete set null,
  metodo text not null check (metodo in ('efectivo', 'transferencia', 'tarjeta')),
  estado text not null check (estado in ('pendiente', 'lista', 'canjeada', 'anulada')),
  -- Las condiciones del día de la compra. No cambian si la cancha cambia las suyas.
  monto numeric(10, 2) not null,
  duration_days smallint not null,
  tokens_goal smallint not null,
  revoke_on_no_show boolean not null,
  comprobante_path text,
  sold_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  paid_at timestamptz,
  redeemed_at timestamptz,
  check ((estado in ('lista', 'canjeada')) <= (paid_at is not null)),
  check ((estado = 'canjeada') = (redeemed_at is not null))
);
create unique index if not exists membership_sales_una_abierta on public.membership_sales (pitch_id, buyer_id) where estado in ('pendiente', 'lista');
create index if not exists membership_sales_pitch_idx on public.membership_sales (pitch_id, created_at desc);
create index if not exists membership_sales_buyer_idx on public.membership_sales (buyer_id);
create index if not exists membership_sales_sold_by_idx on public.membership_sales (sold_by);

create table if not exists public.pitch_memberships (
  id uuid primary key default gen_random_uuid(),
  pitch_id uuid not null references public.pitches (id) on delete restrict,
  jugador_id uuid not null references public.profiles (id) on delete cascade,
  -- Única: ni un error del programa podría canjear dos veces la misma venta.
  sale_id uuid not null unique references public.membership_sales (id) on delete restrict,
  estado text not null default 'activa' check (estado in ('activa', 'vencida', 'revocada')),
  starts_at timestamptz not null default now(),
  expires_at timestamptz not null,
  tokens integer not null default 0 check (tokens >= 0),
  tokens_goal smallint not null check (tokens_goal between 2 and 20),
  revoke_on_no_show boolean not null,
  -- Lo que tenía al perderla, por si la falta se marcó por error.
  revoked_at timestamptz,
  revoked_by uuid references public.reservations (id) on delete set null,
  tokens_before integer,
  racha_before integer,
  check (expires_at > starts_at),
  check ((estado = 'revocada') = (revoked_at is not null))
);
create unique index if not exists pitch_memberships_una_activa on public.pitch_memberships (pitch_id, jugador_id) where estado = 'activa';
create index if not exists pitch_memberships_jugador_idx on public.pitch_memberships (jugador_id, pitch_id, starts_at desc);
create index if not exists pitch_memberships_revoked_by_idx on public.pitch_memberships (revoked_by);

alter table public.reservations
  add column if not exists pitch_membership_id uuid references public.pitch_memberships (id) on delete set null,
  add column if not exists is_free_match boolean not null default false;
create index if not exists reservations_membership_idx on public.reservations (pitch_membership_id);

alter table public.membership_sales enable row level security;
alter table public.pitch_memberships enable row level security;

-- La llave de la firma y los códigos cortos viven fuera de la API y de la bitácora.
create table if not exists private.pass_key (
  unica boolean primary key default true check (unica),
  llave bytea not null default extensions.gen_random_bytes(32)
);
insert into private.pass_key default values on conflict do nothing;
create table if not exists private.pass_codes (
  sale_id uuid primary key references public.membership_sales (id) on delete cascade,
  codigo text not null unique check (codigo ~ '^[A-HJKMNP-Z2-9]{8}$')
);
revoke all on private.pass_key, private.pass_codes from public, anon, authenticated, service_role;

create or replace trigger auditar after insert or update or delete on public.membership_sales
  for each row execute function private.auditar();

-- Cada movimiento de una membresía queda en audit_logs con su nombre. Sale del cambio
-- mismo de la fila, así que ninguna función puede olvidarse de anotarlo.
alter table public.audit_logs drop constraint if exists audit_logs_accion_check;
alter table public.audit_logs add constraint audit_logs_accion_check check (accion in ('INSERT', 'UPDATE', 'DELETE',
  'MEMBRESIA_ACTIVADA', 'MEMBRESIA_REVOCADA', 'MEMBRESIA_RESTAURADA', 'MEMBRESIA_REACTIVADA', 'TOKEN_SUMADO', 'TOKENS_CANJEADOS', 'TOKENS_DEVUELTOS',
  -- Las escribe seguridad.sql.
  'PANEL_ABIERTO', 'PANEL_CERRADO', 'PANEL_PIN_FALLIDO', 'PANEL_BLOQUEADO'));

create or replace function private.auditar_membresia() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_antes jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  v_despues jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  v_accion text := tg_op;
  v_id uuid := case when tg_op = 'DELETE' then old.id else new.id end;
  -- La reserva que lo causó, si la hay. La anotan las funciones de más abajo.
  v_reserva text := nullif(current_setting('cancha.reserva', true), '');
begin
  if tg_op = 'INSERT' then
    v_accion := 'MEMBRESIA_ACTIVADA';
  elsif tg_op = 'UPDATE' then
    if new is not distinct from old then
      return null;
    end if;
    v_accion := case
      when old.estado = 'activa' and new.estado = 'revocada' then 'MEMBRESIA_REVOCADA'
      when old.estado = 'revocada' and new.estado = 'activa' and v_reserva is not null then 'MEMBRESIA_RESTAURADA'
      when old.estado = 'revocada' and new.estado = 'activa' then 'MEMBRESIA_REACTIVADA'
      when new.tokens = old.tokens + 1 then 'TOKEN_SUMADO'
      when new.tokens < old.tokens then 'TOKENS_CANJEADOS'
      when new.tokens > old.tokens then 'TOKENS_DEVUELTOS'
      else 'UPDATE' end;
    -- Solo lo que cambió.
    select jsonb_object_agg(k, v_antes -> k), jsonb_object_agg(k, v_despues -> k) into v_antes, v_despues
    from jsonb_object_keys(to_jsonb(new)) k where to_jsonb(new) -> k is distinct from to_jsonb(old) -> k;
  end if;
  if v_reserva is not null and v_despues is not null then
    v_despues := v_despues || jsonb_build_object('reserva', v_reserva);
  end if;
  insert into public.audit_logs (actor_id, actor_rol, accion, tabla, registro_id, antes, despues)
  values (auth.uid(), private.mi_rol(), v_accion, tg_table_name, v_id, v_antes, v_despues);
  return null;
end $$;
create or replace trigger auditar after insert or update or delete on public.pitch_memberships
  for each row execute function private.auditar_membresia();

-- ── El pase: QR firmado y código corto ──────────────────────────────────────

create or replace function private.firmar_pase(p_venta uuid) returns text
language sql stable security definer set search_path = '' as $$
  select 'CANCHA1.' || p_venta || '.' || encode(extensions.hmac(convert_to('CANCHA1.' || p_venta, 'UTF8'), llave, 'sha256'), 'hex')
  from private.pass_key
$$;

create or replace function private.crear_codigo(p_venta uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  -- Sin 0, O, 1, I ni L, que se confunden al dictarlos.
  v_letras constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  v_codigo text;
  v_byte int;
begin
  loop
    v_codigo := '';
    while char_length(v_codigo) < 8 loop
      v_byte := get_byte(extensions.gen_random_bytes(1), 0);
      -- Se descarta el sobrante para que todas las letras salgan igual de seguido.
      if v_byte < 248 then
        v_codigo := v_codigo || substr(v_letras, 1 + v_byte % 31, 1);
      end if;
    end loop;
    insert into private.pass_codes (sale_id, codigo) values (p_venta, v_codigo) on conflict (codigo) do nothing;
    exit when found;
  end loop;
end $$;

-- ── Vender ──────────────────────────────────────────────────────────────────

create or replace function private.membresia_activa(p_pitch uuid, p_jugador uuid, p_partido timestamptz default now()) returns public.pitch_memberships
language sql stable security definer set search_path = '' as $$
  select m.* from public.pitch_memberships m
  where m.pitch_id = p_pitch and m.jugador_id = p_jugador and m.estado = 'activa' and m.expires_at > greatest(now(), p_partido)
$$;

create or replace function private.nueva_venta(p_pitch uuid, p_comprador uuid, p_metodo text, p_comprobante text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_pitch public.pitches;
  v_id uuid;
begin
  select * into v_pitch from public.pitches where id = p_pitch;
  if not found or not v_pitch.membership_as_deposit_enabled then
    raise exception 'Esta cancha no vende membresías' using errcode = 'P0001';
  end if;
  insert into public.membership_sales (pitch_id, buyer_id, metodo, estado, monto, duration_days, tokens_goal, revoke_on_no_show, comprobante_path, sold_by, paid_at)
  values (p_pitch, p_comprador, p_metodo, case when p_comprador is null then 'lista' else 'pendiente' end,
          v_pitch.membership_price, v_pitch.membership_duration_days, v_pitch.tokens_for_free_match, v_pitch.revoke_on_no_show,
          p_comprobante, case when p_comprador is null then auth.uid() end, case when p_comprador is null then now() end)
  returning id into v_id;
  perform private.crear_codigo(v_id);
  return v_id;
end $$;

-- El QR y su código. Los ven quien administra la cancha y quien la compró.
-- No es "stable": tiene que ver la venta que se acaba de crear en la misma consulta.
create or replace function private.ver_pase(p_venta uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v public.membership_sales;
begin
  select * into v from public.membership_sales where id = p_venta;
  if v.id is null or not (private.gestiona_cancha(v.pitch_id) or coalesce(v.buyer_id = auth.uid(), false)) then
    raise exception 'No puedes ver este QR' using errcode = '42501';
  end if;
  if v.estado <> 'lista' then
    raise exception 'Este QR no está disponible' using errcode = 'P0001';
  end if;
  return jsonb_build_object('venta', v.id, 'qr', private.firmar_pase(v.id), 'codigo', (select codigo from private.pass_codes where sale_id = v.id));
end $$;

-- En caja: el pago ya está en la mano, así que el QR sale listo.
create or replace function private.registrar_venta_membresia(p_pitch uuid, p_metodo text) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not private.gestiona_cancha(p_pitch) then
    raise exception 'No administras esta cancha' using errcode = '42501';
  end if;
  return private.ver_pase(private.nueva_venta(p_pitch, null, p_metodo, null));
end $$;

-- Desde la app: queda pendiente. La transferencia la valida el canchero; la tarjeta, el
-- servidor (service_role) cuando el proveedor de pagos confirma el cobro.
create or replace function private.comprar_membresia(p_pitch uuid, p_metodo text, p_comprobante text) returns uuid
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'Inicia sesión' using errcode = '42501';
  end if;
  if not exists (select 1 from public.pitches where id = p_pitch and activa and private.membresia_vigente(membresia_id)) then
    raise exception 'La cancha no está disponible' using errcode = 'P0001';
  end if;
  if (private.membresia_activa(p_pitch, auth.uid())).id is not null then
    raise exception 'Ya tienes una membresía activa en esta cancha' using errcode = 'P0001';
  end if;
  if p_metodo not in ('tarjeta', 'transferencia') then
    raise exception 'Ese método se paga en la caja' using errcode = '22023';
  end if;
  if p_metodo = 'transferencia' and coalesce(btrim(p_comprobante), '') = '' then
    raise exception 'Falta el comprobante' using errcode = 'P0001';
  end if;
  -- Un pago con tarjeta que no terminó no impide intentarlo de nuevo.
  update public.membership_sales set estado = 'anulada'
  where pitch_id = p_pitch and buyer_id = auth.uid() and estado = 'pendiente' and metodo = 'tarjeta';
  if exists (select 1 from public.membership_sales where pitch_id = p_pitch and buyer_id = auth.uid() and estado in ('pendiente', 'lista')) then
    raise exception 'Ya tienes una compra en curso en esta cancha' using errcode = 'P0001';
  end if;
  return private.nueva_venta(p_pitch, auth.uid(), p_metodo, p_comprobante);
end $$;

create or replace function private.resolver_venta_membresia(p_venta uuid, p_aprobar boolean) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v public.membership_sales;
  -- Sin usuario es el servidor: anon y authenticated no llegan aquí sin sesión.
  v_servidor boolean := auth.uid() is null;
begin
  select * into v from public.membership_sales where id = p_venta for update;
  if v.id is null or not (v_servidor or private.gestiona_cancha(v.pitch_id)) then
    raise exception 'No administras esta venta' using errcode = '42501';
  end if;
  if p_aprobar and v.metodo = 'tarjeta' and not v_servidor then
    raise exception 'El pago con tarjeta lo confirma el proveedor' using errcode = '42501';
  end if;
  -- Lo pendiente se valida o se rechaza. Un QR de caja sin usar se puede anular.
  if not (v.estado = 'pendiente' or (v.estado = 'lista' and not p_aprobar and v.buyer_id is null)) then
    raise exception 'Esta venta ya se resolvió' using errcode = 'P0001';
  end if;
  update public.membership_sales
  set estado = case when p_aprobar then 'lista' else 'anulada' end, paid_at = case when p_aprobar then now() end
  where id = v.id returning * into v;
  return v.estado;
end $$;

-- ── Activar ─────────────────────────────────────────────────────────────────

-- Recibe lo que leyó la cámara o el código corto. Un solo uso.
create or replace function private.canjear_membresia(p_pase text) returns public.pitch_memberships
language plpgsql security definer set search_path = '' as $$
declare
  v_texto text := btrim(coalesce(p_pase, ''));
  v_id uuid;
  v_venta public.membership_sales;
  v public.pitch_memberships;
begin
  if auth.uid() is null then
    raise exception 'Inicia sesión' using errcode = '42501';
  end if;
  if v_texto ~ '^CANCHA1\.[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.[0-9a-f]{64}$' then
    v_id := split_part(v_texto, '.', 2)::uuid;
    if private.firmar_pase(v_id) <> v_texto then
      v_id := null;
    end if;
  else
    select sale_id into v_id from private.pass_codes where codigo = upper(regexp_replace(v_texto, '[^A-Za-z0-9]', '', 'g'));
  end if;

  -- El candado pone en fila a quienes escaneen a la vez: el segundo ya la ve canjeada.
  select * into v_venta from public.membership_sales where id = v_id for update;
  if v_venta.id is null or v_venta.estado = 'anulada' then
    raise exception 'Ese código no es válido' using errcode = 'P0001';
  elsif v_venta.estado = 'canjeada' then
    raise exception 'Ese código ya se usó' using errcode = 'P0001';
  elsif v_venta.buyer_id is distinct from auth.uid() and v_venta.buyer_id is not null then
    raise exception 'Esa membresía es de otra persona' using errcode = '42501';
  elsif v_venta.estado = 'pendiente' then
    raise exception 'El canchero todavía no valida ese pago' using errcode = 'P0001';
  end if;

  update public.pitch_memberships set estado = 'vencida'
  where pitch_id = v_venta.pitch_id and jugador_id = auth.uid() and estado = 'activa' and expires_at <= now();
  if exists (select 1 from public.pitch_memberships where pitch_id = v_venta.pitch_id and jugador_id = auth.uid() and estado = 'activa') then
    raise exception 'Ya tienes una membresía activa en esta cancha' using errcode = 'P0001';
  end if;

  update public.membership_sales set estado = 'canjeada', redeemed_at = now(), buyer_id = auth.uid() where id = v_venta.id;
  insert into public.pitch_memberships (pitch_id, jugador_id, sale_id, expires_at, tokens_goal, revoke_on_no_show)
  values (v_venta.pitch_id, auth.uid(), v_venta.id, now() + make_interval(days => v_venta.duration_days), v_venta.tokens_goal, v_venta.revoke_on_no_show)
  returning * into v;
  return v;
end $$;

-- ── Reservar ────────────────────────────────────────────────────────────────

-- Corre después de reserva_segun_config (orden alfabético), que ya puso el anticipo.
create or replace function private.reserva_segun_membresia() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_pitch public.pitches;
  v_ultima text;
  v_socio uuid;
begin
  if new.reprogramada_de is not null then
    select pitch_membership_id, is_free_match into new.pitch_membership_id, new.is_free_match
    from public.reservations where id = new.reprogramada_de;
    return new;
  end if;
  new.pitch_membership_id := null;
  new.is_free_match := false;
  if new.origen <> 'app' or new.jugador_id is null then
    return new;
  end if;
  -- Con candado: si en este momento le están quitando la membresía, espera a ver el resultado.
  select id into v_socio from public.pitch_memberships
  where pitch_id = new.pitch_id and jugador_id = new.jugador_id and estado = 'activa' and expires_at > greatest(now(), new.start_time) for no key update;
  if v_socio is not null then
    new.anticipo_monto := 0;
    return new;
  end if;
  select * into v_pitch from public.pitches where id = new.pitch_id;
  if not v_pitch.membership_as_deposit_enabled then
    return new;
  end if;
  if not v_pitch.allow_deposit_fallback then
    raise exception 'Esta cancha se reserva con membresía' using errcode = 'P0001';
  end if;
  -- Quien la perdió por no llegar siempre pone anticipo, aunque la cancha no se lo pida a los demás.
  select estado into v_ultima from public.pitch_memberships
  where pitch_id = new.pitch_id and jugador_id = new.jugador_id order by starts_at desc limit 1;
  if v_ultima is distinct from 'revocada' then
    if not v_pitch.require_deposit_for_non_members then
      new.anticipo_monto := 0;
    end if;
  elsif new.anticipo_monto = 0 then
    raise exception 'Perdiste tu membresía por no llegar. Cómprala otra vez para reservar sin anticipo' using errcode = 'P0001';
  end if;
  return new;
end $$;
create or replace trigger reserva_segun_membresia before insert on public.reservations
  for each row execute function private.reserva_segun_membresia();

-- Igual que en schema.sql, más un caso: un apartado se confirma solo si lo cubre una
-- membresía. La app no puede escribir pitch_membership_id; solo usar_membresia().
create or replace function private.validar_cambio_reserva() returns trigger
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
      when 'hold_5m' then new.estado in ('cancelada', 'pendiente_comprobante')
        or (new.estado = 'confirmada' and old.pitch_membership_id is null and new.pitch_membership_id is not null)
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

-- Confirma un turno apartado sin anticipo, o gratis a cambio de tokens.
create or replace function private.usar_membresia(p_reserva uuid, p_gratis boolean) returns public.reservations
language plpgsql security definer set search_path = '' as $$
declare
  v public.reservations;
  m public.pitch_memberships;
begin
  select * into v from public.reservations where id = p_reserva and jugador_id = auth.uid();
  if v.id is null then
    raise exception 'Este turno no es tuyo' using errcode = '42501';
  end if;
  -- Siempre primero la membresía y luego el turno, igual que al revocar: así nunca se traban entre sí.
  select * into m from public.pitch_memberships
  where pitch_id = v.pitch_id and jugador_id = v.jugador_id and estado = 'activa' and expires_at > v.start_time for no key update;
  select * into v from public.reservations where id = p_reserva for update;
  if v.estado <> 'hold_5m' or v.hold_expira_en <= now() then
    raise exception 'El apartado venció. Vuelve a elegir horario' using errcode = 'P0001';
  end if;
  if m.id is null then
    raise exception 'No tienes una membresía vigente para ese día' using errcode = 'P0001';
  end if;
  if p_gratis then
    if m.tokens < m.tokens_goal then
      raise exception 'Todavía no juntas los tokens' using errcode = 'P0001';
    end if;
    perform set_config('cancha.reserva', v.id::text, true);
    update public.pitch_memberships set tokens = tokens - tokens_goal where id = m.id;
    perform set_config('cancha.reserva', '', true);
  end if;
  update public.reservations
  set estado = 'confirmada', hold_expira_en = null, pitch_membership_id = m.id, is_free_match = p_gratis,
      anticipo_monto = 0, precio_total = case when p_gratis then 0 else precio_total end
  where id = v.id returning * into v;
  return v;
end $$;

-- Aparta y confirma en una sola transacción: si algo falla, no queda nada a medias.
create or replace function private.reservar_con_membresia(p_pitch uuid, p_inicio timestamptz, p_fin timestamptz, p_gratis boolean) returns public.reservations
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Inicia sesión' using errcode = '42501';
  end if;
  insert into public.reservations (pitch_id, jugador_id, start_time, end_time) values (p_pitch, auth.uid(), p_inicio, p_fin) returning id into v_id;
  return private.usar_membresia(v_id, p_gratis);
end $$;

-- ── Tokens y no-show ────────────────────────────────────────────────────────

create or replace function private.membresia_por_reserva() returns trigger
language plpgsql security definer set search_path = '' as $$
declare m public.pitch_memberships;
begin
  perform set_config('cancha.reserva', new.id::text, true);
  -- Llegó: un token, salvo en el partido gratis.
  if old.check_in_en is null and new.check_in_en is not null then
    if not new.is_free_match then
      update public.pitch_memberships set tokens = tokens + 1
      where pitch_id = new.pitch_id and jugador_id = new.jugador_id and estado = 'activa' and expires_at > now();
    end if;

  -- No llegó: el "estado = 'activa'" hace que una segunda falta simultánea no encuentre nada que quitar.
  elsif old.estado = 'confirmada' and new.estado = 'no_llego' then
    update public.pitch_memberships
    set estado = 'revocada', revoked_at = now(), revoked_by = new.id, tokens_before = tokens, tokens = 0,
        racha_before = (select racha from public.profiles where id = new.jugador_id)
    where pitch_id = new.pitch_id and jugador_id = new.jugador_id and estado = 'activa' and revoke_on_no_show
      and expires_at > now() and starts_at <= new.start_time
    returning * into m;
    if m.id is not null then
      update public.profiles set racha = 0 where id = new.jugador_id;
      -- Lo que tenía apartado sin anticipo gracias a ella se suelta.
      update public.reservations set estado = 'cancelada', hold_expira_en = null
      where pitch_id = new.pitch_id and jugador_id = new.jugador_id and estado = 'hold_5m' and anticipo_monto = 0;
    end if;

  -- La falta era un error: vuelve como estaba, salvo que ya haya comprado otra.
  elsif old.estado = 'no_llego' and new.estado = 'confirmada' then
    update public.pitch_memberships p
    set estado = 'activa', revoked_at = null, revoked_by = null, tokens = p.tokens_before
    where p.revoked_by = new.id and p.estado = 'revocada'
      and not exists (select 1 from public.pitch_memberships o where o.pitch_id = p.pitch_id and o.jugador_id = p.jugador_id and o.estado = 'activa')
    returning * into m;
    if m.id is not null then
      update public.profiles set racha = greatest(racha, coalesce(m.racha_before, 0)) where id = new.jugador_id;
    end if;

  -- Cancelar un partido gratis devuelve los tokens.
  elsif old.estado = 'confirmada' and new.estado = 'cancelada' and new.is_free_match then
    update public.pitch_memberships set tokens = tokens + tokens_goal where id = new.pitch_membership_id and estado = 'activa';
  end if;
  perform set_config('cancha.reserva', '', true);
  return null;
end $$;
create or replace trigger membresia_por_reserva after update of estado, check_in_en on public.reservations
  for each row when (new.jugador_id is not null) execute function private.membresia_por_reserva();

-- El canchero perdona la falta sin borrarla: vuelve con 0 tokens.
create or replace function private.reactivar_membresia(p_membresia uuid) returns public.pitch_memberships
language plpgsql security definer set search_path = '' as $$
declare v public.pitch_memberships;
begin
  select * into v from public.pitch_memberships where id = p_membresia for update;
  if v.id is null or not private.gestiona_cancha(v.pitch_id) then
    raise exception 'No administras esta membresía' using errcode = '42501';
  end if;
  if v.estado <> 'revocada' or v.expires_at <= now() then
    raise exception 'Esta membresía no se puede reactivar' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.pitch_memberships where pitch_id = v.pitch_id and jugador_id = v.jugador_id and estado = 'activa') then
    raise exception 'Ya tiene otra membresía activa' using errcode = 'P0001';
  end if;
  update public.pitch_memberships set estado = 'activa', revoked_at = null, revoked_by = null where id = v.id returning * into v;
  return v;
end $$;

-- ── Cambiar las condiciones ─────────────────────────────────────────────────

create or replace function private.aplicar_reglas_cancha(p_pitch uuid, p jsonb) returns void
language sql security definer set search_path = '' as $$
  update public.pitches set
    membership_as_deposit_enabled = coalesce((p ->> 'membership_as_deposit_enabled')::boolean, membership_as_deposit_enabled),
    require_deposit_for_non_members = coalesce((p ->> 'require_deposit_for_non_members')::boolean, require_deposit_for_non_members),
    membership_price = coalesce((p ->> 'membership_price')::numeric, membership_price),
    membership_duration_days = coalesce((p ->> 'membership_duration_days')::smallint, membership_duration_days),
    allow_deposit_fallback = coalesce((p ->> 'allow_deposit_fallback')::boolean, allow_deposit_fallback),
    tokens_for_free_match = coalesce((p ->> 'tokens_for_free_match')::smallint, tokens_for_free_match),
    revoke_on_no_show = coalesce((p ->> 'revoke_on_no_show')::boolean, revoke_on_no_show)
  where id = p_pitch
$$;

create or replace function private.problema_reglas(p jsonb) returns text
language plpgsql immutable set search_path = '' as $$
declare e record;
begin
  if jsonb_typeof(p) is distinct from 'object' or p = '{}' then
    return 'No hay ningún cambio que guardar';
  end if;
  for e in select key, value, jsonb_typeof(value) as tipo from jsonb_each(p) loop
    if e.key in ('membership_as_deposit_enabled', 'require_deposit_for_non_members', 'allow_deposit_fallback', 'revoke_on_no_show') then
      if e.tipo <> 'boolean' then return 'Elige sí o no'; end if;
    elsif e.key in ('membership_price', 'membership_duration_days', 'tokens_for_free_match') then
      if e.tipo <> 'number' then return 'Usa un número'; end if;
      if (e.key = 'membership_price' and e.value::numeric not between 1 and 5000)
         or (e.key = 'membership_duration_days' and (e.value::numeric not between 1 and 1095 or e.value::numeric % 1 <> 0))
         or (e.key = 'tokens_for_free_match' and (e.value::numeric not between 2 and 20 or e.value::numeric % 1 <> 0)) then
        return 'Ese número está fuera de los límites';
      end if;
    else
      return format('%s no se puede cambiar aquí', e.key);
    end if;
  end loop;
  return null;
end $$;

-- El canchero cambia la suya y queda en audit_logs. Un admin abre una votación.
-- Devuelve vacío si ya se aplicó, o el id de la solicitud.
create or replace function private.configurar_membresia(p_pitch uuid, p_reglas jsonb, p_motivo text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_problema text := private.problema_reglas(p_reglas);
  v_pitch public.pitches;
  v_id uuid;
begin
  select * into v_pitch from public.pitches where id = p_pitch for update;
  if v_pitch.id is null or not private.gestiona_cancha(p_pitch) then
    raise exception 'No administras esta cancha' using errcode = '42501';
  end if;
  if v_problema is not null then
    raise exception '%', v_problema using errcode = '22023';
  end if;
  if to_jsonb(v_pitch) @> p_reglas then
    raise exception 'No hay ningún cambio que guardar' using errcode = 'P0001';
  end if;
  if v_pitch.canchero_id = auth.uid() and not private.es_staff() then
    perform private.aplicar_reglas_cancha(p_pitch, p_reglas);
    return null;
  end if;
  if exists (select 1 from public.admin_change_requests where pitch_id = p_pitch and estado = 'abierta') then
    raise exception 'Ya hay una votación abierta sobre esta cancha' using errcode = 'P0001';
  end if;
  insert into public.admin_change_requests (tipo, pitch_id, new_value, motivo, requested_by)
  values ('cancha', p_pitch, p_reglas, nullif(btrim(p_motivo), ''), auth.uid()) returning id into v_id;
  perform private.votar_solicitud(v_id, true);
  return v_id;
end $$;

-- ── Puertas para la app ─────────────────────────────────────────────────────

create or replace function public.configurar_membresia(p_pitch uuid, p_reglas jsonb, p_motivo text default null) returns uuid
language sql set search_path = '' as $$ select private.configurar_membresia(p_pitch, p_reglas, p_motivo) $$;
create or replace function public.registrar_venta_membresia(p_pitch uuid, p_metodo text) returns jsonb
language sql set search_path = '' as $$ select private.registrar_venta_membresia(p_pitch, p_metodo) $$;
create or replace function public.comprar_membresia(p_pitch uuid, p_metodo text, p_comprobante text default null) returns uuid
language sql set search_path = '' as $$ select private.comprar_membresia(p_pitch, p_metodo, p_comprobante) $$;
create or replace function public.resolver_venta_membresia(p_venta uuid, p_aprobar boolean) returns text
language sql set search_path = '' as $$ select private.resolver_venta_membresia(p_venta, p_aprobar) $$;
create or replace function public.ver_pase_membresia(p_venta uuid) returns jsonb
language sql set search_path = '' as $$ select private.ver_pase(p_venta) $$;
create or replace function public.canjear_membresia(p_pase text) returns public.pitch_memberships
language sql set search_path = '' as $$ select private.canjear_membresia(p_pase) $$;
create or replace function public.usar_membresia(p_reserva uuid, p_gratis boolean default false) returns public.reservations
language sql set search_path = '' as $$ select private.usar_membresia(p_reserva, p_gratis) $$;
create or replace function public.reservar_con_membresia(p_pitch uuid, p_inicio timestamptz, p_fin timestamptz, p_gratis boolean default false) returns public.reservations
language sql set search_path = '' as $$ select private.reservar_con_membresia(p_pitch, p_inicio, p_fin, p_gratis) $$;
create or replace function public.reactivar_membresia(p_membresia uuid) returns public.pitch_memberships
language sql set search_path = '' as $$ select private.reactivar_membresia(p_membresia) $$;

-- ── Permisos ────────────────────────────────────────────────────────────────

revoke all on public.membership_sales, public.pitch_memberships from public, anon, authenticated, service_role;
grant select on public.membership_sales, public.pitch_memberships to authenticated, service_role;

do $$
declare
  f text;
  -- Las que la app puede llamar. Las demás son internas.
  v_puertas text[] := array[
    'configurar_membresia(uuid, jsonb, text)', 'registrar_venta_membresia(uuid, text)', 'comprar_membresia(uuid, text, text)',
    'resolver_venta_membresia(uuid, boolean)', 'canjear_membresia(text)', 'usar_membresia(uuid, boolean)',
    'reservar_con_membresia(uuid, timestamptz, timestamptz, boolean)', 'reactivar_membresia(uuid)'];
begin
  foreach f in array v_puertas loop
    execute format('revoke execute on function private.%s, public.%s from public, anon', f, f);
    execute format('grant execute on function private.%s, public.%s to authenticated', f, f);
  end loop;
end $$;
revoke execute on function private.ver_pase(uuid), public.ver_pase_membresia(uuid) from public, anon;
grant execute on function private.ver_pase(uuid), public.ver_pase_membresia(uuid) to authenticated;
revoke execute on function
  private.meta_inicial(), private.auditar_membresia(), private.firmar_pase(uuid), private.crear_codigo(uuid), private.membresia_activa(uuid, uuid, timestamptz),
  private.nueva_venta(uuid, uuid, text, text), private.reserva_segun_membresia(), private.membresia_por_reserva(),
  private.aplicar_reglas_cancha(uuid, jsonb), private.problema_reglas(jsonb)
from public, anon, authenticated;
-- El aviso del proveedor de tarjetas entra por el servidor.
grant usage on schema private to service_role;
grant execute on function private.resolver_venta_membresia(uuid, boolean), public.resolver_venta_membresia(uuid, boolean) to service_role;

drop policy if exists "ventas de membresía: ver" on public.membership_sales;
create policy "ventas de membresía: ver" on public.membership_sales for select to authenticated
  using (buyer_id = (select auth.uid()) or (select private.es_staff()) or pitch_id in (select private.mis_canchas()));
drop policy if exists "membresías por cancha: ver" on public.pitch_memberships;
create policy "membresías por cancha: ver" on public.pitch_memberships for select to authenticated
  using (jugador_id = (select auth.uid()) or (select private.es_staff()) or pitch_id in (select private.mis_canchas()));

commit;
