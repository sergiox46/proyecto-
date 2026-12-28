-- npm run test:db   (requiere `npx supabase start`)
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(32);

-- A y B: jugadores sin verificar. C: admin.
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000000a', 'a@test.dev',
   '{"full_name":"  Ana  ","role":"admin","phone_verified":true,"avatar_url":"javascript:alert(1)"}'),
  ('00000000-0000-0000-0000-00000000000b', 'b@test.dev', jsonb_build_object('full_name', repeat('x', 500))),
  ('00000000-0000-0000-0000-00000000000c', 'c@test.dev', '{}');
update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-00000000000c';

-- Alta de usuarios
select is(full_name, 'Ana', 'el nombre se limpia') from profiles where id = '00000000-0000-0000-0000-00000000000a';
select is(role, 'player', 'el rol no se puede elegir en los metadatos') from profiles where id = '00000000-0000-0000-0000-00000000000a';
select ok(not phone_verified and not email_verified, 'nace sin verificar') from profiles where id = '00000000-0000-0000-0000-00000000000a';
select is(avatar_url, null, 'se descarta un avatar que no es https') from profiles where id = '00000000-0000-0000-0000-00000000000a';
select is(char_length(full_name), 80, 'un nombre enorme se recorta sin romper el registro') from profiles where id = '00000000-0000-0000-0000-00000000000b';

-- Valores por defecto
select results_eq(
  'select membership_price_usd, membership_duration_days from platform_settings',
  'select 20::numeric(10,2), 30', 'precio 20 USD y 30 días por defecto');
select throws_ok('insert into platform_settings (id) values (2)', '23514', null, 'configuración de una sola fila');

-- Tabla de muestra protegida como lo estarán reservas y equipos
create table public.critical_probe (player_id uuid);
alter table public.critical_probe enable row level security;
grant insert on public.critical_probe to authenticated;
create policy p on public.critical_probe for insert to authenticated
  with check (player_id = (select auth.uid()) and (select private.is_verified()));

-- Jugadora A
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}';
select is((select count(*)::int from profiles), 1, 'solo ve su perfil');
select lives_ok($$update profiles set full_name = 'Ana P' where id = auth.uid()$$, 'edita su nombre');
select throws_ok($$update profiles set role = 'admin'$$, '42501', null, 'no puede hacerse admin');
select throws_ok($$update profiles set phone_verified = true$$, '42501', null, 'no puede marcarse el teléfono como verificado');
select throws_ok($$update profiles set email_verified = true$$, '42501', null, 'no puede marcarse el correo como verificado');
select throws_ok($$update profiles set xp_points = 9999$$, '42501', null, 'no puede darse XP');
select throws_ok($$update profiles set membership_active = true, membership_expires_at = now()$$, '42501', null, 'no puede activarse la membresía');
select throws_ok($$delete from profiles$$, '42501', null, 'no puede borrar perfiles');
select throws_ok($$insert into profiles (id) values (gen_random_uuid())$$, '42501', null, 'no puede insertar perfiles');
select throws_ok($$select admin_set_role('00000000-0000-0000-0000-00000000000b', 'owner')$$, '42501', null, 'no puede cambiar roles');
select throws_ok($$select admin_set_membership('00000000-0000-0000-0000-00000000000a', true)$$, '42501', null, 'no puede dar membresías');
select throws_ok($$insert into critical_probe values (auth.uid())$$, '42501', null, 'sin verificar: acción crítica bloqueada');
update profiles set full_name = 'hack' where id = '00000000-0000-0000-0000-00000000000b';
update platform_settings set membership_price_usd = 0;
reset role;
select isnt(full_name, 'hack', 'no edita perfiles ajenos') from profiles where id = '00000000-0000-0000-0000-00000000000b';
select is(membership_price_usd, 20::numeric(10,2), 'no cambia el precio') from platform_settings;

-- Verificar solo un canal no basta
update auth.users set email_confirmed_at = now() where id = '00000000-0000-0000-0000-00000000000a';
set local role authenticated;
select throws_ok($$insert into critical_probe values (auth.uid())$$, '42501', null, 'solo correo verificado: sigue bloqueada');
reset role;
update auth.users set phone = '593991234567', phone_confirmed_at = now() where id = '00000000-0000-0000-0000-00000000000a';
select is(phone, '+593991234567', 'el teléfono se copia en E.164') from profiles where id = '00000000-0000-0000-0000-00000000000a';
set local role authenticated;
select lives_ok($$insert into critical_probe values (auth.uid())$$, 'ambos verificados: permitida');

-- Anónimo
reset role;
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select throws_ok('select * from profiles', '42501', null, 'anon no lee perfiles');
select is((select count(*)::int from platform_settings), 1, 'anon lee la configuración pública');
select throws_ok($$select admin_set_role('00000000-0000-0000-0000-00000000000a', 'admin')$$, '42501', null, 'anon no ejecuta RPC de admin');

-- Admin
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}';
select is((select count(*)::int from profiles where id::text like '00000000-0000-0000-0000-00000000000%'), 3, 'admin ve todos');
select lives_ok($$select admin_set_role('00000000-0000-0000-0000-00000000000b', 'owner')$$, 'admin nombra dueños');
select throws_ok($$select admin_set_role(auth.uid(), 'player')$$, '42501', null, 'admin no se degrada a sí mismo');
select admin_set_membership('00000000-0000-0000-0000-00000000000b', true);
select ok(membership_active and membership_expires_at = now() + interval '30 days', 'la membresía dura lo configurado')
  from profiles where id = '00000000-0000-0000-0000-00000000000b';
select lives_ok('update platform_settings set membership_price_usd = 25', 'admin edita la configuración');

select * from finish();
rollback;
