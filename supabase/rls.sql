-- ============================================================================
-- Cancha PWA · Permisos y políticas RLS
-- Ejecutar después de schema.sql. Se puede volver a ejecutar completo.
-- Si lo vuelves a ejecutar, ejecuta después config.sql, membresias.sql y seguridad.sql.
--
-- Dos capas:
--   1. GRANT decide qué tablas y columnas toca la app.
--   2. Las políticas deciden qué filas.
-- "Staff" es admin o creador. Sin sesión (anon) no hay acceso a nada.
--
-- Primer creador: regístrate en la app y ejecuta una vez en el editor SQL
--   update public.profiles set rol = 'creador' where usuario = 'tu_usuario';
-- ============================================================================
begin;

-- ── Permisos ────────────────────────────────────────────────────────────────

revoke all on
  public.profiles, public.memberships, public.pitches, public.promotions, public.reservations, public.teams,
  public.team_members, public.match_challenges, public.player_fittings, public.audit_logs
from public, anon, authenticated, service_role;

grant select, insert, update, delete on
  public.profiles, public.memberships, public.pitches, public.promotions, public.reservations, public.teams,
  public.team_members, public.match_challenges, public.player_fittings
to service_role;
grant select on public.audit_logs to service_role, authenticated;

-- profiles: teléfono y edad quedan fuera (hay menores en Infantil). Se leen con perfil_completo().
-- Por eso la app debe nombrar columnas: select('*') sobre profiles falla.
grant select (id, nombre, usuario, avatar_url, zona, ciudad, xp, nivel, partidos_jugados, partidos_ganados, racha, contador_10_1, rol, created_at)
  on public.profiles to authenticated;
grant update (nombre, usuario, avatar_url, zona, ciudad, edad, telefono) on public.profiles to authenticated;

grant select on public.memberships to authenticated;
grant insert (canchero_id, estado, vence_en), update (estado, vence_en) on public.memberships to authenticated;

grant select on public.pitches to authenticated;
grant insert (canchero_id, membresia_id, nombre, formato, superficie, zona, ciudad, direccion, lat, lng, zona_horaria, apertura, cierre,
              turno_min, tarifa_hora, tarifa_noche_hora, noche_desde, recargo_fin_semana_hora, anticipo_pct, reglas, techada, iluminacion, clima, activa),
      update (membresia_id, nombre, formato, superficie, zona, ciudad, direccion, lat, lng, zona_horaria, apertura, cierre,
              turno_min, tarifa_hora, tarifa_noche_hora, noche_desde, recargo_fin_semana_hora, anticipo_pct, reglas, techada, iluminacion, clima, activa)
  on public.pitches to authenticated;

grant select, delete on public.promotions to authenticated;
grant insert (pitch_id, titulo, descuento_pct, start_time, end_time, activa),
      update (titulo, descuento_pct, start_time, end_time, activa) on public.promotions to authenticated;

-- El precio que mande un jugador se ignora; solo cuenta en reservas cargadas por el canchero.
grant select on public.reservations to authenticated;
grant insert (pitch_id, jugador_id, origen, start_time, end_time, contacto_nombre, contacto_telefono, precio_total, notas),
      update (estado, comprobante_path, motivo_cancelacion) on public.reservations to authenticated;

grant select, delete on public.teams to authenticated;
grant insert (nombre, capitan_id, escudo_url, categoria, zona, ciudad),
      update (nombre, escudo_url, categoria, zona, ciudad) on public.teams to authenticated;

grant select, delete on public.team_members to authenticated;
grant insert (team_id, jugador_id), update (estado) on public.team_members to authenticated;

grant select on public.match_challenges to authenticated;
grant insert (equipo_local_id, categoria, formato, start_time, pitch_id, mensaje),
      update (categoria, formato, start_time, pitch_id, mensaje, estado) on public.match_challenges to authenticated;

