import type { Cancha, ID, Personal, Solicitud, TipoCambioRol, Voto } from '../types/app'
import { CATALOGO, mostrar } from './config'
import { diferencias } from './socios'

export const SOLICITUD: Record<TipoCambioRol, string> = {
  suspender_membresia: 'Suspender membresía', reactivar_membresia: 'Reactivar membresía', nombrar_admin: 'Nombrar admin', quitar_admin: 'Quitar admin',
  nombrar_canchero: 'Nombrar canchero', quitar_canchero: 'Quitar canchero',
}
export const MOTIVOS: Record<TipoCambioRol, string[]> = {
  suspender_membresia: ['Falta de pago', 'Quejas de jugadores', 'La cancha cerró'],
  reactivar_membresia: ['Ya pagó', 'Se resolvió'],
  nombrar_admin: ['Ayuda con soporte', 'Cubre a otro admin'],
  quitar_admin: ['Ya no participa', 'Mal uso del acceso'],
  nombrar_canchero: ['Pagó su membresía', 'Cancha invitada'],
  quitar_canchero: ['Ya no participa', 'Vendió la cancha'],
}

export const nombreDe = (id: ID, personal: Personal[]) => personal.find((p) => p.id === id)?.nombre ?? ''

/** De qué trata, en una línea. */
export const asuntoDe = (s: Solicitud, personal: Personal[], canchas: Cancha[]): [titulo: string, detalle: string] =>
  s.tipo === 'reglas_cancha' ? [`Membresía de ${canchas.find((c) => c.id === s.canchaId)?.nombre ?? ''}`, diferencias(s.antes, s.valor)]
  : s.tipo === 'config' ? [CATALOGO[s.clave].etiqueta, `${mostrar(s.clave, s.antes)} → ${mostrar(s.clave, s.valor)}`] : [SOLICITUD[s.tipo], nombreDe(s.objetivoId, personal)]

const esAdmin = (p: Personal) => p.cargo === 'creador' || p.cargo === 'admin'

/** Votan el creador y los admins, menos la persona afectada. */
export const votantes = (s: Solicitud, personal: Personal[]) => personal.filter((p) => esAdmin(p) && !('objetivoId' in s && p.id === s.objetivoId))

/**
 * Mayoría y al menos el quórum. Si no hay tanta gente, tienen que aprobar todos.
 * Un ajuste crítico nunca pasa con una sola persona; un cargo sí, porque el creador necesita nombrar al primer admin.
 */
export function necesarios(cuantos: number, quorum: number, esAjuste: boolean): number {
  const n = Math.min(cuantos, Math.max(quorum, Math.floor(cuantos / 2) + 1))
  return Math.max(esAjuste ? 2 : 1, n)
}

export function recuento(s: Solicitud, personal: Personal[], quorum: number) {
  const lista = votantes(s, personal)
  const cuenta = (v: Voto) => lista.filter((p) => s.votos[p.id] === v).length
  return { si: cuenta('si'), no: cuenta('no'), total: lista.length, faltan: necesarios(lista.length, quorum, !('objetivoId' in s)) }
}

/** Un voto por persona, sin cambios. Se cierra en cuanto hay mayoría o ya no se puede alcanzar. */
export function votar(s: Solicitud, personal: Personal[], quien: ID, voto: Voto, ahora: Date, quorum: number): Solicitud {
  if (s.estado !== 'abierta' || s.votos[quien] || !votantes(s, personal).some((p) => p.id === quien)) return s
  const nueva: Solicitud = { ...s, votos: { ...s.votos, [quien]: voto } }
  const { si, no, total, faltan } = recuento(nueva, personal, quorum)
  const estado = si >= faltan ? 'aprobada' : no > 0 && no > total - faltan ? 'rechazada' : 'abierta'
  return estado === 'abierta' ? nueva : { ...nueva, estado, resueltaEn: ahora.toISOString() }
}

/** La retira quien la propuso o el creador, para que una votación sin salida no bloquee nada. */
export const puedeCancelar = (s: Solicitud, quien: ID, personal: Personal[]) =>
  s.estado === 'abierta' && (s.propuestaPor === quien || personal.some((p) => p.id === quien && p.cargo === 'creador'))

/** Lo que se puede proponer para alguien según su cargo y su membresía. Al creador nadie lo quita. */
export function propuestasPara(p: Personal, suspendida: boolean): TipoCambioRol[] {
  if (p.cargo === 'canchero') return [suspendida ? 'reactivar_membresia' : 'suspender_membresia', 'quitar_canchero']
  return p.cargo === 'admin' ? ['quitar_admin'] : p.cargo === 'sin_cargo' ? ['nombrar_canchero', 'nombrar_admin'] : []
}
