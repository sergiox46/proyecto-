import type { ID, Personal, Solicitud, TipoSolicitud, Voto } from '../types/app'

export const SOLICITUD: Record<TipoSolicitud, string> = {
  suspender_membresia: 'Suspender membresía', reactivar_membresia: 'Reactivar membresía', nombrar_admin: 'Nombrar admin', quitar_admin: 'Quitar admin',
}
export const MOTIVOS: Record<TipoSolicitud, string[]> = {
  suspender_membresia: ['Falta de pago', 'Quejas de jugadores', 'La cancha cerró'],
  reactivar_membresia: ['Ya pagó', 'Se resolvió'],
  nombrar_admin: ['Ayuda con soporte', 'Cubre a otro admin'],
  quitar_admin: ['Ya no participa', 'Mal uso del acceso'],
}
const MINIMO = 2

const esAdmin = (p: Personal) => p.cargo === 'creador' || p.cargo === 'admin'

/** Votan el creador y los admins, menos la persona afectada. */
export const votantes = (s: Pick<Solicitud, 'objetivoId'>, personal: Personal[]) => personal.filter((p) => esAdmin(p) && p.id !== s.objetivoId)

/** Mayoría de los que votan, y nunca una sola persona. */
export const necesarios = (cuantos: number) => Math.max(MINIMO, Math.floor(cuantos / 2) + 1)

export function recuento(s: Solicitud, personal: Personal[]) {
  const lista = votantes(s, personal)
  const cuenta = (v: Voto) => lista.filter((p) => s.votos[p.id] === v).length
  return { si: cuenta('si'), no: cuenta('no'), total: lista.length, faltan: necesarios(lista.length) }
}

/** Un voto por persona, sin cambios. Se cierra en cuanto hay mayoría o ya no se puede alcanzar. */
export function votar(s: Solicitud, personal: Personal[], quien: ID, voto: Voto, ahora: Date): Solicitud {
  if (s.estado !== 'abierta' || s.votos[quien] || !votantes(s, personal).some((p) => p.id === quien)) return s
  const nueva: Solicitud = { ...s, votos: { ...s.votos, [quien]: voto } }
  const { si, no, total, faltan } = recuento(nueva, personal)
  const estado = si >= faltan ? 'aprobada' : no > total - faltan ? 'rechazada' : 'abierta'
  return estado === 'abierta' ? nueva : { ...nueva, estado, resueltaEn: ahora.toISOString() }
}

/** Lo que se puede proponer para alguien según su cargo y su membresía. Al creador nadie lo quita. */
export function propuestaPara(p: Personal, suspendida: boolean): TipoSolicitud | undefined {
  if (p.cargo === 'canchero') return suspendida ? 'reactivar_membresia' : 'suspender_membresia'
  return p.cargo === 'admin' ? 'quitar_admin' : p.cargo === 'sin_cargo' ? 'nombrar_admin' : undefined
}
