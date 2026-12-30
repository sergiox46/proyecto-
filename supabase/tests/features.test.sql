-- Canchas, anticipos, gamificación, social y aislamiento entre cuentas.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
-- Aparta los datos del seed; el rollback final los devuelve.
delete from bookings; delete from fields; delete from auth.users;
update private.security_flags set allow_simulated_biometrics = false;
-- Simula una sesión. passkey = true equivale a haber verificado la biometría ahora mismo.
create function pg_temp.login(n text, passkey boolean default false) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object('role', 'authenticated', 'sub', '00000000-0000-0000-0000-0000000000' || n,
    'session_id', '10000000-0000-0000-0000-0000000000' || n,
    'amr', jsonb_build_array(jsonb_build_object('method', case when passkey then 'passkey' else 'password' end, 'timestamp', extract(epoch from now())::bigint)))::text, true),
    set_config('role', 'authenticated', true);
$$;
create function pg_temp.uid(n text) returns uuid language sql immutable as $$ select ('00000000-0000-0000-0000-0000000000' || n)::uuid $$;
grant execute on all functions in schema pg_temp to authenticated;
insert into auth.users (id, email, phone, email_confirmed_at, phone_confirmed_at, raw_user_meta_data)
select pg_temp.uid(n), n || '@test.dev', '59399000' || n || '00', now(), now(), jsonb_build_object('full_name', 'User ' || n)
from unnest(array['a1', 'a2', 'b1', 'b2', 'c1', 'c2']) n;
update profiles set role = 'admin' where id in (pg_temp.uid('a1'), pg_temp.uid('a2'));
-- b1 y b2: anfitriones. c1 y c2: jugadores. a1: admin.
create function pg_temp.field(n text, pct numeric) returns uuid language sql as $$
  insert into fields (owner_id, name, location, city, lat, lng, sport, surface_type, price_per_hour, advance_percentage_override, status)
  values (pg_temp.uid(n), 'Cancha ' || n, 'Av. Principal 123', 'Quito', -0.18, -78.48, 'football', 'synthetic', 40, pct, 'active') returning id $$;
create temp table t as select pg_temp.field('b1', null) as f1, pg_temp.field('b2', 25) as f2, private.local_now()::date + 1 as d, null::uuid as b, null::uuid as b2, null::uuid as team, null::uuid as chat;
grant select, update on t to authenticated;
insert into field_hours select f, wd, '06:00', '23:00' from t, unnest(array[f1, f2]) f, generate_series(0, 6) wd;
insert into field_payment_info select f1, 'Banco X, cuenta 111' from t union select f2, 'Banco Y, cuenta 222' from t;
select no_plan();

-- Registro de canchas
select pg_temp.login('b1');
select throws_ok($$insert into fields (owner_id, name, location, city, lat, lng, sport, surface_type, price_per_hour, status) values (auth.uid(), 'Falsa', 'Calle 123', 'Quito', 0, 0, 'football', 'synthetic', 1, 'active')$$, '42501', null, 'no se crea una cancha saltándose la verificación');
select throws_ok($$update fields set status = 'active' where owner_id = auth.uid()$$, '42501', null, 'el anfitrión no se aprueba solo');
select throws_ok($$update profiles set max_fields = 9$$, '42501', null, 'ni se amplía el límite');
reset role;
select throws_ok($$select pg_temp.field('b1', null)$$, 'CY001', null, 'segunda cancha bloqueada');
update profiles set max_fields = 2 where id = pg_temp.uid('b1');
select lives_ok($$select pg_temp.field('b1', null)$$, 'con plan multi-cancha sí puede');
delete from fields where id not in (select f1 from t union select f2 from t);

