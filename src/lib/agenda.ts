import type { Cancha, Fecha, Hora, Membresia, Promocion, Reserva } from '../types/app'

export function aFecha(d: Date): Fecha {
  const dos = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`
}

/** Mediodía local, para que sumar días no se corra con el cambio de horario. */
function deFecha(f: Fecha): Date {
  return new Date(`${f}T12:00:00`)
}

export function sumarDias(f: Fecha, dias: number): Fecha {
  const d = deFecha(f)
  d.setDate(d.getDate() + dias)
  return aFecha(d)
}

export function proximosDias(hoy: Fecha, cantidad: number): Fecha[] {
  return Array.from({ length: cantidad }, (_, i) => sumarDias(hoy, i))
}

export function horaFin(inicio: Hora, duracionMin: number): Hora {
  const [h, m] = inicio.split(':').map(Number)
  const total = (h * 60 + m + duracionMin) % 1440
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
}

export function yaEmpezo(fecha: Fecha, hora: Hora, ahora: Date): boolean {
  return new Date(`${fecha}T${hora}:00`) <= ahora
}

/** Un apartado fuera de plazo cuenta como vencida aunque nadie la haya tocado. */
export function estadoActual(r: Reserva, ahora: Date): Reserva['estado'] {
  return r.estado === 'hold_5m' && r.venceEn && new Date(r.venceEn) <= ahora ? 'vencida' : r.estado
}

export function ocupaHorario(r: Reserva, ahora: Date): boolean {
  const estado = estadoActual(r, ahora)
  return ['hold_5m', 'pendiente_comprobante', 'confirmada', 'bloqueada'].includes(estado)
}

const mismoDiaSemana = (a: Fecha, b: Fecha) => deFecha(a).getDay() === deFecha(b).getDay()

export function caeEn(r: Reserva, fecha: Fecha): boolean {
  if (r.dias?.[fecha]?.libre || (r.hasta && fecha >= r.hasta)) return false
  if (r.fecha === fecha) return true
  return r.fijaSemanal && fecha > r.fecha && mismoDiaSemana(r.fecha, fecha)
}

export function reservaEn(reservas: Reserva[], canchaId: string, fecha: Fecha, inicio: Hora, ahora: Date): Reserva | undefined {
  return reservas.find((r) => r.canchaId === canchaId && r.inicio === inicio && caeEn(r, fecha) && ocupaHorario(r, ahora))
}

/** Un turno fijo nuevo también choca con reservas ya tomadas en semanas siguientes. */
export function hayChoque(reservas: Reserva[], nueva: Reserva, ahora: Date): boolean {
  return reservas.some(
    (r) =>
      r.canchaId === nueva.canchaId &&
      r.inicio === nueva.inicio &&
      ocupaHorario(r, ahora) &&
      (r.fijaSemanal && nueva.fijaSemanal
        ? mismoDiaSemana(r.fecha, nueva.fecha) && (!r.hasta || (r.hasta > nueva.fecha && r.hasta > r.fecha))
        : nueva.fijaSemanal ? caeEn(nueva, r.fecha) : caeEn(r, nueva.fecha)),
  )
}

export function turnosLibres(cancha: Cancha, reservas: Reserva[], fecha: Fecha, ahora: Date): Hora[] {
  if (!cancha.activa) return []
  return cancha.turnos.filter((t) => !yaEmpezo(fecha, t, ahora) && !reservaEn(reservas, cancha.id, fecha, t, ahora))
}

export function precioHora(cancha: Cancha, fecha: Fecha, inicio: Hora): number {
  const { base, noche, nocheDesde, recargoFinDeSemana } = cancha.tarifa
  const finde = [0, 6].includes(deFecha(fecha).getDay())
  return (inicio >= nocheDesde ? noche : base) + (finde ? recargoFinDeSemana : 0)
}

export function promoEn(promos: Promocion[], canchaId: string, fecha: Fecha, inicio: Hora): Promocion | undefined {
  return promos.find((p) => p.activa && p.canchaId === canchaId && p.fecha === fecha && p.inicio === inicio)
}

export function totalTurno(cancha: Cancha, fecha: Fecha, inicio: Hora, promo?: Promocion): number {
  const bruto = precioHora(cancha, fecha, inicio) * (cancha.duracionTurnoMin / 60)
  return Math.round(bruto * (1 - (promo?.descuentoPct ?? 0) / 100) * 100) / 100
}

export function yaTermino(r: Pick<Reserva, 'fecha' | 'inicio' | 'duracionMin'>, ahora: Date): boolean {
  return +new Date(`${r.fecha}T${r.inicio}:00`) + r.duracionMin * 60_000 <= +ahora
}

/** El último turno que jugó, para repetirlo con un toque. */
export function ultimoTurno(reservas: Reserva[], jugadorId: string, ahora: Date): Reserva | undefined {
  return reservas
    .filter((r) => r.jugadorId === jugadorId && r.estado === 'confirmada' && !r.dias?.[r.fecha]?.noLlego && yaTermino(r, ahora))
    .sort((a, b) => `${b.fecha}${b.inicio}`.localeCompare(`${a.fecha}${a.inicio}`))[0]
}

/** La próxima fecha con el mismo día de la semana y hora. */
export function proximaRepeticion(r: Reserva, ahora: Date): Fecha {
  let f = r.fecha
  while (yaEmpezo(f, r.inicio, ahora)) f = sumarDias(f, 7)
  return f
}

export function anticipoDe(total: number, pct: number): number {
  return Math.round(total * pct) / 100
}

/** Lo que pone cada uno. Redondea hacia arriba al centavo para que nunca falte. */
export function coperacha(monto: number, jugadores: number): number {
  return Math.ceil(Math.round(monto * 100) / jugadores) / 100
}

/** Código que no se repite entre las reservas activas de esa cancha ese día. */
export function codigoLibre(reservas: Reserva[], canchaId: string, fecha: Fecha, ahora: Date, azar: () => number = Math.random): string {
  const usados = new Set(reservas.filter((r) => r.canchaId === canchaId && caeEn(r, fecha) && ocupaHorario(r, ahora)).map((r) => r.codigo))
  let codigo: string
  do codigo = String(Math.floor(azar() * 10_000)).padStart(4, '0')
  while (usados.has(codigo))
  return codigo
}

export const vigente = (m: Membresia, ahora: Date) => m.estado === 'activa' && new Date(m.venceEn) > ahora

export function membresiaVigente(membresias: Membresia[], canchaId: string, ahora: Date): boolean {
  return membresias.some((m) => m.canchaIds.includes(canchaId) && vigente(m, ahora))
}
