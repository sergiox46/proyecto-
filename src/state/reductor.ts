import { limpiarTodo } from '../lib/texto'
import { aFecha, anticipoDe, codigoLibre, estadoActual, hayChoque, membresiaVigente, reservaEn, sumarDias, vigente, yaEmpezo } from '../lib/agenda'
import { agregarMensaje } from '../lib/chat'
import { anticipoPct, CATALOGO, definicion, igual, limpiar, mostrar, problemaConfig, problemaConjunto, rellenar, type ClaveConfig, type Config, type ValorConfig } from '../lib/config'
import { checkIn, cobrar, deshacerCobro, liberarDia, marcarNoLlego, moverPorLluvia, movibles } from '../lib/cobros'
import { confirmarMarcador, cuposLibres, proponerMarcador, responderPostulacion } from '../lib/equipos'
import { diaRelativo, dinero } from '../lib/formato'
import { asuntoDe, nombreDe, propuestasPara, puedeCancelar, SOLICITUD, votar } from '../lib/gobierno'
import { marcas } from '../lib/perfil'
import { accesoA, compraAbierta, diferencias, partidosGratis, problemaCanje, problemaReglas, socioDe } from '../lib/socios'
import type {
  AccionAuditada, Asistencia, CambioConfig, Cancha, CompraMembresia, Conversacion, DatosEditables, EntidadAuditada, EventoAuditoria, Fecha, Fichaje, Formato, Hora, ID, Instante, Lado, Membresia, Mensaje, MetodoAnticipo, MetodoCobro, Perfil, Personal, Postulacion, Promocion, ReglasMembresia, Reserva, Reta, Rol, Socio, Solicitud, TipoCambioRol, Voto,
} from '../types/app'

export interface Datos {
  /** Lo que se edita desde el panel del creador. */
  config: Config
  historialConfig: CambioConfig[]
  /** Una cuenta de demostración por rol. */
  perfiles: Record<Rol, Perfil>
  /** El plan de cada canchero con la app. */
  membresias: Membresia[]
  /** Las de los jugadores en cada cancha, de la más nueva a la más vieja. */
  socios: Socio[]
  compras: CompraMembresia[]
  personal: Personal[]
  solicitudes: Solicitud[]
  /** Último aviso de regreso a cada cliente. */
  avisos: Record<string, Instante>
  canchas: Cancha[]
  reservas: Reserva[]
  retas: Reta[]
  fichajes: Fichaje[]
  promociones: Promocion[]
  conversaciones: Conversacion[]
  auditoria: EventoAuditoria[]
}

/** Lo que el canchero ajusta en la pestaña Precios. */
export type Precios = Pick<Cancha, 'tarifa' | 'anticipoPct' | 'datosTransferencia'>

export type Cambio =
  | { tipo: 'editar_perfil'; datos: DatosEditables }
  | { tipo: 'crear_reserva'; reserva: Reserva }
  | { tipo: 'estado_reserva'; id: ID; estado: 'confirmada' | 'cancelada' }
  | { tipo: 'enviar_anticipo'; id: ID; metodo?: MetodoAnticipo; comprobante?: { nombre: string; url: string } }
  | { tipo: 'cobrar'; id: ID; fecha: Fecha; metodo: MetodoCobro }
  | { tipo: 'deshacer_cobro' | 'check_in' | 'liberar_dia'; id: ID; fecha: Fecha }
  | { tipo: 'no_llego'; id: ID; fecha: Fecha; valor: boolean }
  | { tipo: 'terminar_fijo'; id: ID; desde: Fecha }
  | { tipo: 'crear_reta'; reta: Reta }
  | { tipo: 'aceptar_reta'; id: ID; rival: string }
  | { tipo: 'soltar_reta'; id: ID }
  | { tipo: 'cancelar_reta'; id: ID }
  | { tipo: 'proponer_marcador'; id: ID; lado: Lado; golesLocal: number; golesRival: number }
  | { tipo: 'confirmar_marcador'; id: ID; lado: Lado }
  | { tipo: 'crear_fichaje'; fichaje: Fichaje }
  | { tipo: 'cerrar_fichaje'; id: ID }
  | { tipo: 'invitar'; id: ID }
  | { tipo: 'adherirse'; id: ID; postulacion: Postulacion }
  | { tipo: 'retirar_postulacion'; id: ID; jugadorId: ID }
  | { tipo: 'responder_postulacion'; id: ID; jugadorId: ID; aceptar: boolean }
  | { tipo: 'acceso'; entro: boolean; resumen: string }
  | { tipo: 'proponer'; id: ID; que: TipoCambioRol; objetivoId: ID; motivo: string }
  /** `demoId`: voto simulado de otro admin mientras no hay cuentas. */
  | { tipo: 'votar'; id: ID; voto: Voto; demoId?: ID }
  | { tipo: 'cancelar_solicitud'; id: ID }
  /** Un valor normal se guarda al momento; uno crítico abre una votación. */
  | { tipo: 'config'; id: ID; clave: ClaveConfig; valor: ValorConfig; motivo: string }
  /** El canchero cambia las de su cancha al momento; un admin las propone y se votan. */
  | { tipo: 'reglas_membresia'; id: ID; canchaId: ID; reglas: ReglasMembresia; motivo: string }
  | { tipo: 'vender_membresia'; id: ID; canchaId: ID; metodo: MetodoCobro; codigo: string }
  | { tipo: 'comprar_membresia'; id: ID; canchaId: ID; metodo: MetodoAnticipo; codigo: string; comprobante?: { nombre: string; url: string } }
  | { tipo: 'resolver_compra'; id: ID; aprobar: boolean }
  | { tipo: 'canjear_membresia'; id: ID }
  /** Confirma un turno apartado sin anticipo, o gratis con tokens. */
  | { tipo: 'usar_membresia'; id: ID; gratis: boolean }
  | { tipo: 'reactivar_socio'; id: ID }
  | { tipo: 'crear_cancha'; id: ID; nombre: string; formato: Formato }
  | { tipo: 'mover_lluvia'; id: ID; fecha: Fecha; destino: { id: ID; fecha: Fecha; inicio: Hora } }
  | { tipo: 'aviso_cliente'; clave: string; nombre: string }
  | { tipo: 'crear_promo'; promo: Promocion }
  | { tipo: 'promo_activa'; id: ID; activa: boolean }
  | { tipo: 'precios'; canchaId: ID; precios: Precios }
  | { tipo: 'cancha_activa'; canchaId: ID; activa: boolean }
  /** `asistencia` cambia la lista del partido; null me quita de ella. */
  | { tipo: 'mensaje'; conversacionId: ID; mensaje: Mensaje; asistencia?: Asistencia | null }
  | { tipo: 'declinar_reto'; conversacionId: ID }
  | { tipo: 'leer_chat'; conversacionId: ID }