-- Reservas y anticipo
select pg_temp.login('c1');
select throws_ok($$select create_booking(f1, d, '10:00', '11:00') from t$$, '22023', null, 'exige aceptar la política');
select lives_ok($$update t set b = create_booking(f1, d, '10:00', '12:00', null, null, true)$$, 'reserva 2 horas');
select results_eq($$select total_price, advance_percentage, advance_due, status from bookings, t where id = t.b$$, $$values (80.00::numeric(10,2), 50.00::numeric(5,2), 40.00::numeric(10,2), 'pending_advance')$$, 'usa el porcentaje global (50 %)');
select lives_ok($$update t set b2 = create_booking(f2, d, '10:00', '11:00', null, null, true)$$, 'reserva en otra cancha');
select is((select advance_due from bookings, t where id = t.b2), 10::numeric(10,2), 'usa el porcentaje del dueño (25 %)');
select throws_ok($$select create_booking(f1, d, '11:30', '12:30', null, null, true) from t$$, 'CY002', null, 'no se solapan');
select throws_ok($$select create_booking(f1, d, '23:00', '24:00', null, null, true) from t$$, '22023', null, 'respeta el horario');
select throws_ok($$select create_booking(f1, d - 5, '10:00', '11:00', null, null, true) from t$$, '22023', null, 'no reserva en el pasado');
select throws_ok($$update bookings set status = 'confirmed'$$, '42501', null, 'el jugador no se confirma solo');
select throws_ok($$select review_payment_proof(b, true) from t$$, '42501', null, 'ni aprueba su comprobante');
select throws_ok($$select submit_payment_proof(b, b || '/' || auth.uid() || '/no-existe.jpg') from t$$, '22023', null, 'el comprobante tiene que existir');
select is((select count(*)::int from field_payment_info), 2, 've los datos de cobro donde reservó');

-- Aislamiento
select pg_temp.login('c2');
select is((select count(*)::int from bookings), 0, 'otro jugador no ve reservas ajenas');
select is((select count(*)::int from field_payment_info), 0, 'ni datos de cobro');
select is((select count(*)::int from field_busy_slots((select f1 from t), (select d from t))), 1, 'pero sí que el horario está ocupado');
select throws_ok($$select cancel_booking(b) from t$$, '42501', null, 'no cancela reservas ajenas');
select throws_ok($$select phone from player_cards$$, '42703', null, 'las tarjetas públicas no incluyen teléfono');
select pg_temp.login('b2');
select is((select count(*)::int from bookings), 1, 'un anfitrión solo ve las reservas de su cancha');
select throws_ok($$select field_metrics(f1) from t$$, '42501', null, 'ni ve los ingresos de otra');
select throws_ok($$select confirm_card_payment(b, 'stripe', 'x', 40, 'usd') from t$$, '42501', null, 'nadie finge un pago con tarjeta');

-- Comprobante
reset role;
insert into storage.objects (bucket_id, name) select 'payment-proofs', b || '/' || pg_temp.uid('c1') || '/p.jpg' from t;
select pg_temp.login('c1');
select lives_ok($$select submit_payment_proof(b, b || '/' || auth.uid() || '/p.jpg') from t$$, 'envía el comprobante');
select is((select count(*)::int from storage.objects), 1, 'el jugador ve su comprobante');
select pg_temp.login('b2');
select is((select count(*)::int from storage.objects), 0, 'otro anfitrión no ve el comprobante');
select pg_temp.login('b1');
select is((select count(*)::int from storage.objects), 1, 'el anfitrión sí');
select lives_ok($$select review_payment_proof(b, true) from t$$, 'lo acepta');
select is((select status from bookings, t where id = t.b), 'confirmed', 'queda confirmada');
select throws_ok($$select complete_booking(b) from t$$, '22023', null, 'no se completa antes de jugar');

-- Pago con tarjeta desde el webhook
reset role;
select is(confirm_card_payment(b2, 'stripe', 'cs_1', 5, 'usd'), 'needs_refund', 'un monto menor no confirma') from t;
select is(confirm_card_payment(b2, 'stripe', 'cs_2', 10, 'usd'), 'paid', 'el monto correcto confirma') from t;
select is(confirm_card_payment(b2, 'stripe', 'cs_2', 10, 'usd'), 'duplicate', 'el webhook repetido no cuenta dos veces') from t;

