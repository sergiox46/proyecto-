import type { Cancha, Fecha, Hora, Promocion, Reserva } from '../types/app'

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

/** Una pendiente fuera de plazo cuenta como vencida aunque nadie la haya tocado. */
export function estadoActual(r: Reserva, ahora: Date): Reserva['estado'] {
  return r.estado === 'pendiente' && r.venceEn && new Date(r.venceEn) <= ahora ? 'vencida' : r.estado
}

export function ocupaHorario(r: Reserva, ahora: Date): boolean {
  const estado = estadoActual(r, ahora)
  return estado !== 'cancelada' && estado !== 'vencida'
}

function caeEn(r: Reserva, fecha: Fecha): boolean {
  if (r.fecha === fecha) return true
  return r.fijaSemanal && fecha > r.fecha && deFecha(r.fecha).getDay() === deFecha(fecha).getDay()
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
      (caeEn(r, nueva.fecha) || caeEn(nueva, r.fecha)),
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
