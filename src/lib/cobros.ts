import type { CompraMembresia, DiaTurno, Fecha, MetodoCobro, Reserva } from '../types/app'
import { aFecha, caeEn, sumarDias, yaEmpezo, yaTermino } from './agenda'

/** Una reserva en un día concreto. Un turno fijo da una por semana. */
export interface Turno {
  r: Reserva
  fecha: Fecha
}

const DIAS_DEUDA = 30

export const diaDe = (r: Reserva, fecha: Fecha): DiaTurno => r.dias?.[fecha] ?? {}

/** El anticipo se paga una sola vez: en un turno fijo cuenta para el primer día. */
export const anticipoEn = (r: Reserva, fecha: Fecha) => (fecha === r.fecha && r.anticipo.metodo ? r.anticipo.monto : 0)

/** Lo que falta pagar en la cancha ese día. Quien no llegó no debe el resto. */
export function saldo(r: Reserva, fecha: Fecha = r.fecha): number {
  const d = diaDe(r, fecha)
  if (d.noLlego) return 0
  return Math.max(0, Math.round((r.total - anticipoEn(r, fecha) - (d.cobro?.monto ?? 0)) * 100) / 100)
}

const conDia = (r: Reserva, fecha: Fecha, cambio: Partial<DiaTurno>): Reserva => ({ ...r, dias: { ...r.dias, [fecha]: { ...diaDe(r, fecha), ...cambio } } })
const jugable = (r: Reserva, fecha: Fecha) => r.estado === 'confirmada' && caeEn(r, fecha)

export function cobrar(r: Reserva, fecha: Fecha, metodo: MetodoCobro, ahora: Date): Reserva {
  const monto = saldo(r, fecha)
  if (!jugable(r, fecha) || monto === 0) return r
  return conDia(r, fecha, { cobro: { monto, metodo, en: ahora.toISOString() } })
}

export function deshacerCobro(r: Reserva, fecha: Fecha): Reserva {
  return diaDe(r, fecha).cobro ? conDia(r, fecha, { cobro: undefined }) : r
}

/** Se llega desde una hora antes hasta que termina el turno, igual que en la base. */
export function esHoraDeLlegar(r: Reserva, fecha: Fecha, ahora: Date): boolean {
  return yaEmpezo(fecha, r.inicio, new Date(+ahora + 3_600_000)) && !yaTermino({ ...r, fecha }, ahora)
}

export function checkIn(r: Reserva, fecha: Fecha, ahora: Date): Reserva {
  const d = diaDe(r, fecha)
  return jugable(r, fecha) && !d.llegoEn && !d.noLlego && esHoraDeLlegar(r, fecha, ahora) ? conDia(r, fecha, { llegoEn: ahora.toISOString() }) : r
}

/** Solo desde la hora del turno, y nunca si ya llegó o ya pagó en la cancha. */
export function marcarNoLlego(r: Reserva, fecha: Fecha, valor: boolean, ahora: Date): Reserva {
  const d = diaDe(r, fecha)
  if (!jugable(r, fecha) || Boolean(d.noLlego) === valor || d.llegoEn || d.cobro || !yaEmpezo(fecha, r.inicio, ahora)) return r
  return conDia(r, fecha, { noLlego: valor })
}

export function liberarDia(r: Reserva, fecha: Fecha): Reserva {
  const d = diaDe(r, fecha)
  return r.fijaSemanal && caeEn(r, fecha) && !d.cobro && !d.llegoEn ? conDia(r, fecha, { libre: true }) : r
}

export function turnosEntre(reservas: Reserva[], desde: Fecha, hasta: Fecha): Turno[] {
  const lista: Turno[] = []
  for (let fecha = desde; fecha <= hasta; fecha = sumarDias(fecha, 1)) {
    lista.push(...reservas.filter((r) => jugable(r, fecha)).sort((a, b) => a.inicio.localeCompare(b.inicio)).map((r) => ({ r, fecha })))
  }
  return lista
}

/** Los de hoy y los de días pasados que siguen debiendo, del más viejo al más nuevo. */
export function porCobrar(reservas: Reserva[], hoy: Fecha): Turno[] {
  return turnosEntre(reservas, sumarDias(hoy, -DIAS_DEUDA), hoy).filter(({ r, fecha }) => saldo(r, fecha) > 0)
}

export interface Caja {
  cobrado: number
  pendiente: number
  porMetodo: Record<MetodoCobro, number>
}

/** Dinero de esos turnos: el anticipo y lo cobrado en la cancha. */
export function caja(turnos: Turno[]): Caja {
  const c: Caja = { cobrado: 0, pendiente: 0, porMetodo: { efectivo: 0, transferencia: 0, tarjeta: 0 } }
  const sumar = (metodo: MetodoCobro, monto: number) => {
    c.porMetodo[metodo] += monto
    c.cobrado += monto
  }
  for (const { r, fecha } of turnos) {
    if (r.anticipo.metodo) sumar(r.anticipo.metodo, anticipoEn(r, fecha))
    const { cobro } = diaDe(r, fecha)
    if (cobro) sumar(cobro.metodo, cobro.monto)
    c.pendiente += saldo(r, fecha)
  }
  return c
}

/** Lo mismo más las membresías pagadas en esos días. */
export function conVentas(c: Caja, ventas: CompraMembresia[]): Caja {
  const porMetodo = { ...c.porMetodo }
  for (const v of ventas) porMetodo[v.metodo] += v.monto
  return { ...c, porMetodo, cobrado: c.cobrado + ventas.reduce((n, v) => n + v.monto, 0) }
}

/** El turno que espera ese código ahora. Mira también ayer por los que cruzan la medianoche. */
export function conCodigo(reservas: Reserva[], codigo: string, ahora: Date): Turno | undefined {
  const hoy = aFecha(ahora)
  return turnosEntre(reservas, sumarDias(hoy, -1), hoy).find(({ r, fecha }) => r.codigo === codigo && checkIn(r, fecha, ahora) !== r)
}

/** Confirmados de hoy en adelante a los que todavía no llegó nadie. */
export function movibles(reservas: Reserva[], hoy: Fecha, dias: number): Turno[] {
  return turnosEntre(reservas, hoy, sumarDias(hoy, dias)).filter(({ r, fecha }) => !diaDe(r, fecha).llegoEn && !diaDe(r, fecha).noLlego)
}

/** La original queda marcada por lluvia y nace otra con lo ya pagado. De un turno fijo solo se mueve esa semana. */
export function moverPorLluvia(r: Reserva, fecha: Fecha, destino: { id: string; fecha: Fecha; inicio: string; codigo: string }, ahora: Date): [Reserva, Reserva] {
  const { cobro } = diaDe(r, fecha)
  const nueva: Reserva = {
    ...r, ...destino, fijaSemanal: false, hasta: undefined, reprogramadaDe: r.id, creadaEn: ahora.toISOString(),
    anticipo: fecha === r.fecha ? r.anticipo : { monto: 0 },
    dias: cobro && { [destino.fecha]: { cobro } },
  }
  return [r.fijaSemanal ? conDia(r, fecha, { libre: true, cobro: undefined }) : { ...r, estado: 'reprogramada_lluvia' }, nueva]
}
