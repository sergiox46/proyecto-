-- Datos de ejemplo que se suman a supabase/seed.sql para que cada pantalla tenga algo que probar.
update public.profiles set max_fields = 3 where username = 'padel';
insert into public.fields (id, owner_id, name, description, location, city, lat, lng, sport, surface_type, price_per_hour, advance_percentage_override, status) values
  ('f0000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000005', 'Coliseo Los Andes', 'Básquet y vóley bajo techo.', 'Av. Amazonas N21-60', 'Quito', -0.2050, -78.4950, 'basketball', 'wood', 30, 50, 'active'),
  ('f0000000-0000-4000-8000-000000000004', 'a0000000-0000-4000-8000-000000000005', 'Arcilla Club Cumbayá', 'Tenis en arcilla, al aire libre.', 'Vía Interoceánica km 12', 'Cumbayá', -0.2000, -78.4300, 'tennis', 'clay', 18, null, 'pending_verification');
insert into public.field_verifications (field_id, evidence_url, document_path)
select id, 'https://maps.google.com/?q=' || lat || ',' || lng, 'seed/documento.pdf' from public.fields f
where not exists (select 1 from public.field_verifications v where v.field_id = f.id);
insert into public.field_payment_info select id, 'Banco de Prueba, ahorros 0000000001, a nombre de ' || name from public.fields f
where not exists (select 1 from public.field_payment_info i where i.field_id = f.id);
insert into public.field_hours select f.id, d, '07:00', '23:00' from public.fields f, generate_series(0, 6) d
where not exists (select 1 from public.field_hours h where h.field_id = f.id);
insert into public.bookings (field_id, player_id, booking_date, start_time, end_time, total_price, advance_percentage, advance_due, advance_paid, status) values
  ('f0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000004', private.local_now()::date + 1, '20:00', '21:00', 40, 30, 12, 12, 'confirmed');
update public.notifications set read_at = now();

-- Tiempo real: la página escucha estos avisos y vuelve a leer la fila con los permisos de quien está conectado.
create function private.demo_notify() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform pg_notify('demo_changes', jsonb_build_object('table', tg_table_name, 'event', tg_op, 'id', to_jsonb(new) ->> 'id')::text);
  return new;
end;
$$;
create trigger demo_messages after insert on public.messages for each row execute function private.demo_notify();
create trigger demo_notifications after insert on public.notifications for each row execute function private.demo_notify();
create trigger demo_members after update on public.conversation_members for each row execute function private.demo_notify();
