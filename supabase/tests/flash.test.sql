-- Flash: solo lee, respeta el rol y tiene límite de uso.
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
insert into field_payment_info select f1, 'Banco X, cuenta 111' from t;
update fields set description = 'Fútbol 7 con luces LED y parqueadero.' where id = (select f1 from t);
update fields set price_per_hour = 20, sport = 'padel', lat = -0.10 where id = (select f2 from t);
update fields set status = 'active'; -- mover una cancha obliga a verificarla otra vez
insert into private.admin_pins (user_id, pin_hash) values (pg_temp.uid('a1'), extensions.crypt('262626', extensions.gen_salt('bf', 4)));
insert into bookings (field_id, player_id, booking_date, start_time, end_time, total_price, advance_percentage, advance_due, advance_paid, status)
  select f1, pg_temp.uid('c1'), d, '19:00', '20:00', 40, 50, 20, 20, 'confirmed' from t;
select no_plan();

-- Búsqueda
select pg_temp.login('c2');
select results_eq($$select name, free_at_time from flash_search(p_date => (select d from t), p_time => '19:00')$$, $$values ('Cancha b2'::text, true), ('Cancha b1'::text, false)$$, 'la que está libre a esa hora va primero');
select results_eq($$select free_times from flash_search(p_date => (select d from t), p_time => '19:00', p_sport => 'football')$$, $$values (array['17:30', '18:00', '20:00', '20:30'])$$, 'propone las horas libres más próximas');
select results_eq($$select name from flash_search(p_date => (select d from t), p_amenities => '{parking,lights}')$$, $$values ('Cancha b1'::text)$$, 'filtra por parqueo y luces');
select results_eq($$select name from flash_search(p_date => (select d from t), p_text => 'FUTBOL quito')$$, $$values ('Cancha b1'::text)$$, 'el texto ignora tildes y mayúsculas');
select results_eq($$select name from flash_search(p_date => (select d from t), p_max_price => 25)$$, $$values ('Cancha b2'::text)$$, 'filtra por precio');
select results_eq($$select name from flash_search(p_date => (select d from t), p_cheapest => true)$$, $$values ('Cancha b2'::text), ('Cancha b1'::text)$$, 'ordena por precio');
select results_eq($$select name from flash_search(p_date => (select d from t), p_lat => -0.18, p_lng => -78.48)$$, $$values ('Cancha b1'::text), ('Cancha b2'::text)$$, 'ordena por cercanía');
select is_empty($$select 1 from flash_search(p_date => (select d from t) - 2)$$, 'no ofrece horarios pasados');
reset role;
update fields set accepting_bookings = false where id = (select f2 from t);
select pg_temp.login('c2');
select results_eq($$select name from flash_search(p_date => (select d from t))$$, $$values ('Cancha b1'::text)$$, 'no ofrece canchas en pausa');

-- Rol
select is(flash_begin('player') ->> 'role', 'player', 'un jugador puede preguntar');
select throws_ok($$select flash_begin('admin')$$, '42501', null, 'un jugador no entra al modo administrador');
select throws_ok($$select flash_begin('root')$$, '22023', null, 'ni inventa un modo');
select throws_ok($$select admin_booking_report()$$, '42501', null, 'ni lee informes');
select throws_ok($$select * from admin_anomalies()$$, '42501', null, 'ni anomalías');
select pg_temp.login('a1', true);
select throws_ok($$select flash_begin('admin')$$, '42501', null, 'un admin sin doble verificación tampoco');
select is(admin_unlock('262626') ->> 'unlocked', 'true', 'pasa la doble verificación');
select is(flash_begin('admin') ->> 'role', 'admin', 'ahora sí');

-- Informes
select is(admin_booking_report((select d from t), (select d from t)) #>> '{totals,confirmed}', '1', 'cuenta las reservas del periodo');
select is(admin_booking_report((select d from t), (select d from t)) #>> '{by_field,0,name}', 'Cancha b2', 'la menos ocupada va primero');
select throws_ok($$select admin_booking_report(current_date, current_date + 400)$$, '22023', null, 'periodo acotado');
select is_empty($$select 1 from admin_anomalies() where kind = 'price'$$, 'sin cambios bruscos todavía');
reset role;
update fields set price_per_hour = 100 where id = (select f1 from t);
update field_payment_info set instructions = 'Otra cuenta 999';
select pg_temp.login('a1', true);
select results_eq($$select kind from admin_anomalies() where kind in ('price', 'payout') order by kind$$, $$values ('payout'), ('price')$$, 'detecta precio y cuenta de cobro cambiados');
select admin_request_change('REMOVE_ADMIN', pg_temp.uid('a2'), '{}', 'dejó el equipo', '262626');
select results_eq($$select target_name, i_voted from admin_pending_changes()$$, $$values ('User a2'::text, true)$$, 'muestra las votaciones abiertas con nombres');
select admin_lock();
select throws_ok($$select * from admin_pending_changes()$$, '42501', null, 'con el panel bloqueado no se ven votaciones');
select throws_ok($$select flash_begin('admin')$$, '42501', null, 'al bloquear el panel, Flash también se cierra');

-- Límite
reset role;
update private.flash_limits set player_per_hour = 3;
select pg_temp.login('c2');
select lives_ok($$select flash_begin('player')$$, 'segunda pregunta');
select lives_ok($$select flash_begin('player')$$, 'tercera pregunta');
select throws_ok($$select flash_begin('player')$$, 'CY003', null, 'la cuarta supera el límite');
select throws_ok($$select 1 from private.flash_requests$$, '42501', null, 'nadie ve ni borra el registro de uso');
select set_config('request.jwt.claims', '{"role":"anon"}', true), set_config('role', 'anon', true);
select throws_ok($$select * from flash_search()$$, '42501', null, 'sin sesión no hay búsqueda');
reset role;
select * from finish();
rollback;