export type Actor = Pick<EventoAuditoria, 'actorId' | 'actorRol'>
export type Accion = Cambio & { actor: Actor; ahora: Date }

const editar = <T extends { id: ID }>(lista: T[], id: ID, cambio: Partial<T>) =>
  lista.map((x) => (x.id === id ? { ...x, ...cambio } : x))

/** Las otras canchas abiertas con la misma membresía. */
export function abiertasDe(d: Pick<Datos, 'canchas' | 'membresias'>, canchaId: ID): number {
  const ids = d.membresias.find((m) => m.canchaIds.includes(canchaId))?.canchaIds ?? []
  return d.canchas.filter((c) => c.activa && c.id !== canchaId && ids.includes(c.id)).length
}

/** Publica un valor y deja su registro en el historial. */
function conConfig(d: Datos, id: ID, clave: ClaveConfig, valor: ValorConfig, a: { actor: Actor; ahora: Date }, solicitudId?: ID): Datos {
  const cambio: CambioConfig = Object.freeze({ id, clave, antes: d.config[clave], despues: valor, solicitudId, porId: a.actor.actorId, en: a.ahora.toISOString() })
  return { ...d, config: { ...d.config, [clave]: valor }, historialConfig: [cambio, ...d.historialConfig] }
}

/** Quien no llega pierde la membresía de esa cancha, los tokens y la racha. */
function revocar(d: Datos, r: Reserva, fecha: Fecha, ahora: Date): Datos {
  const s = r.jugadorId && socioDe(d.socios, r.canchaId, r.jugadorId, ahora)
  if (!s || !s.revocaNoShow || new Date(s.desde) > new Date(`${fecha}T${r.inicio}:00`)) return d
  const { jugador } = d.perfiles
  const suyo = jugador.id === s.jugadorId
  const perdida = { reservaId: r.id, fecha, tokens: s.tokens, racha: suyo ? jugador.racha : 0, rachaDesde: suyo ? jugador.rachaDesde : undefined }
  return {
    ...d,
    socios: editar(d.socios, s.id, { estado: 'revocada', tokens: 0, perdida }),
    // Lo que tenía apartado sin anticipo gracias a ella se suelta.
    reservas: d.reservas.map((x) => (x.canchaId === r.canchaId && x.jugadorId === s.jugadorId && x.estado === 'hold_5m' && x.anticipo.monto === 0 ? { ...x, estado: 'cancelada' } : x)),
    perfiles: suyo ? { ...d.perfiles, jugador: { ...jugador, racha: 0, rachaDesde: ahora.toISOString() } } : d.perfiles,
  }
}

/** La falta se marcó por error: todo vuelve a como estaba, salvo que ya haya comprado otra. */
function devolver(d: Datos, r: Reserva, fecha: Fecha, ahora: Date): Datos {
  const s = d.socios.find((x) => x.estado === 'revocada' && x.perdida?.reservaId === r.id && x.perdida.fecha === fecha)
  if (!s?.perdida || socioDe(d.socios, s.canchaId, s.jugadorId, ahora)) return d
  const { tokens, racha, rachaDesde } = s.perdida
  const { jugador } = d.perfiles
  return {
    ...d,
    socios: editar(d.socios, s.id, { estado: 'activa', tokens, perdida: undefined }),
    perfiles: jugador.id === s.jugadorId ? { ...d.perfiles, jugador: { ...jugador, racha, rachaDesde } } : d.perfiles,
  }
}

