-- SOLO PARA DESARROLLO LOCAL (`npx supabase db reset`). Cuentas de prueba con contraseña "cancha123":
--   admin@canchaya.test (PIN 262626)   anfitrion@canchaya.test   jugador@canchaya.test   amigo@canchaya.test
do $$ begin
  if exists (select 1 from auth.users) then raise exception 'La base ya tiene usuarios: este seed es solo para desarrollo local'; end if;
end $$;

insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, phone, phone_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, recovery_token, email_change, email_change_token_new)
select '00000000-0000-0000-0000-000000000000', id::uuid, 'authenticated', 'authenticated', email,
  extensions.crypt('cancha123', extensions.gen_salt('bf')), now(), phone, now(),
  '{"provider":"email","providers":["email"]}', jsonb_build_object('full_name', name), now(), now(), '', '', '', ''
from (values
  ('a0000000-0000-4000-8000-000000000001', 'admin@canchaya.test', '593990000011', 'Alicia Admin'),
  ('a0000000-0000-4000-8000-000000000002', 'anfitrion@canchaya.test', '593990000012', 'Bruno Anfitrión'),
  ('a0000000-0000-4000-8000-000000000003', 'jugador@canchaya.test', '593990000013', 'Carla Jugadora'),
  ('a0000000-0000-4000-8000-000000000004', 'amigo@canchaya.test', '593990000014', 'Diego Amigo'),
  ('a0000000-0000-4000-8000-000000000005', 'padel@canchaya.test', '593990000015', 'Elena Pádel')
) u (id, email, phone, name);
insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
select gen_random_uuid(), id, id::text, 'email', jsonb_build_object('sub', id, 'email', email), now(), now(), now() from auth.users;

update public.profiles set username = split_part((select email from auth.users u where u.id = profiles.id), '@', 1);
update public.profiles set role = 'admin' where username = 'admin';
-- Diego (amigo) no la ha hecho: con su cuenta se ve la bienvenida de Flash.
update public.profiles set sports = '{football}', onboarding_completed = true where username <> 'amigo';
update public.profiles set role = 'owner' where username in ('anfitrion', 'padel');
update public.profiles set membership_active = true, membership_expires_at = now() + interval '30 days', chatbot_addon_active = true where username = 'anfitrion';

-- Permite probar el panel sin lector biométrico. En la nube esta bandera es false.
update private.security_flags set allow_simulated_biometrics = true;
insert into private.admin_pins (user_id, pin_hash) values ('a0000000-0000-4000-8000-000000000001', extensions.crypt('262626', extensions.gen_salt('bf', 11)));

insert into public.fields (id, owner_id, name, description, location, city, lat, lng, sport, surface_type, price_per_hour, advance_percentage_override, social_links_json, status) values
  ('f0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000002', 'La Bombonera Sintética', 'Fútbol 7 con luces LED, camerinos y parqueadero.', 'Av. de los Shyris N35-120', 'Quito', -0.1807, -78.4806, 'football', 'synthetic', 40, 30, '{"instagram":"https://instagram.com/labombonera.test"}', 'active'),
  ('f0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000005', 'Pádel Norte', 'Dos pistas techadas.', 'Av. 6 de Diciembre N47-10', 'Quito', -0.1500, -78.4700, 'padel', 'synthetic', 25, null, '{"facebook":"https://facebook.com/padelnorte.test","website":"https://padelnorte.test"}', 'active');
insert into public.field_verifications (field_id, evidence_url, document_path, reviewed_at) select id, 'https://maps.google.com/?q=' || lat || ',' || lng, 'seed/documento.pdf', now() from public.fields;
insert into public.field_payment_info select id, 'Banco de Prueba, ahorros 0000000001, a nombre de ' || name from public.fields;
insert into public.field_hours select f.id, d, '07:00', '23:00' from public.fields f, generate_series(0, 6) d;
insert into public.field_rewards (field_id, name, kind, token_cost) values
  ('f0000000-0000-4000-8000-000000000001', 'Agua para el equipo', 'drink', 20), ('f0000000-0000-4000-8000-000000000001', 'Alquiler de petos', 'gear', 35);

-- Carla lleva 9 partidos: el próximo le da la cancha gratis.
insert into public.bookings (field_id, player_id, booking_date, start_time, end_time, total_price, advance_percentage, advance_due, advance_paid, status)
select 'f0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000003', (private.local_now()::date - 7 * g), '19:00', '20:00', 40, 30, 12, 12, 'confirmed' from generate_series(1, 9) g;
do $$ declare r record; begin
  for r in select id from public.bookings order by booking_date loop update public.bookings set status = 'completed' where id = r.id; end loop;
end $$;
update public.notifications set read_at = now();
insert into public.friendships (requester_id, addressee_id, status) values ('a0000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000004', 'accepted');
