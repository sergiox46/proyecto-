-- Candado del panel, consenso y auditoría.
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
select no_plan();

-- Reglas generales para todas las tablas y funciones, presentes y futuras
select is_empty($$select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity$$, 'todas las tablas públicas tienen RLS');
select is_empty($$select table_name, privilege_type from information_schema.role_table_grants where grantee = 'anon' and table_schema = 'public' and not (table_name = 'platform_settings' and privilege_type = 'SELECT')$$, 'anon no tiene acceso a ninguna tabla salvo leer la configuración');
select is_empty($$select p.oid::regprocedure from pg_proc p where pronamespace in ('public'::regnamespace, 'private'::regnamespace) and has_function_privilege('anon', p.oid, 'execute')$$, 'anon no ejecuta ninguna función');
select is_empty($$select p.oid::regprocedure from pg_proc p where pronamespace in ('public'::regnamespace, 'private'::regnamespace) and prosecdef and not coalesce(proconfig::text, '') like '%search_path=%'$$, 'toda función SECURITY DEFINER fija su search_path');

-- Sin biometría no hay desbloqueo, aunque el PIN sea bueno o el cliente diga que la simuló
select pg_temp.login('a1');
select throws_ok($$select admin_unlock('262626')$$, '42501', null, 'sin passkey no se desbloquea');
select throws_ok($$select admin_unlock('262626', true)$$, '42501', null, 'la simulación se rechaza fuera del entorno local');
select pg_temp.login('b1', true);
select throws_ok($$select admin_unlock('262626')$$, '42501', null, 'un jugador no puede desbloquear');
select throws_ok('select * from private.admin_pins', '42501', null, 'nadie puede leer los PIN');

select pg_temp.login('a1', true);
select throws_ok($$select admin_unlock('111111')$$, '22023', null, 'rechaza un PIN obvio');
select is(admin_unlock('262626') ->> 'unlocked', 'true', 'passkey + PIN nuevo desbloquea');
select ok((select count(*) > 1 from profiles), 'desbloqueado ve a los usuarios');
reset role;
select ok(pin_hash like '$2a$11$%', 'el PIN se guarda con bcrypt') from private.admin_pins;

-- Otra sesión del mismo admin sigue bloqueada
select set_config('request.jwt.claims', jsonb_set(current_setting('request.jwt.claims')::jsonb, '{session_id}', '"10000000-0000-0000-0000-0000000000ff"')::text, true);
set local role authenticated;
select is((select count(*)::int from profiles), 1, 'el desbloqueo no se comparte entre sesiones');
select is(admin_unlock('000001') ->> 'unlocked', 'false', 'PIN incorrecto');
select is(admin_unlock('000002') ->> 'unlocked', 'false', 'PIN incorrecto');
select isnt(admin_unlock('000003') ->> 'locked_until', null, 'al tercer fallo se bloquea en el servidor');
select is(admin_unlock('262626') ->> 'unlocked', 'false', 'bloqueado: ni el PIN bueno sirve');
reset role;
update private.admin_pins set locked_until = null, failed_attempts = 0;

-- Votos y auditoría no se pueden falsificar
select pg_temp.login('a1', true);
select throws_ok($$insert into admin_change_votes (request_id, admin_id, decision, biometric_verified, pin_verified) values (gen_random_uuid(), auth.uid(), 'approve', true, true)$$, '42501', null, 'no se puede insertar un voto diciendo que ya está verificado');
select throws_ok($$insert into admin_change_requests (requested_by, action_type, reason, status) values (auth.uid(), 'DELETE_USER', 'porque sí', 'pending')$$, '42501', null, 'no se insertan solicitudes a mano');
select throws_ok($$insert into audit_logs (action) values ('FALSO')$$, '42501', null, 'no se inventan registros de auditoría');
select throws_ok('update platform_settings set membership_price_usd = 1', '42501', null, 'el precio no se cambia sin consenso');
select throws_ok($$select admin_set_role(pg_temp.uid('b1'), 'admin')$$, '42501', null, 'nombrar admin requiere consenso');
select throws_ok($$select admin_set_role(pg_temp.uid('a2'), 'player')$$, '42501', null, 'quitar un admin requiere consenso');

-- Consenso de dos admins
select is(admin_request_change('UPDATE_SETTINGS', null, '{"membership_price_usd": 35}', 'subida anual', '999999'), 'wrong_pin', 'pedir un cambio exige el PIN');
select throws_ok($$select admin_request_change('UPDATE_SETTINGS', null, '{"id": 5}', 'columna prohibida', '262626')$$, '22023', null, 'solo claves permitidas');
select throws_ok($$select admin_request_change('UPDATE_SETTINGS', null, '{"membership_price_usd": -5}', 'precio negativo', '262626')$$, '23514', null, 'un valor imposible no llega a votación');
select is(admin_request_change('UPDATE_SETTINGS', null, '{"membership_price_usd": 35}', 'subida anual', '262626'), 'pending', 'con dos admins queda pendiente');
select is((select membership_price_usd from platform_settings), 20::numeric(10,2), 'no se aplica todavía');
select throws_ok($$select admin_vote((select id from admin_change_requests where status = 'pending'), 'approve', '262626')$$, '23505', null, 'nadie vota dos veces');
select pg_temp.login('a2', true);
select is(admin_unlock('808404') ->> 'unlocked', 'true', 'cada admin tiene su PIN');
select is(admin_vote((select id from admin_change_requests where status = 'pending'), 'approve', '808404'), 'executed', 'el último voto lo ejecuta');
select is((select membership_price_usd from platform_settings), 35::numeric(10,2), 'cambio aplicado');
select is(admin_request_change('DELETE_USER', pg_temp.uid('c2'), '{}', 'cuenta falsa', '808404'), 'pending', 'eliminar usuario queda pendiente');
select pg_temp.login('a1', true);
select is(admin_vote((select id from admin_change_requests where status = 'pending'), 'reject', '262626'), 'rejected', 'un rechazo lo detiene');
reset role;
select ok(exists (select 1 from auth.users where id = pg_temp.uid('c2')), 'el usuario sigue ahí');
select pg_temp.login('a1', true);
select is(admin_request_change('REMOVE_ADMIN', pg_temp.uid('a2'), '{}', 'dejó el equipo', '262626'), 'pending', 'quitar un admin también se vota');
select pg_temp.login('a2', true);
select is(admin_vote((select id from admin_change_requests where status = 'pending'), 'approve', '808404'), 'executed', 'aprobado por ambos');
select is((select count(*)::int from profiles), 1, 'el ex admin pierde el acceso al instante');

-- Con un solo admin el cambio se aplica con su propio voto
select pg_temp.login('a1', true);
select is(admin_request_change('DELETE_USER', pg_temp.uid('c2'), '{}', 'cuenta falsa', '262626'), 'executed', 'único admin: se ejecuta');
select ok((select count(*) > 5 from audit_logs), 'la auditoría registró las acciones');
reset role;
select throws_ok('delete from audit_logs', '42501', null, 'ni el dueño de la base borra auditoría');
select throws_ok($$update audit_logs set action = 'x'$$, '42501', null, 'ni la edita');
select pg_temp.login('b1');
select is((select count(*)::int from audit_logs), 0, 'la auditoría es invisible para jugadores');
select is((select count(*)::int from admin_change_requests), 0, 'las solicitudes también');

select * from finish();
rollback;