function aplicar(d: Datos, s: Solicitud, a: { actor: Actor; ahora: Date }): Datos {
  if (s.tipo === 'config') return conConfig(d, `h-${s.id}`, s.clave, s.valor, a, s.id)
  if (s.tipo === 'reglas_cancha') return { ...d, canchas: editar(d.canchas, s.canchaId, { membresia: s.valor }) }
  const cargo = ({ nombrar_admin: 'admin', quitar_admin: 'sin_cargo', nombrar_canchero: 'canchero', quitar_canchero: 'sin_cargo' } as Partial<Record<Solicitud['tipo'], Personal['cargo']>>)[s.tipo]
  const personal = cargo ? editar(d.personal, s.objetivoId, { cargo }) : d.personal
  if (s.tipo === 'nombrar_admin' || s.tipo === 'quitar_admin') return { ...d, personal }
  if (s.tipo === 'nombrar_canchero') {
    const venceEn = new Date(+a.ahora + d.config['reglas.membresia_dias'] * 86_400_000).toISOString()
    const anterior = d.membresias.find((m) => m.cancheroId === s.objetivoId)
    return { ...d, personal, membresias: anterior ? editar(d.membresias, anterior.id, { estado: 'activa', venceEn }) : [...d.membresias, { id: `k-${s.id}`, cancheroId: s.objetivoId, canchaIds: [], estado: 'activa', venceEn }] }
  }
  const activa = s.tipo === 'reactivar_membresia'
  const mias = d.membresias.filter((m) => m.cancheroId === s.objetivoId)
  return {
    ...d,
    personal,
    membresias: d.membresias.map((m) => (mias.includes(m) ? { ...m, estado: activa ? 'activa' : 'suspendida' } : m)),
    // Al suspender se cierra la cancha; al reactivar la abre su canchero cuando esté listo.
    canchas: activa ? d.canchas : d.canchas.map((c) => (mias.some((m) => m.canchaIds.includes(c.id)) ? { ...c, activa: false } : c)),
  }
}