grant select, delete on public.player_fittings to authenticated;
grant insert (tipo, autor_id, team_id, challenge_id, posicion, categoria, zona, detalle),
      update (posicion, categoria, zona, detalle, estado) on public.player_fittings to authenticated;

-- Funciones: Postgres las abre a todos por defecto.
revoke execute on all functions in schema private from public, anon, authenticated;
grant usage on schema private to authenticated;
grant execute on function
  private.mi_rol(), private.es_staff(), private.mis_canchas(), private.gestiona_cancha(uuid), private.mis_equipos(), private.membresia_vigente(uuid),
  private.horarios_ocupados(uuid, timestamptz, timestamptz), private.perfil_completo(uuid), private.hacer_check_in(uuid, text),
  private.reprogramar_por_lluvia(uuid, timestamptz), private.aceptar_reta(uuid, uuid), private.retirarse_de_reta(uuid),
  private.cambiar_rol(uuid, public.user_role)
to authenticated;

revoke execute on function
  public.horarios_ocupados(uuid, timestamptz, timestamptz), public.perfil_completo(uuid), public.hacer_check_in(uuid, text),
  public.reprogramar_por_lluvia(uuid, timestamptz), public.aceptar_reta(uuid, uuid), public.retirarse_de_reta(uuid),
  public.cambiar_rol(uuid, public.user_role)
from public, anon;
grant execute on function
  public.horarios_ocupados(uuid, timestamptz, timestamptz), public.perfil_completo(uuid), public.hacer_check_in(uuid, text),
  public.reprogramar_por_lluvia(uuid, timestamptz), public.aceptar_reta(uuid, uuid), public.retirarse_de_reta(uuid),
  public.cambiar_rol(uuid, public.user_role)
to authenticated;

-- ── Políticas ───────────────────────────────────────────────────────────────
-- (select ...) hace que Postgres evalúe la función una vez por consulta, no por fila.

do $$
declare p record;
begin
  for p in select policyname, tablename from pg_policies
    where schemaname = 'public' and tablename in ('profiles', 'memberships', 'pitches', 'promotions', 'reservations', 'teams',
      'team_members', 'match_challenges', 'player_fittings', 'audit_logs')
  loop
    execute format('drop policy %I on public.%I', p.policyname, p.tablename);
  end loop;
end $$;

-- Perfiles. El alta la hace el trigger de registro y el rol cambia con cambiar_rol().
create policy "perfiles: ver" on public.profiles for select to authenticated using (true);
create policy "perfiles: editar el propio" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Membresías. Las otorga el staff; el canchero solo ve las suyas.
create policy "membresias: ver" on public.memberships for select to authenticated
  using (canchero_id = (select auth.uid()) or (select private.es_staff()));
create policy "membresias: otorgar" on public.memberships for insert to authenticated
  with check ((select private.es_staff()));
create policy "membresias: editar" on public.memberships for update to authenticated
  using ((select private.es_staff())) with check ((select private.es_staff()));

-- Canchas. No se borran: se desactivan, para conservar su historial.
create policy "canchas: ver" on public.pitches for select to authenticated
  using (
    canchero_id = (select auth.uid()) or (select private.es_staff())
    or (activa and private.membresia_vigente(membresia_id))
  );
create policy "canchas: crear" on public.pitches for insert to authenticated
  with check (
    (select private.es_staff())
    or (canchero_id = (select auth.uid()) and (select private.mi_rol()) = 'canchero')
  );
create policy "canchas: editar" on public.pitches for update to authenticated
  using ((select private.es_staff()) or id in (select private.mis_canchas()))
  with check ((select private.es_staff()) or id in (select private.mis_canchas()));

-- Promociones
create policy "promociones: ver" on public.promotions for select to authenticated
  using (activa or (select private.es_staff()) or pitch_id in (select private.mis_canchas()));
create policy "promociones: crear" on public.promotions for insert to authenticated
  with check ((select private.es_staff()) or pitch_id in (select private.mis_canchas()));
