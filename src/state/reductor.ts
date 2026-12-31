import { estadoActual, hayChoque } from '../lib/agenda'
import { agregarMensaje } from '../lib/chat'
import { confirmarMarcador, cuposLibres, proponerMarcador, responderPostulacion } from '../lib/equipos'
import type {
  AccionAuditada, Asistencia, Cancha, Conversacion, DatosEditables, EntidadAuditada, EventoAuditoria, Fichaje, ID, Lado, Mensaje, MetodoAnticipo, Perfil, Postulacion, Promocion, Reserva, Reta, Rol, Tarifa,
} from '../types/app'

export interface Datos {
  /** Una cuenta de demostración por rol. */
  perfiles: Record<Rol, Perfil>
  canchas: Cancha[]
  reservas: Reserva[]
  retas: Reta[]
  fichajes: Fichaje[]
  promociones: Promocion[]
  conversaciones: Conversacion[]
  auditoria: EventoAuditoria[]
}

export type Cambio =
  | { tipo: 'editar_perfil'; datos: DatosEditables }
  | { tipo: 'crear_reserva'; reserva: Reserva }
  | { tipo: 'estado_reserva'; id: ID; estado: 'confirmada' | 'cancelada' }
  | { tipo: 'enviar_anticipo'; id: ID; metodo?: MetodoAnticipo; comprobante?: { nombre: string; url: string } }
  | { tipo: 'pago_reserva'; id: ID; pagada: boolean }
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
  | { tipo: 'promo_activa'; id: ID; activa: boolean }
  | { tipo: 'tarifa'; canchaId: ID; tarifa: Tarifa }
  | { tipo: 'cancha_activa'; canchaId: ID; activa: boolean }
  /** `asistencia` cambia la lista del partido; null me quita de ella. */
  | { tipo: 'mensaje'; conversacionId: ID; mensaje: Mensaje; asistencia?: Asistencia | null }
  | { tipo: 'declinar_reto'; conversacionId: ID }
  | { tipo: 'leer_chat'; conversacionId: ID }

export type Actor = Pick<EventoAuditoria, 'actorId' | 'actorRol'>
export type Accion = Cambio & { actor: Actor; ahora: Date }

const editar = <T extends { id: ID }>(lista: T[], id: ID, cambio: Partial<T>) =>
  lista.map((x) => (x.id === id ? { ...x, ...cambio } : x))

export function reductor(d: Datos, a: Accion): Datos {
  const auditar = (siguiente: Datos, accion: AccionAuditada, entidad: EntidadAuditada, entidadId: ID, resumen: string): Datos => ({
    ...siguiente,
    auditoria: [
      { id: `a-${d.auditoria.length + 1}`, ...a.actor, accion, entidad, entidadId, resumen, ocurridoEn: a.ahora.toISOString() },
      ...d.auditoria,
    ],
  })
  const quien = (id: ID) => d.reservas.find((r) => r.id === id)?.contacto.nombre ?? ''
  const cancha = (id: ID) => d.canchas.find((c) => c.id === id)?.nombre ?? ''

  switch (a.tipo) {
    case 'editar_perfil': {
      const { actorId, actorRol } = a.actor
      // Campo por campo: nada más del perfil se puede cambiar por aquí, y menos el rol.
      const { nombre, avatarUrl, zona, edad } = a.datos
      const perfiles = { ...d.perfiles, [actorRol]: { ...d.perfiles[actorRol], nombre, avatarUrl, zona, edad } }
      return auditar({ ...d, perfiles }, 'actualizar', 'perfil', actorId, 'Actualizó su perfil')
    }
    case 'crear_reserva': {
      // Última barrera local contra la doble reserva. La garantía real va en el servidor.
      if (hayChoque(d.reservas, a.reserva, a.ahora)) return d
      const r = a.reserva
      const verbo = r.estado === 'bloqueada' ? 'Bloqueó' : r.estado === 'hold_5m' ? 'Apartó' : 'Reservó'
      return auditar({ ...d, reservas: [...d.reservas, r] }, 'crear', 'reserva', r.id, `${verbo} ${cancha(r.canchaId)} a las ${r.inicio}`)
    }
    case 'estado_reserva':
      return auditar(
        { ...d, reservas: editar(d.reservas, a.id, { estado: a.estado, venceEn: undefined }) },
        a.estado === 'confirmada' ? 'confirmar' : 'cancelar', 'reserva', a.id,
        `${a.estado === 'confirmada' ? 'Confirmó' : 'Canceló'} la reserva de ${quien(a.id)}`,
      )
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
    case 'pago_reserva':
      return auditar(
        { ...d, reservas: editar(d.reservas, a.id, { pago: a.pagada ? 'pagada' : 'sin_pagar' }) },
        'registrar_pago', 'reserva', a.id, `${a.pagada ? 'Registró' : 'Quitó'} el pago de ${quien(a.id)}`,
      )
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
    case 'promo_activa':
      return auditar({ ...d, promociones: editar(d.promociones, a.id, { activa: a.activa }) }, a.activa ? 'activar' : 'pausar', 'promocion', a.id, `${a.activa ? 'Activó' : 'Pausó'} una promoción`)
    case 'tarifa':
      return auditar({ ...d, canchas: editar(d.canchas, a.canchaId, { tarifa: a.tarifa }) }, 'actualizar', 'cancha', a.canchaId, `Cambió los precios de ${cancha(a.canchaId)}`)
    case 'cancha_activa':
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
