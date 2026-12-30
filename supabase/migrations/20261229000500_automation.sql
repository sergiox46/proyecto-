-- Tareas programadas, chatbot de recordatorios, métricas, archivos y tiempo real.
create extension if not exists pg_cron;

create function private.tick()
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.release_expired_holds();
  update public.bookings set status = 'cancelled', cancel_reason = 'El anticipo no se confirmó antes del partido'
  where status = 'pending_advance' and booking_date + start_time < private.local_now();
  -- Dos horas de margen para que el anfitrión cancele si nadie llegó.
  update public.bookings set status = 'completed' where status = 'confirmed' and booking_date + end_time < private.local_now() - interval '2 hours';
  -- Renovar es decisión del anfitrión: al vencer solo se apaga.
  update public.profiles set membership_active = false, chatbot_addon_active = false where membership_active and membership_expires_at < now();
  update public.admin_change_requests set status = 'cancelled' where status = 'pending' and expires_at < now();
end;
$$;

-- Clientes frecuentes (2+ partidos) sin reservar hace N días. Un solo recordatorio por ausencia.
create table private.chatbot_reminders (
  field_id uuid not null references public.fields (id) on delete cascade,
  player_id uuid not null references public.profiles (id) on delete cascade,
  sent_at timestamptz not null default now(),
  primary key (field_id, player_id)
);
create function private.run_chatbot()
returns integer language plpgsql security definer set search_path = '' as $$
declare
  t record;
  cid uuid;
  msg text;
  sent integer := 0;
begin
  if not (select chatbot_enabled from public.app_features_config where id = 1) then return 0; end if;
  for t in
    select f.id as field_id, f.name as field_name, f.chatbot_message, p.id as player_id, coalesce(split_part(p.full_name, ' ', 1), p.username, 'crack') as player_name,
      private.local_now()::date - max(b.booking_date) as days
    from public.fields f
    join public.profiles o on o.id = f.owner_id and o.chatbot_addon_active
    join public.bookings b on b.field_id = f.id and b.status = 'completed'
    join public.profiles p on p.id = b.player_id and p.allow_reminders
    where f.status = 'active' and f.chatbot_enabled and private.is_member(o.id)
      and not exists (select 1 from public.bookings n where n.field_id = f.id and n.player_id = p.id and n.status in ('pending_advance', 'confirmed'))
    group by f.id, p.id
    having count(*) >= 2 and private.local_now()::date - max(b.booking_date) > f.chatbot_inactive_days
      and private.local_now()::date - max(b.booking_date) <= 60
      and not exists (select 1 from private.chatbot_reminders r where r.field_id = f.id and r.player_id = p.id and r.sent_at::date > max(b.booking_date))
  loop
    msg := replace(replace(replace(t.chatbot_message, '{nombre}', t.player_name), '{dias}', t.days::text), '{cancha}', t.field_name);
    cid := private.field_chat(t.field_id, t.player_id);
    insert into public.messages (conversation_id, sender_id, is_bot, body) values (cid, null, true, left(msg, 2000));
    update public.conversations set last_message_at = now() where id = cid;
    perform private.notify(t.player_id, 'reminder', t.field_name, left(msg, 300), '/cancha/' || t.field_id);
    insert into private.chatbot_reminders (field_id, player_id) values (t.field_id, t.player_id)
    on conflict (field_id, player_id) do update set sent_at = now();
    sent := sent + 1;
  end loop;
  return sent;
end;
$$;

-- Aviso sutil: ayer no entró y hoy es su último día de gracia.
create function private.warn_streaks()
returns void language sql security definer set search_path = '' as $$
  select private.notify(s.user_id, 'streak_risk', c.streak_mascot_name || ' se está apagando', 'Entra hoy para no perder tu racha de ' || s.current || ' días.', '/')
  from public.daily_streaks s cross join public.app_features_config c
  where c.streak_enabled and s.current >= 2 and private.local_now()::date - s.last_active = 1 + c.streak_grace_days;
$$;

select cron.schedule('canchaya-tick', '*/5 * * * *', 'select private.tick()');
select cron.schedule('canchaya-chatbot', '0 15 * * *', 'select private.run_chatbot()'); -- 10:00 en Ecuador
select cron.schedule('canchaya-streaks', '0 16 * * *', 'select private.warn_streaks()');