create policy "promociones: editar" on public.promotions for update to authenticated
  using ((select private.es_staff()) or pitch_id in (select private.mis_canchas()))
  with check ((select private.es_staff()) or pitch_id in (select private.mis_canchas()));
create policy "promociones: borrar" on public.promotions for delete to authenticated
  using ((select private.es_staff()) or pitch_id in (select private.mis_canchas()));

-- Reservas. Los demás jugadores ven horarios tomados con horarios_ocupados(), sin nombres.
-- Los cambios de estado permitidos los vigila el trigger validar_cambio_reserva.
create policy "reservas: ver" on public.reservations for select to authenticated
  using (
    jugador_id = (select auth.uid()) or (select private.es_staff())
    or pitch_id in (select private.mis_canchas())
  );
create policy "reservas: crear" on public.reservations for insert to authenticated
  with check (
    (origen = 'app' and jugador_id = (select auth.uid()))
    or (origen <> 'app' and ((select private.es_staff()) or pitch_id in (select private.mis_canchas())))
  );
create policy "reservas: editar" on public.reservations for update to authenticated
  using (
    jugador_id = (select auth.uid()) or (select private.es_staff())
    or pitch_id in (select private.mis_canchas())
  )
  with check (
    jugador_id = (select auth.uid()) or (select private.es_staff())
    or pitch_id in (select private.mis_canchas())
  );

-- Equipos
create policy "equipos: ver" on public.teams for select to authenticated using (true);
create policy "equipos: crear" on public.teams for insert to authenticated
  with check (capitan_id = (select auth.uid()));
create policy "equipos: editar" on public.teams for update to authenticated
  using (capitan_id = (select auth.uid()) or (select private.es_staff()))
  with check (capitan_id = (select auth.uid()) or (select private.es_staff()));
create policy "equipos: borrar" on public.teams for delete to authenticated
  using (capitan_id = (select auth.uid()) or (select private.es_staff()));

-- Integrantes. El capitán invita y el jugador acepta: nadie entra a un equipo sin querer.
create policy "integrantes: ver" on public.team_members for select to authenticated using (true);
create policy "integrantes: invitar" on public.team_members for insert to authenticated
  with check (team_id in (select private.mis_equipos()));
create policy "integrantes: aceptar" on public.team_members for update to authenticated
  using (jugador_id = (select auth.uid())) with check (jugador_id = (select auth.uid()));
create policy "integrantes: salir o sacar" on public.team_members for delete to authenticated
  using (jugador_id = (select auth.uid()) or team_id in (select private.mis_equipos()) or (select private.es_staff()));

-- Retas. El rival entra con aceptar_reta() y sale con retirarse_de_reta().
create policy "retas: ver" on public.match_challenges for select to authenticated using (true);
create policy "retas: publicar" on public.match_challenges for insert to authenticated
  with check (equipo_local_id in (select private.mis_equipos()));
create policy "retas: editar" on public.match_challenges for update to authenticated
  using (equipo_local_id in (select private.mis_equipos()) or (select private.es_staff()))
  with check (equipo_local_id in (select private.mis_equipos()) or (select private.es_staff()));

-- Fichajes
create policy "fichajes: ver" on public.player_fittings for select to authenticated
  using (estado <> 'cerrado' or autor_id = (select auth.uid()) or (select private.es_staff()));
create policy "fichajes: publicar" on public.player_fittings for insert to authenticated
  with check (autor_id = (select auth.uid()) and (team_id is null or team_id in (select private.mis_equipos())));
create policy "fichajes: editar" on public.player_fittings for update to authenticated
  using (autor_id = (select auth.uid()) or (select private.es_staff()))
  with check (autor_id = (select auth.uid()) or (select private.es_staff()));
create policy "fichajes: borrar" on public.player_fittings for delete to authenticated
  using (autor_id = (select auth.uid()) or (select private.es_staff()));

-- Auditoría. Solo lectura para el staff; escriben únicamente los triggers.
create policy "auditoria: ver" on public.audit_logs for select to authenticated
  using ((select private.es_staff()));

commit;
