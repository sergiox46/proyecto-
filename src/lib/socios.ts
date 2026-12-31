import type { Cancha, CompraMembresia, ID, ReglasMembresia, Socio } from '../types/app'
import { dinero } from './formato'

/** Membresía del jugador en una cancha. No confundir con `Membresia`, el plan del canchero. */

export const REGLAS_INICIALES: ReglasMembresia = { activa: false, precio: 120, dias: 365, pideAnticipo: true, conAnticipo: true, tokens: 10, revocaNoShow: true }
export const LIMITES = { precio: { min: 1, max: 5000 }, dias: { min: 1, max: 1095 }, tokens: { min: 2, max: 20 } } as const

const NUMEROS = { precio: 'El precio', dias: 'La vigencia', tokens: 'La meta de tokens' } as const

/** El motivo por el que unas reglas no sirven, o vacío si están bien. */
export function problemaReglas(r: ReglasMembresia): string {
  for (const k of ['precio', 'dias', 'tokens'] as const) {
    const { min, max } = LIMITES[k]
    if (!Number.isInteger(r[k]) || r[k] < min || r[k] > max) return `${NUMEROS[k]} va de ${min} a ${max}.`
  }
  return ''
}

const si = (v: boolean) => (v ? 'sí' : 'no')
/** Solo lo que cambia, en palabras. */
export function diferencias(a: ReglasMembresia, b: ReglasMembresia): string {
  const lista: [keyof ReglasMembresia, string, (r: ReglasMembresia) => string][] = [
    ['activa', 'membresía como anticipo', (r) => si(r.activa)], ['precio', 'precio', (r) => dinero(r.precio)], ['dias', 'vigencia', (r) => `${r.dias} días`],
    ['pideAnticipo', 'anticipo a no socios', (r) => si(r.pideAnticipo)], ['conAnticipo', 'solo con membresía', (r) => si(!r.conAnticipo)], ['tokens', 'tokens', (r) => String(r.tokens)], ['revocaNoShow', 'se pierde al faltar', (r) => si(r.revocaNoShow)],
  ]
  return lista.filter(([k]) => a[k] !== b[k]).map(([, texto, ver]) => `${texto}: ${ver(a)} → ${ver(b)}`).join(', ')
}

export const periodo = (dias: number) => (dias === 365 ? 'al año' : `por ${dias} días`)

export const vigenteSocio = (s: Socio, momento: Date) => s.estado === 'activa' && new Date(s.venceEn) > momento

/** La membresía que cubre un partido: vigente hoy y también a la hora de jugar. */
export const socioDe = (socios: Socio[], canchaId: ID, jugadorId: ID, ahora: Date, partido = ahora): Socio | undefined =>
  socios.find((s) => s.canchaId === canchaId && s.jugadorId === jugadorId && vigenteSocio(s, ahora) && vigenteSocio(s, partido))

export const partidosGratis = (s: Socio) => Math.floor(s.tokens / s.meta)

export interface Acceso {
  /** Reserva directo, sin anticipo. */
  socio?: Socio
  /** Perdió su membresía por no llegar y no la ha recuperado. */
  revocada: boolean
  /** Puede comprar la membresía aquí. */
  vende: boolean
  /** Puede apartar sin membresía. */
  apartar: boolean
  /** El anticipo que le toca a esta persona. */
  pct: number
}

/** Cómo puede reservar esta persona en esta cancha. La base aplica las mismas reglas. */
export function accesoA(cancha: Cancha, socios: Socio[], jugadorId: ID, anticipoPct: number, ahora: Date, partido = ahora): Acceso {
  const { activa, conAnticipo, pideAnticipo } = cancha.membresia
  const socio = socioDe(socios, cancha.id, jugadorId, ahora, partido)
  const vigenteHoy = socioDe(socios, cancha.id, jugadorId, ahora)
  const ultima = socios.find((s) => s.canchaId === cancha.id && s.jugadorId === jugadorId)
  const revocada = !vigenteHoy && ultima?.estado === 'revocada'
  // Quien perdió la membresía siempre pone anticipo, aunque la cancha no se lo pida a los demás.
  const pct = socio || (activa && !pideAnticipo && !revocada) ? 0 : anticipoPct
  return { socio, revocada, vende: activa && !vigenteHoy, apartar: !activa || (conAnticipo && !(revocada && anticipoPct === 0)), pct }
}

export const compraAbierta = (compras: CompraMembresia[], canchaId: ID, jugadorId: ID) =>
  compras.find((c) => c.canchaId === canchaId && c.jugadorId === jugadorId && (c.estado === 'pendiente' || c.estado === 'lista'))

/** Por qué este pase no se puede activar, o vacío si está bien. */
export function problemaCanje(compra: CompraMembresia | undefined, socios: Socio[], jugadorId: ID, ahora: Date): string {
  if (!compra || compra.estado === 'anulada') return 'Ese código no es válido.'
  if (compra.estado === 'canjeada') return 'Ese código ya se usó.'
  if (compra.jugadorId && compra.jugadorId !== jugadorId) return 'Esa membresía es de otra persona.'
  if (compra.estado === 'pendiente') return 'El canchero todavía no valida ese pago.'
  return socioDe(socios, compra.canchaId, jugadorId, ahora) ? 'Ya tienes una membresía activa en esa cancha.' : ''
}