-- ---------------------------------------------------------------------------
-- Métricas
-- ---------------------------------------------------------------------------
create function public.admin_metrics()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return jsonb_build_object(
    'users', (select count(*) from public.profiles),
    'members', (select count(*) from public.profiles where private.is_member(id)),
    'fields_active', (select count(*) from public.fields where status = 'active'),
    'fields_pending', (select count(*) from public.fields where status = 'pending_verification'),
    'bookings_total', (select count(*) from public.bookings),
    'bookings_completed', (select count(*) from public.bookings where status = 'completed'),
    'advances_total', (select coalesce(sum(advance_paid), 0) from public.bookings where status in ('confirmed', 'completed')),
    'advances_by_month', (select coalesce(jsonb_agg(jsonb_build_object('month', to_char(m, 'YYYY-MM'), 'amount', coalesce(a.total, 0)) order by m), '[]')
      from generate_series(date_trunc('month', private.local_now()) - interval '5 months', date_trunc('month', private.local_now()), interval '1 month') m
      left join lateral (select sum(advance_paid) total from public.bookings
        where status in ('confirmed', 'completed') and booking_date >= m::date and booking_date < (m + interval '1 month')::date) a on true),
    'top_fields', (select coalesce(jsonb_agg(x order by x.bookings desc), '[]') from (
      select f.id, f.name, count(*) as bookings, sum(b.advance_paid) as advances from public.bookings b join public.fields f on f.id = b.field_id
      where b.status in ('confirmed', 'completed') group by f.id order by count(*) desc limit 5) x));
end;
$$;
create function public.field_metrics(p_field uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.manages_field(p_field) then raise exception 'No autorizado' using errcode = '42501'; end if;
  return (select jsonb_build_object('month_bookings', count(*), 'month_total', coalesce(sum(total_price), 0), 'month_advances', coalesce(sum(advance_paid), 0))
    from public.bookings where field_id = p_field and status in ('confirmed', 'completed') and booking_date >= date_trunc('month', private.local_now())::date
      and booking_date < (date_trunc('month', private.local_now()) + interval '1 month')::date);
end;
$$;
grant execute on function public.admin_metrics(), public.field_metrics(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Archivos. Solo imágenes rasterizadas (SVG puede llevar scripts) y PDF en documentos.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('public-media', 'public-media', true, 5242880, array['image/jpeg', 'image/png', 'image/webp']),
  ('payment-proofs', 'payment-proofs', false, 5242880, array['image/jpeg', 'image/png', 'image/webp']),
  ('chat-images', 'chat-images', false, 5242880, array['image/jpeg', 'image/png', 'image/webp']),
  ('field-docs', 'field-docs', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);

create function private.try_uuid(value text)
returns uuid language sql immutable set search_path = '' as $$
  select case when value ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then value::uuid end;
$$;
-- Rutas: public-media/{usuario}/..., field-docs/{usuario}/..., payment-proofs/{reserva}/{usuario}/..., chat-images/{conversación}/{usuario}/...
create function private.can_upload(p_bucket text, p_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select case
    when p_bucket in ('public-media', 'field-docs') then split_part(p_name, '/', 1) = auth.uid()::text
    when p_bucket = 'payment-proofs' then split_part(p_name, '/', 2) = auth.uid()::text and exists (
      select 1 from public.bookings where id = private.try_uuid(split_part(p_name, '/', 1)) and player_id = auth.uid() and status = 'pending_advance')
    when p_bucket = 'chat-images' then split_part(p_name, '/', 2) = auth.uid()::text and private.in_conversation(private.try_uuid(split_part(p_name, '/', 1)))
    else false end;
$$;
create function private.can_read_file(p_bucket text, p_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select case
    when p_bucket = 'public-media' then split_part(p_name, '/', 1) = auth.uid()::text
    when p_bucket = 'field-docs' then split_part(p_name, '/', 1) = auth.uid()::text or private.admin_unlocked()
    when p_bucket = 'payment-proofs' then exists (
      select 1 from public.bookings b where b.id = private.try_uuid(split_part(p_name, '/', 1))
        and (b.player_id = auth.uid() or private.manages_field(b.field_id) or private.admin_unlocked()))
    when p_bucket = 'chat-images' then private.in_conversation(private.try_uuid(split_part(p_name, '/', 1)))
    else false end;
$$;
grant execute on function private.can_upload(text, text), private.can_read_file(text, text) to authenticated;
create policy "Subir archivos propios" on storage.objects for insert to authenticated with check (private.can_upload(bucket_id, name));
create policy "Leer archivos permitidos" on storage.objects for select to authenticated using (private.can_read_file(bucket_id, name));

-- Tiempo real: Realtime aplica las políticas SELECT de cada tabla a cada suscriptor.
alter publication supabase_realtime add table public.messages, public.notifications, public.conversation_members;