-- Gamificación: 10 partidos en 10 semanas seguidas
insert into bookings (field_id, player_id, booking_date, start_time, end_time, total_price, advance_percentage, advance_due, status)
select f1, pg_temp.uid('c2'), (date_trunc('week', d) - make_interval(weeks => g))::date, '07:00', '08:00', 40, 0, 0, 'confirmed' from t, generate_series(1, 10) g;
do $$ declare r record; begin for r in select id from bookings where player_id = pg_temp.uid('c2') order by booking_date loop update bookings set status = 'completed' where id = r.id; end loop; end $$;
select results_eq($$select matches_played, streak_count from profiles where id = pg_temp.uid('c2')$$, 'values (10, 10)', '10 partidos y racha de 10 semanas');
select ok((select level > 1 and level = private.level_for(xp_points) from profiles where id = pg_temp.uid('c2')), 'sube de nivel');
select is((select count(*)::int from coupons where player_id = pg_temp.uid('c2')), 1, 'gana exactamente un cupón');
select bag_eq($$select achievement_key from player_achievements where player_id = pg_temp.uid('c2')$$, $$values ('first_match'), ('month_streak'), ('early_bird'), ('synthetic_king')$$, 'desbloquea los logros');
select is((select sum(amount)::int from reward_tokens where player_id = pg_temp.uid('c2') and field_id = (select f1 from t)), 50, 'gana fichas de la cancha');
insert into bookings (field_id, player_id, booking_date, start_time, end_time, total_price, advance_percentage, advance_due, status) select f1, pg_temp.uid('b1'), d - 3, '07:00', '08:00', 40, 0, 0, 'confirmed' from t;
update bookings set status = 'completed' where player_id = pg_temp.uid('b1');
select is((select matches_played from profiles where id = pg_temp.uid('b1')), 0, 'jugar en tu propia cancha no da premios');

select pg_temp.login('c2');
select throws_ok($$insert into reward_tokens (player_id, amount, reason) values (auth.uid(), 999, 'x')$$, '42501', null, 'no se regala fichas');
select throws_ok($$select set_glory_title('Capitán Invicto')$$, '42501', null, 'no usa un título que no ganó');
select lives_ok($$select set_glory_title('Madrugador')$$, 'usa uno ganado');
update t set b2 = create_booking(f1, d, '15:00', '17:00', null, (select code from coupons), true);
select is((select total_price from bookings, t where id = t.b2), 40::numeric(10,2), 'el cupón cubre 1 de las 2 horas');
select throws_ok($$select create_booking(f1, d, '18:00', '19:00', null, (select code from coupons), true) from t$$, '22023', null, 'el cupón no se usa dos veces');
select lives_ok($$select cancel_booking(id) from bookings where coupon_id is not null$$, 'cancela');
select is((select status from coupons), 'available', 'recupera el cupón');
select pg_temp.login('b1');
insert into field_rewards (field_id, name, kind, token_cost) select f1, 'Agua gratis', 'drink', 60 from t;
select throws_ok($$insert into field_rewards (field_id, name, kind, token_cost) select f2, 'Intruso', 'drink', 1 from t$$, '42501', null, 'no crea premios en otra cancha');
select pg_temp.login('c2');
select lives_ok($$select redeem_reward((select id from field_rewards))$$, 'canjea mezclando fichas de cancha y globales');
select ok(not exists (select 1 from reward_tokens group by field_id having sum(amount) < 0), 'ningún saldo queda negativo');

-- Mascota
select is(daily_check_in() ->> 'current', '1', 'primer día');
select is(daily_check_in() ->> 'current', '1', 'abrir dos veces no suma');
reset role;
update daily_streaks set last_active = last_active - 2, current = 5, best = 5;
select pg_temp.login('c2');
select is(daily_check_in() - array['name', 'best', 'enabled', 'reward_tokens', 'days_to_reward'], '{"current": 6, "rescued": true}'::jsonb, 'un día de ausencia: se salva');
reset role;
update daily_streaks set last_active = last_active - 3;
select pg_temp.login('c2');
select is(daily_check_in() ->> 'current', '1', 'dos días de ausencia: se apaga');

-- Amigos, equipos y chat
select throws_ok($$select create_team('Los Cracks', 'football', null, array[pg_temp.uid('c1')])$$, '42501', null, 'no agrega a quien no es su amigo');
select send_friend_request(pg_temp.uid('c1'));
select pg_temp.login('c1');
select respond_friend_request((select id from friendships), true);
select pg_temp.login('c2');
update t set team = create_team('Los Cracks', 'football', null, array[pg_temp.uid('c1')]);
select throws_ok('select invite_code from teams', '42501', null, 'el código de invitación no se lista');
update t set chat = (select id from conversations where kind = 'team');
select isnt(send_message(chat, '¡Hola equipo!'), null, 'escribe en el chat del equipo') from t;
select pg_temp.login('c1');
select is((select count(*)::int from messages), 1, 'el amigo ya está en el chat');
select is((select unread from my_conversations()), 1, 'y lo tiene sin leer');
select pg_temp.login('b2');
select is((select count(*)::int from messages), 0, 'un extraño no lee el chat');
select throws_ok($$select send_message(chat, 'intruso') from t$$, '42501', null, 'ni escribe');
select throws_ok($$select open_field_chat(f1, pg_temp.uid('c2')) from t$$, '42501', null, 'un anfitrión no escribe a clientes de otro');
select is(team_invite_code(team), null, 'ni obtiene el código') from t;
reset role;
delete from team_members where user_id = pg_temp.uid('c1');
select pg_temp.login('c1');
select is((select count(*)::int from messages), 0, 'al salir del equipo pierde el chat');

