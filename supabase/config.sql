-- ============================================================================
-- Cancha PWA · Configuración de la app
-- Ejecutar después de schema.sql y rls.sql. Se puede volver a ejecutar completo.
-- Si vuelves a ejecutar rls.sql, ejecuta otra vez este archivo: aquel retira
-- los permisos de las funciones internas.
--
-- La app cambia valores con cambiar_config():
--   · Valor normal: un admin o el creador lo cambia al momento.
--   · Valor crítico (is_critical): se abre una solicitud y se aplica sola al
--     tener mayoría, con al menos 2 votos a favor. Proponer cuenta como voto.
--
-- Las claves y la marca is_critical solo se crean o cambian desde el editor SQL:
--   insert into public.app_config (key, category, value, is_critical)
--   values ('mi_clave', 'reglas', '15', true);
-- No guardes aquí contraseñas, PIN ni llaves de otros servicios.
-- ============================================================================
begin;

-- ── Tablas ──────────────────────────────────────────────────────────────────

create table if not exists public.app_config (
  key text primary key check (key ~ '^[a-z0-9_.]{2,60}$'),
  category text not null check (category in ('marca', 'precios', 'reglas', 'flash', 'roles', 'seguridad')),
  value jsonb not null,
  -- Exige consenso de varios admins.
  is_critical boolean not null default false,
  updated_by uuid references public.profiles (id),
  updated_at timestamptz not null default now()
);

create table if not exists public.app_config_requests (
  id uuid primary key default gen_random_uuid(),
  config_key text not null references public.app_config (key),
  new_value jsonb not null,
  motivo text check (char_length(motivo) <= 300),
  estado text not null default 'abierta' check (estado in ('abierta', 'aprobada', 'rechazada', 'cancelada')),
  requested_by uuid not null references public.profiles (id),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  check ((estado = 'abierta') = (resolved_at is null))
);
-- Una sola votación abierta por valor.
create unique index if not exists app_config_requests_una_abierta on public.app_config_requests (config_key) where estado = 'abierta';

-- La llave primaria impide votar dos veces.
create table if not exists public.app_config_votes (
  request_id uuid not null references public.app_config_requests (id),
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
  change_request_id uuid references public.app_config_requests (id),
  -- Vacío si se hizo desde el servidor o el editor SQL.
  changed_by uuid references public.profiles (id),
  changed_at timestamptz not null default now()
);
create index if not exists app_config_history_key_idx on public.app_config_history (config_key, changed_at desc);

alter table public.app_config enable row level security;
alter table public.app_config_requests enable row level security;
alter table public.app_config_votes enable row level security;
alter table public.app_config_history enable row level security;

-- ── Historial automático e inmutable ────────────────────────────────────────

create or replace function private.firmar_config() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.updated_by := auth.uid();
  new.updated_at := now();
  return new;
end $$;

create or replace function private.guardar_historial_config() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.app_config_history (config_key, old_value, new_value, change_request_id, changed_by)
  values (
    new.key, case when tg_op = 'UPDATE' then old.value end, new.value,
    nullif(current_setting('cancha.solicitud_config', true), '')::uuid, auth.uid()
  );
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
create or replace trigger auditar after insert or update or delete on public.app_config_requests
  for each row execute function private.auditar();

-- ── Cambiar, votar y cancelar ───────────────────────────────────────────────

create or replace function private.votar_config(p_solicitud uuid, p_a_favor boolean) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v public.app_config_requests;
  v_total int;
  v_si int;
  v_no int;
  v_faltan int;
begin
  if not private.es_staff() then
    raise exception 'Solo votan los admins y el creador' using errcode = '42501';
  end if;
  -- El candado pone en fila los votos simultáneos.
  select * into v from public.app_config_requests where id = p_solicitud for update;
  if v.id is null or v.estado <> 'abierta' then
    raise exception 'Esta solicitud ya no está abierta' using errcode = 'P0001';
  end if;
  insert into public.app_config_votes (request_id, admin_id, a_favor) values (v.id, auth.uid(), p_a_favor)
  on conflict do nothing;
  if not found then
    raise exception 'Ya votaste esta solicitud' using errcode = 'P0001';
  end if;

  -- Cuentan los votos de quienes siguen siendo admin o creador.
  select count(*), count(*) filter (where x.a_favor), count(*) filter (where not x.a_favor)
  into v_total, v_si, v_no
  from public.profiles p left join public.app_config_votes x on x.admin_id = p.id and x.request_id = v.id
  where p.rol in ('admin', 'creador');
  v_faltan := greatest(2, v_total / 2 + 1);

  if v_si >= v_faltan then
    v.estado := 'aprobada';
    perform set_config('cancha.solicitud_config', v.id::text, true);
    update public.app_config set value = v.new_value where key = v.config_key;
    perform set_config('cancha.solicitud_config', '', true);
  elsif v_no > 0 and v_no > v_total - v_faltan then
    v.estado := 'rechazada';
  end if;
  if v.estado <> 'abierta' then
    update public.app_config_requests set estado = v.estado, resolved_at = now() where id = v.id;
  end if;
  return v.estado;
