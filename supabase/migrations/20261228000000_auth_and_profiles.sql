-- Fase 1: roles, perfiles, configuración global y verificación de contacto.
--
-- Principio: el navegador nunca decide quién es admin, qué está verificado ni cuánta XP tiene.
--   * Los clientes solo pueden escribir full_name y avatar_url (GRANT por columna + RLS).
--   * email_verified y phone_verified se copian de auth.users mediante triggers.
--   * Rol y membresía cambian solo con funciones que comprueban que quien llama es admin.

create type public.user_role as enum ('admin', 'owner', 'player');

-- Esquema no expuesto por la API REST: helpers para políticas y triggers.
create schema private;
revoke all on schema private from public;
grant usage on schema private to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Tablas
-- ---------------------------------------------------------------------------
create table public.profiles (
  id                    uuid primary key references auth.users (id) on delete cascade,
  full_name             text check (char_length(btrim(full_name)) between 1 and 80),
  avatar_url            text check (avatar_url ~ '^https://' and char_length(avatar_url) <= 2048),
  role                  public.user_role not null default 'player',
  phone                 text,
  phone_verified        boolean not null default false,
  email_verified        boolean not null default false,
  level                 integer not null default 1 check (level >= 1),
  xp_points             integer not null default 0 check (xp_points >= 0),
  matches_played        integer not null default 0 check (matches_played >= 0),
  streak_count          integer not null default 0 check (streak_count >= 0),
  membership_active     boolean not null default false,
  membership_expires_at timestamptz,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  constraint active_membership_has_expiry
    check (not membership_active or membership_expires_at is not null)
);
comment on column public.profiles.phone is 'E.164. Copiado de auth.users; dato privado.';
comment on column public.profiles.phone_verified is 'Copiado de auth.users.phone_confirmed_at. No editable por clientes.';
comment on column public.profiles.email_verified is 'Copiado de auth.users.email_confirmed_at. No editable por clientes.';

-- Una sola fila, garantizada por la clave primaria y el check.
create table public.platform_settings (
  id                         smallint primary key default 1 check (id = 1),
  membership_price_usd       numeric(10, 2) not null default 20 check (membership_price_usd >= 0),
  membership_duration_days   integer not null default 30 check (membership_duration_days between 1 and 3650),
  default_advance_percentage numeric(5, 2) not null default 50 check (default_advance_percentage between 0 and 100),
  global_banners_enabled     boolean not null default true,
  updated_at                 timestamptz not null default now()
);
insert into public.platform_settings default values;

-- ---------------------------------------------------------------------------
-- Helpers para RLS. SECURITY DEFINER evita la recursión de políticas sobre profiles.
-- ---------------------------------------------------------------------------
create function private.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles where id = (select auth.uid()) and role = 'admin'
  );
$$;

-- Úsala en las políticas INSERT de reservas y equipos (Fase 2):
--   with check (player_id = (select auth.uid()) and (select private.is_verified()))
create function private.is_verified()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and email_verified and phone_verified
  );
$$;

create function private.touch_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- auth.users guarda el teléfono sin "+".
create function private.e164(raw text)
returns text language sql immutable set search_path = '' as $$
  select '+' || nullif(ltrim(raw, '+'), '');
$$;

-- ---------------------------------------------------------------------------
-- Sincronización con auth.users
-- ---------------------------------------------------------------------------
create function private.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  meta   jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  avatar text  := coalesce(meta ->> 'avatar_url', meta ->> 'picture');
begin
  -- raw_user_meta_data lo controla el usuario: solo sirve para datos cosméticos, nunca para el rol.
  insert into public.profiles (id, full_name, avatar_url, phone, phone_verified, email_verified)
  values (
    new.id,
    nullif(btrim(left(btrim(coalesce(meta ->> 'full_name', meta ->> 'name')), 80)), ''),
    case when avatar ~ '^https://' and char_length(avatar) <= 2048 then avatar end,
    private.e164(new.phone),
    new.phone_confirmed_at is not null,
    new.email_confirmed_at is not null
  );
  return new;
end;
$$;

create function private.sync_contact()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles
  set phone          = private.e164(new.phone),
      phone_verified = new.phone_confirmed_at is not null and nullif(new.phone, '') is not null,
      email_verified = new.email_confirmed_at is not null and nullif(new.email, '') is not null
  where id = new.id;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

create trigger on_auth_user_contact_changed
  after update of email, phone, email_confirmed_at, phone_confirmed_at on auth.users
  for each row execute function private.sync_contact();

create trigger profiles_touch before update on public.profiles
  for each row execute function private.touch_updated_at();
create trigger platform_settings_touch before update on public.platform_settings
  for each row execute function private.touch_updated_at();

-- Usuarios que ya existían antes de esta migración.
insert into public.profiles (id, phone, phone_verified, email_verified)
select id, private.e164(phone), phone_confirmed_at is not null, email_confirmed_at is not null
from auth.users
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- Operaciones de administración
-- ---------------------------------------------------------------------------
create function public.admin_set_role(target_user uuid, new_role public.user_role)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then
    raise exception 'Solo un admin puede cambiar roles' using errcode = '42501';
  end if;
  -- Evita que la plataforma se quede sin admin por accidente.
  if target_user = auth.uid() then
    raise exception 'No puedes cambiar tu propio rol' using errcode = '42501';
  end if;
  update public.profiles set role = new_role where id = target_user;
  if not found then
    raise exception 'El usuario no existe' using errcode = 'P0002';
  end if;
end;
$$;

-- Activa o renueva según platform_settings.membership_duration_days, o cancela.
create function public.admin_set_membership(target_user uuid, active boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then
    raise exception 'Solo un admin puede cambiar membresías' using errcode = '42501';
  end if;
  update public.profiles p
  set membership_active = active,
      membership_expires_at = case
        when active then
          greatest(now(), case when p.membership_active then p.membership_expires_at end)
          + make_interval(days => (select s.membership_duration_days from public.platform_settings s))
        else now()
      end
  where p.id = target_user;
  if not found then
    raise exception 'El usuario no existe' using errcode = 'P0002';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Permisos: se retira todo lo que Supabase concede por defecto y se añade lo mínimo.
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.platform_settings enable row level security;

revoke all on public.profiles, public.platform_settings from public, anon, authenticated;
grant select on public.profiles to authenticated;
grant update (full_name, avatar_url) on public.profiles to authenticated;
grant select on public.platform_settings to anon, authenticated;
grant update (membership_price_usd, membership_duration_days, default_advance_percentage, global_banners_enabled)
  on public.platform_settings to authenticated;
grant all on public.profiles, public.platform_settings to service_role;

revoke all on all functions in schema private from public, anon, authenticated;
grant execute on function private.is_admin(), private.is_verified() to authenticated, service_role;
revoke all on function public.admin_set_role(uuid, public.user_role) from public, anon;
revoke all on function public.admin_set_membership(uuid, boolean) from public, anon;
grant execute on function public.admin_set_role(uuid, public.user_role) to authenticated;
grant execute on function public.admin_set_membership(uuid, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- Políticas RLS
-- ---------------------------------------------------------------------------
create policy "Leer mi perfil, o todos si soy admin"
  on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select private.is_admin()));

create policy "Editar mi perfil, o cualquiera si soy admin"
  on public.profiles for update to authenticated
  using (id = (select auth.uid()) or (select private.is_admin()))
  with check (id = (select auth.uid()) or (select private.is_admin()));

create policy "La configuración es pública"
  on public.platform_settings for select to anon, authenticated
  using (true);

create policy "Solo admin edita la configuración"
  on public.platform_settings for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));
