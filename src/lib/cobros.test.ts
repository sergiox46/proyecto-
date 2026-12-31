import { describe, expect, it } from 'vitest'
import { DEMO } from '../data/demo'
import { reductor } from '../state/reductor'
import type { Reserva } from '../types/app'
import { hayChoque, reservaEn } from './agenda'
import { caja, checkIn, cobrar, conCodigo, deshacerCobro, diaDe, liberarDia, marcarNoLlego, moverPorLluvia, porCobrar, saldo, turnosEntre } from './cobros'

const hoy = '2026-03-04' // miércoles
const otra = '2026-03-11'
const ahora = new Date(`${hoy}T21:00:00`)
const reserva = (extra: Partial<Reserva> = {}): Reserva => ({
  id: 'r', canchaId: 'c', fecha: hoy, inicio: '20:30', duracionMin: 90, contacto: { nombre: 'A', telefono: '' }, estado: 'confirmada', origen: 'app',
  total: 45, anticipo: { monto: 13.5, metodo: 'tarjeta' }, codigo: '1234', fijaSemanal: false, creadaEn: '', ...extra,
})
const fijo = reserva({ fijaSemanal: true, anticipo: { monto: 0 } })

describe('cobros', () => {
  it('cobra solo lo que falta después del anticipo, una vez, y se puede deshacer', () => {
    const r = cobrar(reserva(), hoy, 'efectivo', ahora)
    expect(diaDe(r, hoy).cobro).toMatchObject({ monto: 31.5, metodo: 'efectivo' })
    expect(saldo(r)).toBe(0)
    expect(cobrar(r, hoy, 'tarjeta', ahora)).toBe(r)
    expect(saldo(deshacerCobro(r, hoy))).toBe(31.5)
  })
  it('no cobra una reserva sin confirmar', () => {
    const r = reserva({ estado: 'pendiente_comprobante' })
    expect(cobrar(r, hoy, 'efectivo', ahora)).toBe(r)
  })
  it('cobrar una semana del turno fijo no paga las demás', () => {
    const r = cobrar(fijo, hoy, 'efectivo', ahora)
    expect([saldo(r, hoy), saldo(r, otra)]).toEqual([0, 45])
  })
  it('el anticipo de un turno fijo solo descuenta el primer día', () => {
    expect(saldo(reserva({ fijaSemanal: true }), otra)).toBe(45)
  })
  it('la caja separa por método y cuenta el anticipo de quien no llegó', () => {
    const lista = turnosEntre([cobrar(reserva(), hoy, 'efectivo', ahora), marcarNoLlego(reserva({ id: 'x' }), hoy, true, ahora), reserva({ id: 'y' })], hoy, hoy)
    expect(caja(lista)).toEqual({ cobrado: 72, pendiente: 31.5, porMetodo: { efectivo: 31.5, transferencia: 0, tarjeta: 40.5 } })
  })
  it('por cobrar incluye deudas pasadas y no turnos futuros', () => {
    const lista = porCobrar([reserva({ id: 'v', fecha: '2026-03-02' }), reserva(), reserva({ id: 'f', fecha: '2026-03-05' })], hoy)
    expect(lista.map((t) => t.r.id)).toEqual(['v', 'r'])
  })
})

describe('llegadas', () => {
  it('el código encuentra el turno de hoy una sola vez', () => {
    const t = conCodigo([reserva(), reserva({ id: 'm', fecha: '2026-03-05' })], '1234', ahora)
    expect(t?.r.id).toBe('r')
    expect(conCodigo([checkIn(reserva(), hoy, ahora)], '1234', ahora)).toBeUndefined()
  })
  it('el código no sirve más de una hora antes ni al terminar', () => {
    expect(conCodigo([reserva()], '1234', new Date(`${hoy}T19:29:00`))).toBeUndefined()
    expect(conCodigo([reserva()], '1234', new Date(`${hoy}T19:30:00`))).toBeDefined()
    expect(conCodigo([reserva()], '1234', new Date(`${hoy}T22:00:00`))).toBeUndefined()
    expect(conCodigo([reserva({ inicio: '23:00' })], '1234', new Date('2026-03-05T00:10:00'))).toBeDefined()
  })
  it('"no llegó" solo después de la hora y si no llegó ni pagó', () => {
    const antes = new Date(`${hoy}T20:00:00`)
    const r = reserva()
    expect(marcarNoLlego(r, hoy, true, antes)).toBe(r)
    const llego = checkIn(r, hoy, ahora)
    expect(marcarNoLlego(llego, hoy, true, ahora)).toBe(llego)
    expect(saldo(marcarNoLlego(r, hoy, true, ahora))).toBe(0)
  })
  it('la llegada del jugador suma partido una sola vez', () => {
    const r = reserva({ jugadorId: DEMO.perfiles.jugador.id })
    const accion = { tipo: 'check_in' as const, id: 'r', fecha: hoy, actor: { actorId: 'x', actorRol: 'anfitrion' as const }, ahora }
    const uno = reductor({ ...DEMO, reservas: [r] }, accion)
    expect(reductor(uno, accion).perfiles.jugador.partidosJugados).toBe(DEMO.perfiles.jugador.partidosJugados + 1)
  })
})

describe('lluvia', () => {
  const destino = { id: 'n', fecha: '2026-03-06', inicio: '19:00', codigo: '0007' }
  it('la nueva conserva anticipo y cobro, y la original no cuenta dos veces', () => {
    const [vieja, nueva] = moverPorLluvia(cobrar(reserva(), hoy, 'efectivo', ahora), hoy, destino, ahora)
    expect([vieja.estado, nueva.estado, saldo(nueva)]).toEqual(['reprogramada_lluvia', 'confirmada', 0])
    expect(caja(turnosEntre([vieja, nueva], hoy, '2026-03-31')).cobrado).toBe(45)
  })
  it('de un turno fijo mueve solo esa semana', () => {
    const [vieja, nueva] = moverPorLluvia(fijo, otra, { ...destino, fecha: '2026-03-12' }, ahora)
    expect(turnosEntre([vieja, nueva], hoy, '2026-03-18').map((t) => t.fecha)).toEqual([hoy, '2026-03-12', '2026-03-18'])
  })
})

describe('turno fijo', () => {
  it('liberar una semana deja las demás', () => {
    const r = [liberarDia(fijo, otra)]
    expect(reservaEn(r, 'c', otra, '20:30', ahora)).toBeUndefined()
    expect(reservaEn(r, 'c', '2026-03-18', '20:30', ahora)).toBeDefined()
    expect(hayChoque(r, reserva({ id: 'n', fecha: otra }), ahora)).toBe(false)
    expect(hayChoque(r, reserva({ id: 'n', fecha: otra, fijaSemanal: true }), ahora)).toBe(true)
    expect(hayChoque([liberarDia(fijo, hoy)], reserva({ id: 'n' }), ahora)).toBe(false)
  })
  it('terminarlo libera el futuro y conserva lo cobrado', () => {
    const r = { ...cobrar(fijo, hoy, 'efectivo', ahora), hasta: otra }
    expect(reservaEn([r], 'c', '2026-03-18', '20:30', ahora)).toBeUndefined()
    expect(caja(turnosEntre([r], hoy, '2026-03-31')).cobrado).toBe(45)
    expect(hayChoque([r], reserva({ id: 'n', fecha: otra, fijaSemanal: true }), ahora)).toBe(false)
  })
})
