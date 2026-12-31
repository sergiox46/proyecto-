import { describe, expect, it } from 'vitest'
import type { Cancha, Promocion, Reserva } from '../types/app'
import { estadoActual, hayChoque, horaFin, precioHora, reservaEn, sumarDias, totalTurno, turnosLibres } from './agenda'

const ahora = new Date('2026-03-04T10:00:00') // miércoles
const cancha: Cancha = {
  id: 'c1', anfitrionId: 'a', nombre: 'Prueba', zona: 'Z', formato: 'futbol7', superficie: 'sintetica', techada: false,
  distanciaKm: 1, tarifa: { base: 20, noche: 30, nocheDesde: '18:00', recargoFinDeSemana: 5 }, duracionTurnoMin: 90,
  turnos: ['09:00', '17:30', '19:00'], activa: true,
}
const reserva = (extra: Partial<Reserva> = {}): Reserva => ({
  id: 'r1', canchaId: 'c1', fecha: '2026-03-04', inicio: '19:00', duracionMin: 90, contacto: { nombre: 'A', telefono: '1' },
  estado: 'confirmada', pago: 'sin_pagar', origen: 'app', total: 45, fijaSemanal: false, creadaEn: ahora.toISOString(), ...extra,
})

describe('disponibilidad', () => {
  it('quita los turnos pasados y los ocupados', () => {
    expect(turnosLibres(cancha, [reserva()], '2026-03-04', ahora)).toEqual(['17:30'])
  })
  it('una pendiente vencida libera el horario', () => {
    const r = reserva({ estado: 'pendiente', venceEn: '2026-03-04T09:00:00' })
    expect(estadoActual(r, ahora)).toBe('vencida')
    expect(turnosLibres(cancha, [r], '2026-03-04', ahora)).toContain('19:00')
  })
  it('un turno fijo ocupa las semanas siguientes, no las anteriores ni otros días', () => {
    const r = [reserva({ fijaSemanal: true })]
    expect(reservaEn(r, 'c1', '2026-03-18', '19:00', ahora)).toBeDefined()
    expect(reservaEn(r, 'c1', '2026-02-25', '19:00', ahora)).toBeUndefined()
    expect(reservaEn(r, 'c1', '2026-03-05', '19:00', ahora)).toBeUndefined()
  })
  it('un turno fijo nuevo choca con una reserva futura del mismo horario', () => {
    const fijo = reserva({ id: 'r2', fijaSemanal: true })
    expect(hayChoque([reserva({ fecha: '2026-03-11' })], fijo, ahora)).toBe(true)
    expect(hayChoque([reserva({ fecha: '2026-03-12' })], fijo, ahora)).toBe(false)
  })
})

describe('precios y horas', () => {
  it('aplica tarifa de noche, fin de semana y promoción', () => {
    expect(precioHora(cancha, '2026-03-04', '17:30')).toBe(20)
    expect(precioHora(cancha, '2026-03-07', '19:00')).toBe(35)
    expect(totalTurno(cancha, '2026-03-04', '19:00', { descuentoPct: 50 } as Promocion)).toBe(22.5)
  })
  it('cruza medianoche y fin de mes', () => {
    expect(horaFin('23:00', 90)).toBe('00:30')
    expect(sumarDias('2026-02-28', 1)).toBe('2026-03-01')
  })
})