-- Chatbot
reset role;
update app_features_config set retention_enabled = false;
update fields set chatbot_enabled = true where id = (select f1 from t);
select is(private.run_chatbot(), 0, 'sin membresía la cancha no envía nada');
update profiles set membership_active = true, membership_expires_at = now() + interval '9 days' where id = pg_temp.uid('b1');
select is(private.run_chatbot(), 1, 'recuerda al cliente frecuente ausente');
select ok(body like '¡Hey, User! Hace % días que no juegas en Cancha b1.%', 'mensaje personalizado') from messages where is_bot;
select is(private.run_chatbot(), 0, 'no insiste');

-- Banners y destacadas
insert into banners (owner_id, image_url, redirect_url, placement) values (pg_temp.uid('a1'), 'https://x.test/a.jpg', 'https://x.test', 'field');
select is((select count(*)::int from visible_banners('field', (select f2 from t))), 1, 'sin membresía se muestra publicidad');
update profiles set hide_external_banners = true where id in (pg_temp.uid('b1'), pg_temp.uid('b2'));
select is((select count(*)::int from visible_banners('field', (select f1 from t))), 0, 'con membresía puede ocultarla');
select is((select count(*)::int from visible_banners('field', (select f2 from t))), 1, 'sin membresía no');
select pg_temp.login('c1');
select is((select id from discover_fields() limit 1), (select f1 from t), 'la cancha con membresía sale primero');

-- Torneo de 3 equipos: una llave con descanso
reset role;
insert into teams (id, name, sport, captain_id) select pg_temp.uid('e' || g), 'Equipo ' || g, 'football', pg_temp.uid('c' || least(g, 2)) from generate_series(1, 3) g;
insert into team_members (team_id, user_id) select id, captain_id from teams where name like 'Equipo%';
select pg_temp.login('c1');
select throws_ok($$select create_tournament('{"name":"Copa","sport":"football","format":"knockout","max_teams":4}')$$, '42501', null, 'un jugador no crea torneos');
select pg_temp.login('b1');
create temp table tr on commit drop as select create_tournament(jsonb_build_object('name', 'Copa', 'sport', 'football', 'format', 'knockout', 'max_teams', 4, 'field_id', f1, 'start_date', d, 'end_date', d)) as id from t;
reset role;
grant select on tr to authenticated;
insert into tournament_teams select tr.id, pg_temp.uid('e' || g), true from tr, generate_series(1, 3) g;
select pg_temp.login('b1');
select lives_ok('select start_tournament(id) from tr', 'arranca');
select is((select count(*)::int from tournament_matches), 3, 'genera semifinales y final');
select throws_ok($$select record_match_result(id, 1, 1) from tournament_matches where round = 1 and home_team_id is not null and away_team_id is not null$$, '22023', null, 'sin empates en llaves');
select record_match_result(id, 2, 1) from tournament_matches where round = 1 and home_team_id is not null and away_team_id is not null;
select ok((select home_team_id is not null and away_team_id is not null from tournament_matches where round = 2), 'la final tiene a sus dos equipos');
select record_match_result(id, 0, 3) from tournament_matches where round = 2;
select results_eq('select status, champion_team_id is not null from tournaments', $$values ('completed', true)$$, 'hay campeón');

-- Un admin retira la verificación: deja de aceptar reservas
reset role;
update fields set status = 'pending_verification' where id = (select f1 from t);
select pg_temp.login('c1');
select throws_ok($$select create_booking(f1, d, '20:00', '21:00', null, null, true) from t$$, '22023', null, 'una cancha sin verificar no recibe reservas');
select is((select count(*)::int from fields), 1, 'ni aparece en las búsquedas');

select * from finish();
rollback;
