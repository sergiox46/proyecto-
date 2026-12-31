import { describe, expect, it } from 'vitest'
import type { Cancha, Promocion, Reserva } from '../types/app'
import {
  anticipoDe, codigoLibre, coperacha, estadoActual, hayChoque, horaFin, precioHora, proximaRepeticion, reservaEn, sumarDias, totalTurno, turnosLibres, ultimoTurno,
} from './agenda'

const ahora = new Date('2026-03-04T10:00:00') // miércoles
const cancha: Cancha = {
  id: 'c1', anfitrionId: 'a', nombre: 'Prueba', zona: 'Z', formato: 'futbol7', superficie: 'sintetica', techada: false,
  distanciaKm: 1, tarifa: { base: 20, noche: 30, nocheDesde: '18:00', recargoFinDeSemana: 5 }, duracionTurnoMin: 90,
  anticipoPct: 30, datosTransferencia: '', membresia: { activa: false, precio: 1, dias: 365, pideAnticipo: true, conAnticipo: true, tokens: 10, revocaNoShow: true },
  turnos: ['09:00', '17:30', '19:00'], activa: true,
}
const reserva = (extra: Partial<Reserva> = {}): Reserva => ({
  id: 'r1', canchaId: 'c1', fecha: '2026-03-04', inicio: '19:00', duracionMin: 90, contacto: { nombre: 'A', telefono: '1' },
  estado: 'confirmada', origen: 'app', total: 45, anticipo: { monto: 0 }, fijaSemanal: false, creadaEn: ahora.toISOString(), ...extra,
})

describe('disponibilidad', () => {
  it('quita los turnos pasados y los ocupados', () => {
    expect(turnosLibres(cancha, [reserva()], '2026-03-04', ahora)).toEqual(['17:30'])
  })
  it('un apartado vencido libera el horario', () => {
    const r = reserva({ estado: 'hold_5m', venceEn: '2026-03-04T09:00:00' })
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

describe('apartado', () => {
  it('la coperacha nunca queda corta', () => {
    expect(coperacha(22.5, 14)).toBe(1.61)
    expect(coperacha(45, 10)).toBe(4.5)
    for (let n = 1; n <= 30; n++) expect(Math.round(coperacha(36.1, n) * n * 100)).toBeGreaterThanOrEqual(3610)
  })
  it('calcula el anticipo al centavo', () => {
    expect(anticipoDe(22.5, 30)).toBe(6.75)
  })
  it('no repite un código en uso el mismo día', () => {
    const azar = [0.1234, 0.1234, 0.0007].values()
    expect(codigoLibre([reserva({ codigo: '1234' })], 'c1', '2026-03-04', ahora, () => azar.next().value!)).toBe('0007')
  })
  it('repite el último turno jugado en su próxima fecha', () => {
    const viejos = [
      reserva({ id: 'a', jugadorId: 'u', fecha: '2026-02-11' }),
      reserva({ id: 'b', jugadorId: 'u', fecha: '2026-02-18' }),
      reserva({ id: 'c', jugadorId: 'u', fecha: '2026-02-25', estado: 'cancelada' }),
      reserva({ id: 'd', jugadorId: 'u', fecha: '2026-03-05' }),
    ]
    const ultimo = ultimoTurno(viejos, 'u', ahora)!
    expect(ultimo.id).toBe('b')
    expect(proximaRepeticion(ultimo, ahora)).toBe('2026-03-04')
    expect(proximaRepeticion(ultimo, new Date('2026-03-04T19:30:00'))).toBe('2026-03-11')
  })
})
