-- ============================================================================
-- Cancha PWA · Revisión antes de publicar
-- Solo lee. Cada fila es un problema: tiene que salir vacío.
-- ============================================================================
with tablas as (
  select c.oid, n.nspname as esquema, c.relname as tabla, c.relrowsecurity as rls
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname in ('public', 'private') and c.relkind in ('r', 'p')
), funciones as (
  select p.oid, n.nspname as esquema, p.proname as nombre, p.prosecdef as definer, p.proconfig as config
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname in ('public', 'private') and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
)
select 'Tabla sin RLS' as problema, esquema || '.' || tabla as donde from tablas where not rls
union all
select 'Alguien sin sesión puede leer o escribir', a.table_name || '.' || a.column_name || ' (' || a.privilege_type || ')'
from information_schema.column_privileges a
where a.table_schema = 'public' and a.grantee in ('anon', 'PUBLIC') and not (a.table_name = 'app_config' and a.column_name in ('key', 'value') and a.privilege_type = 'SELECT')
union all
select 'La app puede escribir un dato protegido', a.table_name || '.' || a.column_name || ' (' || a.privilege_type || ')'
from information_schema.column_privileges a
where a.table_schema = 'public' and a.grantee in ('authenticated', 'anon', 'PUBLIC') and a.privilege_type in ('INSERT', 'UPDATE') and (
  (a.table_name = 'profiles' and a.column_name not in ('nombre', 'usuario', 'avatar_url', 'zona', 'ciudad', 'edad', 'telefono'))
  or a.table_name in ('memberships', 'membership_sales', 'pitch_memberships', 'reservations', 'audit_logs', 'app_config', 'app_config_history', 'app_config_votes', 'admin_change_requests'))
union all
select 'La app ve teléfonos o edades de otros', 'profiles.' || column_name
from information_schema.column_privileges
where table_schema = 'public' and table_name = 'profiles' and grantee in ('authenticated', 'anon', 'PUBLIC') and privilege_type = 'SELECT' and column_name in ('telefono', 'edad')
union all
select 'Alguien sin sesión puede ejecutar la función', f.esquema || '.' || f.nombre from funciones f where has_function_privilege('anon', f.oid, 'execute')
  and has_schema_privilege('anon', f.esquema, 'usage')
union all
select 'Función SECURITY DEFINER expuesta en la API', f.nombre from funciones f where f.esquema = 'public' and f.definer
union all
select 'Función SECURITY DEFINER sin search_path fijo', f.nombre from funciones f where f.definer and not coalesce(array_to_string(f.config, ',') like '%search_path=%', false)
union all
select 'Función del servidor al alcance de la app', f.nombre from funciones f
where f.nombre in ('acceso_tomar', 'acceso_cerrar', 'panel_pin', 'panel_reto', 'panel_abrir', 'fijar_pin', 'canjear_membresia', 'hook_entrada', 'hook_clave', 'firmar_pase')
  and has_function_privilege('authenticated', f.oid, 'execute')
union all
select 'El registro se puede cambiar o borrar', x.tabla from (values ('audit_logs'), ('app_config_history'), ('app_config_votes')) x(tabla)
where (select count(*) from pg_trigger t where t.tgrelid = ('public.' || x.tabla)::regclass and not t.tgisinternal and t.tgenabled <> 'D'
       and pg_get_triggerdef(t.oid) ~ 'BEFORE (DELETE OR UPDATE|TRUNCATE)') < 2
  or (select count(*) from pg_policies p where p.schemaname = 'public' and p.tablename = x.tabla and p.permissive = 'RESTRICTIVE') < 3
union all
select 'Falta la barrera contra dobles reservas', 'reservations' where not exists (
  select 1 from pg_constraint where conrelid = 'public.reservations'::regclass and contype = 'x')
union all
select 'El bucket de comprobantes no está bien configurado', 'storage.buckets' where not exists (
  select 1 from storage.buckets where id = 'comprobantes' and not public and file_size_limit <= 5242880
    and allowed_mime_types <@ array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
union all
select 'Política de comprobantes que no debería existir', p.policyname from pg_policies p
where p.schemaname = 'storage' and p.tablename = 'objects' and p.policyname not in ('comprobantes: subir', 'comprobantes: ver con enlace temporal')
  and coalesce(p.qual, '') || coalesce(p.with_check, '') ~ 'comprobantes'
union all
select 'Admin o creador sin PIN del panel', coalesce(pr.usuario, pr.id::text) from public.profiles pr
where pr.rol in ('admin', 'creador') and not exists (select 1 from private.panel_pin k where k.user_id = pr.id)
order by 1, 2;
