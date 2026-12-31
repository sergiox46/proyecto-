import type { CategoriaReta, Lado, Refuerzo, Reta } from '../types/app'
import { yaEmpezo, yaTermino } from './agenda'

const DURACION_RETA_MIN = 90

/** De qué lado juega un equipo, si juega. */
export function ladoDe(r: Reta, equipo: string): Lado | undefined {
  return r.equipoLocal === equipo ? 'local' : r.equipoRival === equipo ? 'rival' : undefined
}

export type FaseReta = 'busca_rival' | 'por_jugar' | 'sin_marcador' | 'me_toca' | 'espera_rival' | 'validada' | 'fuera'

/** En qué momento está la reta, vista desde un lado. */
export function faseDe(r: Reta, lado: Lado, ahora: Date): FaseReta {
  if (r.estado === 'jugada') return 'validada'
  if (r.estado === 'busca_rival') return yaEmpezo(r.fecha, r.hora, ahora) ? 'fuera' : 'busca_rival'
  if (r.estado !== 'aceptada') return 'fuera'
  if (!yaTermino({ fecha: r.fecha, inicio: r.hora, duracionMin: DURACION_RETA_MIN }, ahora)) return 'por_jugar'
  if (!r.acta) return 'sin_marcador'
  return r.acta.propuestoPor === lado ? 'espera_rival' : 'me_toca'
}

/** Pone o corrige el marcador. Siempre queda pendiente de que el otro equipo lo confirme. */
export function proponerMarcador(r: Reta, lado: Lado, golesLocal: number, golesRival: number, ahora: Date): Reta {
  const fase = faseDe(r, lado, ahora)
  if (fase !== 'sin_marcador' && fase !== 'me_toca') return r
  return { ...r, acta: { golesLocal, golesRival, propuestoPor: lado, corregida: fase === 'me_toca' || Boolean(r.acta?.corregida) } }
}

/** Solo vale la confirmación del equipo que no propuso el marcador. */
export function confirmarMarcador(r: Reta, lado: Lado, ahora: Date): Reta {
  if (!r.acta || faseDe(r, lado, ahora) !== 'me_toca') return r
  return { ...r, estado: 'jugada', acta: { ...r.acta, validadaEn: ahora.toISOString() } }
}

export function cuposLibres(f: Refuerzo): number {
  return f.cupos - f.postulaciones.filter((p) => p.estado === 'aceptada').length
}

/** Infantil y Juvenil son solo para su edad; Libre está abierta a todos. */
export function puedeUnirse(partido: CategoriaReta, jugador: CategoriaReta): boolean {
  return partido === 'libre' || partido === jugador
}

export function responderPostulacion(f: Refuerzo, jugadorId: string, aceptar: boolean): Refuerzo {
  if (aceptar && cuposLibres(f) === 0) return f
  const g: Refuerzo = {
    ...f,
    postulaciones: f.postulaciones.map((p) => (p.jugadorId === jugadorId && p.estado === 'pendiente' ? { ...p, estado: aceptar ? 'aceptada' : 'rechazada' } : p)),
  }
  return cuposLibres(g) === 0 ? { ...g, estado: 'cerrado' } : g
}

export const RADIOS = [[1, 'Hasta 1 km'], [2, 'Hasta 2 km'], [null, 'Cualquier distancia']] as const
export type Radio = (typeof RADIOS)[number][0]

