-- Bienvenida, colores por nivel, accesorios y mensajes automáticos.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
delete from bookings; delete from fields; delete from auth.users;
create function pg_temp.login(n text) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object('role', 'authenticated', 'sub', '00000000-0000-0000-0000-0000000000' || n,
    'session_id', '10000000-0000-0000-0000-0000000000' || n)::text, true), set_config('role', 'authenticated', true);
$$;
create function pg_temp.uid(n text) returns uuid language sql immutable as $$ select ('00000000-0000-0000-0000-0000000000' || n)::uuid $$;
grant execute on all functions in schema pg_temp to authenticated;
insert into auth.users (id, email, phone, email_confirmed_at, phone_confirmed_at, raw_user_meta_data)
select pg_temp.uid(n), n || '@test.dev', '59399000' || n || '00', now(), now(), jsonb_build_object('full_name', 'User ' || n) from unnest(array['a1', 'b1', 'c1', 'c2']) n;
update profiles set role = 'admin' where id = pg_temp.uid('a1');
select no_plan();

-- Rangos
select is(array(select private.tier_for(x) from unnest(array[1, 4, 5, 9, 10, 19, 20]) x), array['bronze', 'bronze', 'silver', 'silver', 'gold', 'gold', 'legend'], 'cortes de los rangos');
select pg_temp.login('c1');
select is((select accent_color from profiles where id = pg_temp.uid('c1')), 'bronze', 'empieza en Bronce');
select throws_ok($$select set_profile_color('gold')$$, '42501', null, 'no usa un color de más nivel');
select throws_ok($$select set_profile_color('rosa')$$, '22023', null, 'ni uno inventado');
select throws_ok($$update profiles set accent_color = 'legend' where id = auth.uid()$$, '42501', null, 'ni saltándose la función');
select throws_ok($$update profiles set level = 20 where id = auth.uid()$$, '42501', null, 'ni subiéndose el nivel');
reset role;
select private.add_xp(pg_temp.uid('c1'), 1700);
select ok((select level = 5 from profiles where id = pg_temp.uid('c1')), 'llega al nivel 5');
select is((select body from notifications where user_id = pg_temp.uid('c1') and kind = 'level_up'), 'Tus alas ahora son de Plata. Desbloqueaste su color para tu perfil.', 'y se le avisa del color');
select pg_temp.login('c1');
select lives_ok($$select set_profile_color('silver')$$, 'ya usa Plata');
select lives_ok($$select set_profile_color('bronze')$$, 'y puede volver a Bronce');

-- Bienvenida y accesorios
select throws_ok($$select equip_gear('{ball_football}')$$, '42501', null, 'sin elegir el deporte no hay accesorio');
select throws_ok($$select save_player_setup('{}')$$, '22023', null, 'pide un deporte');
select throws_ok($$select save_player_setup('{curling}')$$, '22023', null, 'de la lista');
select throws_ok($$select save_player_setup('{padel}', null, 5)$$, '22023', null, 'valida la edad');
select lives_ok($$select save_player_setup('{football,padel,padel}', '  San Marcos ', 18)$$, 'guarda la bienvenida');
select ok(onboarding_completed and location = 'San Marcos' and age = 18 and cardinality(sports) = 2, 'con datos limpios') from profiles where id = pg_temp.uid('c1');
select lives_ok($$select equip_gear('{ball_football,racket_padel}')$$, 'equipa los de sus deportes');
select throws_ok($$select equip_gear('{trophy}')$$, '42501', null, 'no uno de un logro sin ganar');
select throws_ok($$select equip_gear('{a,b,c,d}')$$, '22023', null, 'hasta 3');
select throws_ok($$update profiles set equipped_gear = '{trophy}' where id = auth.uid()$$, '42501', null, 'ni saltándose la función');
select save_player_setup('{padel}');
select is((select equipped_gear from profiles where id = pg_temp.uid('c1')), '{racket_padel}', 'al quitar un deporte pierde su accesorio');
select pg_temp.login('c2');
select lives_ok($$update profiles set onboarding_completed = true where id = auth.uid()$$, 'puede dejarla para después');
select is((select count(*)::int from profiles where id = pg_temp.uid('c1')), 0, 'nadie ve la edad ni la zona de otro');
select throws_ok($$select age from player_cards$$, '42703', null, 'tampoco en las tarjetas públicas');

-- Mensajes automáticos
select throws_ok($$select private.run_chatbot()$$, '42501', null, 'un usuario no los dispara');
update app_features_config set retention_days = 1;
reset role;
select is((select retention_days from app_features_config), 3, 'un jugador no edita la plantilla global');
insert into fields (owner_id, name, location, city, lat, lng, sport, surface_type, price_per_hour, status)
values (pg_temp.uid('b1'), 'Cancha Uno', 'Av. 1', 'Quito', -0.18, -78.48, 'football', 'synthetic', 40, 'active');
insert into bookings (field_id, player_id, booking_date, start_time, end_time, total_price, advance_percentage, advance_due, advance_paid, status)
select f.id, pg_temp.uid(p), private.local_now()::date - d, '19:00', '20:00', 40, 30, 12, 12, 'confirmed' from fields f, (values ('c1', 3), ('c1', 10), ('c2', 2)) v (p, d);
update bookings set status = 'completed';
delete from notifications;
select is(private.run_chatbot(), 1, 'la global escribe a quien cumple los 3 días');
select is((select body from notifications where kind = 'reminder'), '¡Hey, User! Hace 3 días que no pisas la cancha. ¿Armamos reta hoy en Cancha Uno?', 'con las variables');
select is(private.run_chatbot(), 0, 'una sola vez');
delete from private.chatbot_reminders;
update app_features_config set retention_enabled = false;
select is(private.run_chatbot(), 0, 'apagada no envía');
update app_features_config set retention_enabled = true;
update profiles set allow_reminders = false;
select is(private.run_chatbot(), 0, 'respeta a quien no quiere recordatorios');
update profiles set allow_reminders = true;
update fields set chatbot_enabled = true, chatbot_inactive_days = 5;
select is(private.run_chatbot(), 1, 'sin membresía cuenta la global');
delete from private.chatbot_reminders;
update profiles set membership_active = true, membership_expires_at = now() + interval '9 days' where id = pg_temp.uid('b1');
select is(private.run_chatbot(), 0, 'con membresía manda la plantilla de la cancha, que espera 5 días');
update fields set chatbot_inactive_days = 3, chatbot_message = 'Vuelve, {nombre}';
select is(private.run_chatbot(), 1, 'y al cumplirse escribe la cancha');
select is((select body from messages where is_bot), 'Vuelve, User', 'por su chat');
delete from private.chatbot_reminders;
insert into bookings (field_id, player_id, booking_date, start_time, end_time, total_price, advance_percentage, advance_due, advance_paid, status)
select id, pg_temp.uid('c1'), private.local_now()::date + 2, '19:00', '20:00', 40, 30, 12, 12, 'confirmed' from fields;
select is(private.run_chatbot(), 0, 'con una reserva próxima no molesta');
select throws_ok($$update fields set chatbot_inactive_days = 31$$, '23514', null, 'máximo 30 días');

select * from finish();
rollback;