end $$;

-- Devuelve vacío si el cambio ya se aplicó, o el id de la solicitud si hay que votarlo.
create or replace function private.cambiar_config(p_key text, p_value jsonb, p_motivo text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v public.app_config;
  v_id uuid;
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
  if not v.is_critical then
    update public.app_config set value = p_value where key = p_key;
    return null;
  end if;

  if exists (select 1 from public.app_config_requests where config_key = p_key and estado = 'abierta') then
    raise exception 'Ya hay una votación abierta para esta configuración' using errcode = 'P0001';
  end if;
  insert into public.app_config_requests (config_key, new_value, motivo, requested_by)
  values (p_key, p_value, nullif(btrim(p_motivo), ''), auth.uid()) returning id into v_id;
  perform private.votar_config(v_id, true);
  return v_id;
end $$;

-- Evita que una votación sin salida bloquee el valor (por ejemplo, si un admin deja el cargo).
create or replace function private.cancelar_config(p_solicitud uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.app_config_requests set estado = 'cancelada', resolved_at = now()
  where id = p_solicitud and estado = 'abierta' and private.es_staff()
    and (requested_by = auth.uid() or private.mi_rol() = 'creador');
  if not found then
    raise exception 'No puedes cancelar esta solicitud' using errcode = '42501';
  end if;
end $$;

create or replace function public.cambiar_config(p_key text, p_value jsonb, p_motivo text default null) returns uuid
language sql set search_path = '' as $$ select private.cambiar_config(p_key, p_value, p_motivo) $$;
create or replace function public.votar_config(p_solicitud uuid, p_a_favor boolean) returns text
language sql set search_path = '' as $$ select private.votar_config(p_solicitud, p_a_favor) $$;
create or replace function public.cancelar_config(p_solicitud uuid) returns void
language sql set search_path = '' as $$ select private.cancelar_config(p_solicitud) $$;

-- ── Permisos ────────────────────────────────────────────────────────────────
-- La app solo lee las tablas. Escribe únicamente con las tres funciones, así
-- nadie se salta la votación ni toca el historial.

revoke all on public.app_config, public.app_config_requests, public.app_config_votes, public.app_config_history
from public, anon, authenticated, service_role;
grant select on public.app_config, public.app_config_requests, public.app_config_votes, public.app_config_history
to authenticated, service_role;
grant insert, update on public.app_config to service_role;

revoke execute on function
  private.firmar_config(), private.guardar_historial_config(), private.impedir_cambios_config(),
  private.cambiar_config(text, jsonb, text), private.votar_config(uuid, boolean), private.cancelar_config(uuid),
  public.cambiar_config(text, jsonb, text), public.votar_config(uuid, boolean), public.cancelar_config(uuid)
from public, anon;
grant execute on function
  private.cambiar_config(text, jsonb, text), private.votar_config(uuid, boolean), private.cancelar_config(uuid),
  public.cambiar_config(text, jsonb, text), public.votar_config(uuid, boolean), public.cancelar_config(uuid)
to authenticated;

-- ── Políticas ───────────────────────────────────────────────────────────────

drop policy if exists "config: ver" on public.app_config;
create policy "config: ver" on public.app_config for select to authenticated
  using (category in ('marca', 'precios', 'reglas') or (select private.es_staff()));
drop policy if exists "solicitudes de config: ver" on public.app_config_requests;
create policy "solicitudes de config: ver" on public.app_config_requests for select to authenticated
  using ((select private.es_staff()));
drop policy if exists "votos de config: ver" on public.app_config_votes;
create policy "votos de config: ver" on public.app_config_votes for select to authenticated
  using ((select private.es_staff()));
drop policy if exists "historial de config: ver" on public.app_config_history;
create policy "historial de config: ver" on public.app_config_history for select to authenticated
  using ((select private.es_staff()));

commit;