/** Por aquí pasa todo lo que se escribe en la app, así que aquí se limpia. */
export function reductor(d: Datos, accion: Accion): Datos {
  const a = limpiarTodo(accion)
  const auditar = (siguiente: Datos, accion: AccionAuditada, entidad: EntidadAuditada, entidadId: ID, resumen: string): Datos => ({
    ...siguiente,
    auditoria: [
      Object.freeze({ id: `a-${d.auditoria.length + 1}`, ...a.actor, accion, entidad, entidadId, resumen, ocurridoEn: a.ahora.toISOString() }),
      ...d.auditoria,
    ],
  })
  const quien = (id: ID) => d.reservas.find((r) => r.id === id)?.contacto.nombre ?? ''
  const cancha = (id: ID) => d.canchas.find((c) => c.id === id)?.nombre ?? ''
  const esMia = (id: ID) => a.actor.actorRol === 'anfitrion' && d.canchas.some((c) => c.id === id && c.anfitrionId === a.actor.actorId)

  switch (a.tipo) {
    case 'editar_perfil': {
      const { actorId, actorRol } = a.actor
      // Campo por campo: nada más del perfil se puede cambiar por aquí, y menos el rol.
      const { nombre, avatarUrl, zona, edad, telefono } = a.datos
      const perfiles = { ...d.perfiles, [actorRol]: { ...d.perfiles[actorRol], nombre, avatarUrl, zona, edad, telefono: telefono ?? d.perfiles[actorRol].telefono } }
      return auditar({ ...d, perfiles }, 'actualizar', 'perfil', actorId, 'Actualizó su perfil')
    }
    case 'crear_reserva': {
      // Última barrera local contra la doble reserva. La garantía real va en el servidor.
      if (hayChoque(d.reservas, a.reserva, a.ahora)) return d
      let r = a.reserva
      const suCancha = d.canchas.find((c) => c.id === r.canchaId)
      if (r.origen === 'app' && r.jugadorId && suCancha) {
        const acceso = accesoA(suCancha, d.socios, r.jugadorId, anticipoPct(d.config, suCancha.anticipoPct), a.ahora, new Date(`${r.fecha}T${r.inicio}:00`))
        if (!acceso.socio && !acceso.apartar) return d
        r = { ...r, anticipo: { ...r.anticipo, monto: anticipoDe(r.total, acceso.pct) } }
      }
      const verbo = r.estado === 'bloqueada' ? 'Bloqueó' : r.estado === 'hold_5m' ? 'Apartó' : 'Reservó'
      return auditar({ ...d, reservas: [...d.reservas, r] }, 'crear', 'reserva', r.id, `${verbo} ${cancha(r.canchaId)} a las ${r.inicio}`)
    }
    case 'estado_reserva': {
      const r = d.reservas.find((x) => x.id === a.id)
      if (!r || r.estado === a.estado) return d
      // Cancelar un partido gratis devuelve los tokens.
      const socios = a.estado === 'cancelada' && r.gratis ? d.socios.map((s) => (s.id === r.socioId && s.estado === 'activa' ? { ...s, tokens: s.tokens + s.meta } : s)) : d.socios
      return auditar(
        { ...d, socios, reservas: editar(d.reservas, a.id, { estado: a.estado, venceEn: undefined }) },
        a.estado === 'confirmada' ? 'confirmar' : 'cancelar', 'reserva', a.id,
        `${a.estado === 'confirmada' ? 'Confirmó' : 'Canceló'} la reserva de ${quien(a.id)}${socios !== d.socios ? '. Recuperó los tokens del partido gratis' : ''}`,
      )
    }
    case 'enviar_anticipo': {
      const r = d.reservas.find((x) => x.id === a.id)
      if (!r || estadoActual(r, a.ahora) !== 'hold_5m') return d
      // La tarjeta confirma al instante; la transferencia espera a que el canchero revise.
      const estado = a.metodo === 'tarjeta' ? 'confirmada' : 'pendiente_comprobante'
      return auditar(
        { ...d, reservas: editar(d.reservas, a.id, { estado, venceEn: undefined, anticipo: { ...r.anticipo, metodo: a.metodo, comprobante: a.comprobante } }) },
        a.metodo ? 'registrar_pago' : 'actualizar', 'reserva', a.id,
        a.metodo ? `${quien(a.id)} envió el anticipo por ${a.metodo}` : `${quien(a.id)} pidió confirmar su reserva`,
      )
    }
    case 'cobrar':
    case 'deshacer_cobro':
    case 'check_in':
    case 'no_llego':
    case 'liberar_dia': {
      const r = d.reservas.find((x) => x.id === a.id)
      const nueva =
        !r ? undefined
        : a.tipo === 'cobrar' ? cobrar(r, a.fecha, a.metodo, a.ahora)
        : a.tipo === 'deshacer_cobro' ? deshacerCobro(r, a.fecha)
        : a.tipo === 'check_in' ? checkIn(r, a.fecha, a.ahora)
        : a.tipo === 'no_llego' ? marcarNoLlego(r, a.fecha, a.valor, a.ahora)
        : liberarDia(r, a.fecha)
      if (!r || !nueva || nueva === r) return d
      const nombre = r.contacto.nombre
      const cobro = nueva.dias?.[a.fecha]?.cobro
      const resumen =
        a.tipo === 'cobrar' ? `Cobró ${dinero(cobro?.monto ?? 0)} a ${nombre} en ${a.metodo}`
        : a.tipo === 'deshacer_cobro' ? `Deshizo el cobro de ${nombre}`
        : a.tipo === 'check_in' ? `Marcó la llegada de ${nombre}`
        : a.tipo === 'no_llego' ? `${a.valor ? 'Marcó' : 'Quitó'} que ${nombre} no llegó`
        : `Liberó una semana del turno fijo de ${nombre}`
      const jugador = d.perfiles.jugador
      // Cada partido jugado da XP y, con membresía en esa cancha, un token. El gratis no da token.
      const socio = a.tipo === 'check_in' && !r.gratis && r.jugadorId ? socioDe(d.socios, r.canchaId, r.jugadorId, a.ahora) : undefined
      const conSocio = a.tipo === 'no_llego' ? (a.valor ? revocar : devolver)(d, r, a.fecha, a.ahora) : socio ? { ...d, socios: editar(d.socios, socio.id, { tokens: socio.tokens + 1 }) } : d
      const perfiles = a.tipo === 'check_in' && r.jugadorId === jugador.id
        ? { ...d.perfiles, jugador: { ...jugador, partidosJugados: jugador.partidosJugados + 1,
            xp: jugador.xp + d.config['reglas.xp_partido'] + (marcas(jugador, d.retas).racha >= d.config['reglas.racha_meta'] ? d.config['reglas.xp_racha'] : 0) } }
        : conSocio.perfiles
      const antes = d.socios.find((s, i) => s !== conSocio.socios[i])
      const despues = conSocio.socios.find((s) => s.id === antes?.id)
      const nota = !antes || !despues ? '' : despues.estado === 'revocada' ? `. Perdió su membresía y ${antes.tokens} tokens` : antes.estado === 'revocada' ? `. Recuperó su membresía y ${despues.tokens} tokens` : `. Sumó 1 token (${despues.tokens}/${despues.meta})`
      return auditar(
        { ...conSocio, perfiles, reservas: conSocio.reservas.map((x) => (x.id === a.id ? nueva : x)) },
        a.tipo === 'cobrar' || a.tipo === 'deshacer_cobro' ? 'registrar_pago' : a.tipo === 'liberar_dia' ? 'cancelar' : 'actualizar', 'reserva', a.id, resumen + nota,
      )
    }
    case 'terminar_fijo':
      return auditar({ ...d, reservas: editar(d.reservas, a.id, { hasta: a.desde }) }, 'cancelar', 'reserva', a.id, `Terminó el turno fijo de ${quien(a.id)}`)
    case 'crear_reta':
      return auditar({ ...d, retas: [a.reta, ...d.retas] }, 'crear', 'reta', a.reta.id, `${a.reta.equipoLocal} publicó una reta`)
    case 'aceptar_reta':
      return auditar({ ...d, retas: editar(d.retas, a.id, { estado: 'aceptada', equipoRival: a.rival }) }, 'aceptar', 'reta', a.id, `${a.rival} aceptó una reta`)
    case 'soltar_reta':
      return auditar({ ...d, retas: editar(d.retas, a.id, { estado: 'busca_rival', equipoRival: undefined }) }, 'cancelar', 'reta', a.id, 'La reta volvió a buscar rival')
    case 'cancelar_reta':
      return auditar({ ...d, retas: editar(d.retas, a.id, { estado: 'cancelada' }) }, 'cancelar', 'reta', a.id, 'Canceló una reta')
    case 'proponer_marcador':
    case 'confirmar_marcador': {
      const r = d.retas.find((x) => x.id === a.id)
      if (!r) return d
      const nueva = a.tipo === 'proponer_marcador' ? proponerMarcador(r, a.lado, a.golesLocal, a.golesRival, a.ahora) : confirmarMarcador(r, a.lado, a.ahora)
      if (nueva === r || !nueva.acta) return d
      const equipo = a.lado === 'local' ? r.equipoLocal : r.equipoRival
      const marcador = `${nueva.acta.golesLocal}-${nueva.acta.golesRival}`
      return auditar(
        { ...d, retas: d.retas.map((x) => (x.id === a.id ? nueva : x)) },
        a.tipo === 'proponer_marcador' ? 'actualizar' : 'confirmar', 'reta', a.id,
        `${equipo} ${a.tipo === 'proponer_marcador' ? 'envió' : 'confirmó'} el marcador ${marcador}`,
      )
    }
    case 'cerrar_fichaje':
      return auditar({ ...d, fichajes: editar(d.fichajes, a.id, { estado: 'cerrado' }) }, 'cancelar', 'fichaje', a.id, 'Retiró un aviso de fichajes')
    case 'invitar':
      return auditar({ ...d, fichajes: d.fichajes.map((f) => (f.id === a.id && f.tipo === 'disponible' ? { ...f, invitado: true } : f)) }, 'actualizar', 'fichaje', a.id, 'Invitó a un jugador disponible')
    case 'adherirse':
    case 'retirar_postulacion':
    case 'responder_postulacion': {
      const f = d.fichajes.find((x) => x.id === a.id)
      if (f?.tipo !== 'refuerzo') return d
      if (a.tipo === 'adherirse' && (f.estado !== 'abierto' || cuposLibres(f) === 0 || f.postulaciones.some((p) => p.jugadorId === a.postulacion.jugadorId))) return d
      const nuevo =
        a.tipo === 'adherirse' ? { ...f, postulaciones: [...f.postulaciones, a.postulacion] }
        : a.tipo === 'retirar_postulacion' ? { ...f, estado: cuposLibres(f) === 0 ? ('abierto' as const) : f.estado, postulaciones: f.postulaciones.filter((p) => p.jugadorId !== a.jugadorId) }
        : responderPostulacion(f, a.jugadorId, a.aceptar)
      const resumen =
        a.tipo === 'adherirse' ? `${a.postulacion.nombre} quiere reforzar a ${f.titulo}`
        : a.tipo === 'retirar_postulacion' ? `Un jugador ya no refuerza a ${f.titulo}`
        : `${f.titulo} ${a.aceptar ? 'aceptó' : 'rechazó'} un refuerzo`
      return auditar({ ...d, fichajes: d.fichajes.map((x) => (x.id === a.id ? nuevo : x)) }, 'actualizar', 'fichaje', a.id, resumen)
    }
    case 'crear_fichaje':
      return auditar({ ...d, fichajes: [a.fichaje, ...d.fichajes] }, 'crear', 'fichaje', a.fichaje.id, `${a.fichaje.titulo} publicó un fichaje`)
    case 'acceso':
      return auditar(d, a.entro ? 'acceso' : 'acceso_fallido', 'panel', 'creador', a.resumen)
    case 'proponer': {
      const persona = d.personal.find((p) => p.id === a.objetivoId)
      const suspendida = d.membresias.find((m) => m.cancheroId === a.objetivoId)?.estado === 'suspendida'
      const repetida = d.solicitudes.some((s) => s.estado === 'abierta' && 'objetivoId' in s && s.objetivoId === a.objetivoId)
      if (a.actor.actorRol !== 'admin' || !persona || repetida || !propuestasPara(persona, suspendida).includes(a.que)) return d
      // Proponer cuenta como el primer voto a favor.
      const base: Solicitud = { id: a.id, tipo: a.que, objetivoId: a.objetivoId, motivo: a.motivo, propuestaPor: a.actor.actorId, votos: {}, estado: 'abierta', creadaEn: a.ahora.toISOString() }
      const s = votar(base, d.personal, a.actor.actorId, 'si', a.ahora, d.config['seguridad.quorum'])
      if (s === base) return d
      const siguiente = { ...d, solicitudes: [s, ...d.solicitudes] }
      return auditar(s.estado === 'aprobada' ? aplicar(siguiente, s, a) : siguiente, 'proponer', 'solicitud', s.id, `Propuso: ${SOLICITUD[a.que]}, ${persona.nombre} (${s.motivo})`)
    }
    case 'votar': {
      const s = d.solicitudes.find((x) => x.id === a.id)
      if (a.actor.actorRol !== 'admin' || !s) return d
      const quien = a.demoId ?? a.actor.actorId
      const nueva = votar(s, d.personal, quien, a.voto, a.ahora, d.config['seguridad.quorum'])
      if (nueva === s) return d
      const asunto = asuntoDe(s, d.personal, d.canchas).join(', ')
      const fin = nueva.estado === 'abierta' ? '' : ` Quedó ${nueva.estado}.`
      const siguiente = { ...d, solicitudes: d.solicitudes.map((x) => (x.id === s.id ? nueva : x)) }
      return auditar(nueva.estado === 'aprobada' ? aplicar(siguiente, nueva, a) : siguiente, 'votar', 'solicitud', s.id, `${nombreDe(quien, d.personal)}${a.demoId ? ' (demostración)' : ''} votó ${a.voto === 'si' ? 'a favor' : 'en contra'}: ${asunto}.${fin}`)
    }
    case 'cancelar_solicitud': {
      const s = d.solicitudes.find((x) => x.id === a.id)
      if (a.actor.actorRol !== 'admin' || !s || !puedeCancelar(s, a.actor.actorId, d.personal)) return d
      return auditar({ ...d, solicitudes: d.solicitudes.map((x) => (x.id === s.id ? { ...x, estado: 'cancelada', resueltaEn: a.ahora.toISOString() } : x)) }, 'cancelar', 'solicitud', s.id, `Retiró la solicitud: ${asuntoDe(s, d.personal, d.canchas).join(', ')}`)
    }
    case 'config': {
      const antes = d.config[a.clave]
      if (problemaConjunto({ ...d.config, [a.clave]: a.valor } as Config)) return d
      const valor = problemaConfig(a.clave, a.valor) ? antes : limpiar(a.clave, a.valor)
      if (a.actor.actorRol !== 'admin' || igual(valor, antes)) return d
      const que = `${CATALOGO[a.clave].etiqueta}, ${mostrar(a.clave, antes)} → ${mostrar(a.clave, valor)}`
      if (!definicion(a.clave).critica) return auditar(conConfig(d, a.id, a.clave, valor, a), 'actualizar', 'config', a.clave, `Cambió: ${que}`)
      if (d.solicitudes.some((s) => s.estado === 'abierta' && s.tipo === 'config' && s.clave === a.clave)) return d
      const base: Solicitud = { id: a.id, tipo: 'config', clave: a.clave, antes, valor, motivo: a.motivo, propuestaPor: a.actor.actorId, votos: {}, estado: 'abierta', creadaEn: a.ahora.toISOString() }
      const s = votar(base, d.personal, a.actor.actorId, 'si', a.ahora, d.config['seguridad.quorum'])
      return s === base ? d : auditar({ ...d, solicitudes: [s, ...d.solicitudes] }, 'proponer', 'solicitud', s.id, `Propuso: ${que}`)
    }
    case 'reglas_membresia': {
      const c = d.canchas.find((x) => x.id === a.canchaId)
      if (!c || problemaReglas(a.reglas) || igual(c.membresia, a.reglas)) return d
      const que = `membresía de ${c.nombre}, ${diferencias(c.membresia, a.reglas)}`
      if (esMia(c.id)) return auditar({ ...d, canchas: editar(d.canchas, c.id, { membresia: a.reglas }) }, 'actualizar', 'cancha', c.id, `Cambió: ${que}`)
      if (a.actor.actorRol !== 'admin' || d.solicitudes.some((s) => s.estado === 'abierta' && s.tipo === 'reglas_cancha' && s.canchaId === c.id)) return d
      const base: Solicitud = { id: a.id, tipo: 'reglas_cancha', canchaId: c.id, antes: c.membresia, valor: a.reglas, motivo: a.motivo, propuestaPor: a.actor.actorId, votos: {}, estado: 'abierta', creadaEn: a.ahora.toISOString() }
      const s = votar(base, d.personal, a.actor.actorId, 'si', a.ahora, d.config['seguridad.quorum'])
      return s === base ? d : auditar({ ...d, solicitudes: [s, ...d.solicitudes] }, 'proponer', 'solicitud', s.id, `Propuso: ${que}`)
    }
    case 'vender_membresia':
    case 'comprar_membresia': {
      const c = d.canchas.find((x) => x.id === a.canchaId)
      const enCaja = a.tipo === 'vender_membresia'
      if (!c?.membresia.activa || d.compras.some((x) => x.id === a.id || x.codigo === a.codigo)) return d
      const { actorId, actorRol } = a.actor
      if (enCaja ? !esMia(c.id) : actorRol !== 'jugador' || !c.activa || compraAbierta(d.compras, c.id, actorId) || socioDe(d.socios, c.id, actorId, a.ahora)) return d
      const pagada = enCaja || a.metodo === 'tarjeta'
      const en = a.ahora.toISOString()
      // Precio, vigencia y tokens salen de la cancha y se quedan así para esta compra.
      const compra: CompraMembresia = {
        id: a.id, canchaId: c.id, jugadorId: enCaja ? undefined : actorId, nombre: enCaja ? undefined : d.perfiles.jugador.nombre, metodo: a.metodo, monto: c.membresia.precio, dias: c.membresia.dias,
        tokens: c.membresia.tokens, revocaNoShow: c.membresia.revocaNoShow, estado: pagada ? 'lista' : 'pendiente', codigo: a.codigo, comprobante: enCaja ? undefined : a.comprobante, creadaEn: en, pagadaEn: pagada ? en : undefined,
      }
      return auditar({ ...d, compras: [compra, ...d.compras] }, 'registrar_pago', 'socio', a.id, `${enCaja ? 'Vendió' : 'Compró'} una membresía de ${c.nombre} por ${dinero(compra.monto)} en ${a.metodo}`)
    }
    case 'resolver_compra': {
      const c = d.compras.find((x) => x.id === a.id)
      // Una compra pendiente se valida o se rechaza. Un QR de caja sin usar se puede anular.
      if (!c || !esMia(c.canchaId) || !(c.estado === 'pendiente' || (c.estado === 'lista' && !a.aprobar && !c.jugadorId))) return d
      const cambio: Partial<CompraMembresia> = a.aprobar ? { estado: 'lista', pagadaEn: a.ahora.toISOString() } : { estado: 'anulada' }
      return auditar({ ...d, compras: editar(d.compras, c.id, cambio) }, a.aprobar ? 'confirmar' : 'cancelar', 'socio', c.id, a.aprobar ? `Validó el pago de la membresía de ${c.nombre}` : c.nombre ? `Rechazó el pago de la membresía de ${c.nombre}` : 'Anuló un QR de membresía')
    }
    case 'canjear_membresia': {
      const c = d.compras.find((x) => x.id === a.id)
      const { id, nombre } = d.perfiles.jugador
      if (a.actor.actorRol !== 'jugador' || !c || problemaCanje(c, d.socios, id, a.ahora)) return d
      const socio: Socio = {
        id: `so-${c.id}`, canchaId: c.canchaId, jugadorId: id, nombre, compraId: c.id, estado: 'activa', desde: a.ahora.toISOString(),
        venceEn: new Date(+a.ahora + c.dias * 86_400_000).toISOString(), tokens: 0, meta: c.tokens, revocaNoShow: c.revocaNoShow,
      }
      return auditar({ ...d, socios: [socio, ...d.socios], compras: editar(d.compras, c.id, { estado: 'canjeada', jugadorId: id, nombre }) }, 'activar', 'socio', socio.id, `${nombre} activó su membresía de ${cancha(c.canchaId)}`)
    }
    case 'usar_membresia': {
      const r = d.reservas.find((x) => x.id === a.id)
      if (!r?.jugadorId || r.jugadorId !== a.actor.actorId || estadoActual(r, a.ahora) !== 'hold_5m') return d
      const s = socioDe(d.socios, r.canchaId, r.jugadorId, a.ahora, new Date(`${r.fecha}T${r.inicio}:00`))
      if (!s || (a.gratis && partidosGratis(s) === 0)) return d
      return auditar(
        {
          ...d,
          socios: a.gratis ? editar(d.socios, s.id, { tokens: s.tokens - s.meta }) : d.socios,
          reservas: editar(d.reservas, r.id, { estado: 'confirmada', venceEn: undefined, anticipo: { monto: 0 }, socioId: s.id, ...(a.gratis && { gratis: true, total: 0 }) }),
        },
        'confirmar', 'reserva', r.id, `${r.contacto.nombre} reservó con su membresía${a.gratis ? `: canjeó ${s.meta} tokens por un partido gratis` : ''}`,
      )
    }
    case 'reactivar_socio': {
      const s = d.socios.find((x) => x.id === a.id)
      if (!s || !esMia(s.canchaId) || s.estado !== 'revocada' || new Date(s.venceEn) <= a.ahora || socioDe(d.socios, s.canchaId, s.jugadorId, a.ahora)) return d
      return auditar({ ...d, socios: editar(d.socios, s.id, { estado: 'activa', perdida: undefined }) }, 'activar', 'socio', s.id, `Reactivó la membresía de ${s.nombre}`)
    }
    case 'crear_cancha': {
      const mias = d.canchas.filter((c) => c.anfitrionId === a.actor.actorId)
      const membresia = d.membresias.find((m) => m.cancheroId === a.actor.actorId)
      const nombre = a.nombre.trim()
      if (a.actor.actorRol !== 'anfitrion' || !mias[0] || !membresia || !vigente(membresia, a.ahora) || mias.length >= d.config['reglas.tope_canchas'] || !nombre || nombre.length > 80) return d
      // Copia precios y horarios de la primera. Nace cerrada para que su dueño la revise antes.
      const nueva: Cancha = { ...mias[0], id: a.id, nombre, formato: a.formato, activa: false, membresia: { ...mias[0].membresia, tokens: d.config['reglas.cupon_meta'] } }
      return auditar({ ...d, canchas: [...d.canchas, nueva], membresias: editar(d.membresias, membresia.id, { canchaIds: [...membresia.canchaIds, a.id] }) }, 'crear', 'cancha', a.id, `Agregó la cancha ${nombre}`)
    }
    case 'mover_lluvia': {
      const r = d.reservas.find((x) => x.id === a.id)
      const { destino } = a
      const turno = r && movibles([r], a.fecha, 0)[0]
      if (!r || !turno || yaEmpezo(destino.fecha, destino.inicio, a.ahora)) return d
      if (!d.config['reglas.lluvia_activa'] || destino.fecha > sumarDias(aFecha(a.ahora), d.config['reglas.lluvia_dias'])) return d
      const [vieja, nueva] = moverPorLluvia(r, a.fecha, { ...destino, codigo: codigoLibre(d.reservas, r.canchaId, destino.fecha, a.ahora) }, a.ahora)
      const resto = d.reservas.map((x) => (x.id === r.id ? vieja : x))
      if (hayChoque(resto, nueva, a.ahora)) return d
      const cuando = `${diaRelativo(destino.fecha, aFecha(a.ahora))}, ${destino.inicio}`
      const texto = rellenar(d.config['reglas.lluvia_mensaje'], { cuando, codigo: nueva.codigo ?? '' })
      const conversaciones = d.conversaciones.map((c) => {
        // El jugador se entera por el chat y el partido de su equipo cambia de fecha.
        if (c.tipo === 'canchero') return r.jugadorId === d.perfiles.jugador.id ? agregarMensaje(c, { id: `lluvia-${nueva.id}`, autorId: a.actor.actorId, texto, enviadoEn: a.ahora.toISOString() }, 'anfitrion') : c
        return c.partido?.reservaId === r.id ? ({ ...c, partido: { ...c.partido, fecha: destino.fecha, hora: destino.inicio, reservaId: nueva.id } } as Conversacion) : c
      })
      return auditar({ ...d, conversaciones, reservas: [...resto, nueva] }, 'actualizar', 'reserva', r.id, `Movió por lluvia el turno de ${r.contacto.nombre} a ${destino.fecha}, ${destino.inicio}`)
    }
    case 'aviso_cliente':
      return auditar({ ...d, avisos: { ...d.avisos, [a.clave]: a.ahora.toISOString() } }, 'actualizar', 'cliente', a.clave, `Mandó aviso de regreso a ${a.nombre}`)
    case 'crear_promo': {
      const p = a.promo
      const libre = !reservaEn(d.reservas, p.canchaId, p.fecha, p.inicio, a.ahora) && !yaEmpezo(p.fecha, p.inicio, a.ahora)
      if (!libre || !d.config['precios.descuentos'].includes(p.descuentoPct)) return d
      // Una sola oferta por horario: la nueva reemplaza a la anterior.
      const otras = d.promociones.filter((x) => !(x.canchaId === p.canchaId && x.fecha === p.fecha && x.inicio === p.inicio))
      return auditar({ ...d, promociones: [p, ...otras] }, 'crear', 'promocion', p.id, `Lanzó una oferta de −${p.descuentoPct}% en ${cancha(p.canchaId)}`)
    }
    case 'promo_activa':
      return auditar({ ...d, promociones: editar(d.promociones, a.id, { activa: a.activa }) }, a.activa ? 'activar' : 'pausar', 'promocion', a.id, `${a.activa ? 'Activó' : 'Pausó'} una promoción`)
    case 'precios':
      if (Math.min(a.precios.tarifa.base, a.precios.tarifa.noche) < d.config['precios.hora_minima'] || a.precios.anticipoPct < d.config['precios.anticipo_minimo']) return d
      return auditar({ ...d, canchas: editar(d.canchas, a.canchaId, a.precios) }, 'actualizar', 'cancha', a.canchaId, `Cambió los precios de ${cancha(a.canchaId)}`)
    case 'cancha_activa':
      // Con la membresía suspendida o vencida la cancha no se puede abrir.
      if (a.activa && !membresiaVigente(d.membresias, a.canchaId, a.ahora)) return d
      if (a.activa && abiertasDe(d, a.canchaId) >= d.config['reglas.tope_canchas']) return d
      return auditar({ ...d, canchas: editar(d.canchas, a.canchaId, { activa: a.activa }) }, a.activa ? 'activar' : 'pausar', 'cancha', a.canchaId, `${a.activa ? 'Abrió' : 'Cerró'} ${cancha(a.canchaId)}`)
    case 'mensaje':
      return { ...d, conversaciones: d.conversaciones.map((c) => (c.id === a.conversacionId ? agregarMensaje(c, a.mensaje, a.actor.actorRol, a.asistencia) : c)) }
    case 'declinar_reto':
      return { ...d, conversaciones: d.conversaciones.map((c) => (c.id === a.conversacionId && c.tipo === 'reta' ? { ...c, retoDeclinado: true } : c)) }
    case 'leer_chat': {
      const lado = a.actor.actorRol === 'anfitrion' ? 'anfitrion' : 'jugador'
      return { ...d, conversaciones: d.conversaciones.map((c) => (c.id === a.conversacionId ? { ...c, sinLeer: { ...c.sinLeer, [lado]: 0 } } : c)) }
    }
  }
}
