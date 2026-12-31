import { describe, expect, it } from 'vitest'
import type { Reserva } from '../types/app'
import { porRecuperar } from './clientes'

const hoy = '2026-03-31'
const ahora = new Date(`${hoy}T12:00:00`)
const reserva = (nombre: string, fecha: string, extra: Partial<Reserva> = {}): Reserva => ({
  id: nombre + fecha, canchaId: 'c', fecha, inicio: '20:00', duracionMin: 90, contacto: { nombre, telefono: nombre }, estado: 'confirmada', origen: 'app',
  total: 45, anticipo: { monto: 0 }, fijaSemanal: false, creadaEn: '', ...extra,
})

describe('clientes por recuperar', () => {
  it('lista faltas primero y luego inactivos, sin los que siguen jugando', () => {
    const lista = porRecuperar([
      reserva('viejo', '2026-03-01'),
      reserva('reciente', '2026-03-25'),
      reserva('falto', '2026-03-28', { dias: { '2026-03-28': { noLlego: true } } }),
      reserva('vuelve', '2026-03-01'), reserva('vuelve', '2026-04-02'),
      reserva('fijo', '2026-03-03', { fijaSemanal: true }),
    ], hoy, ahora, 14)
    expect(lista.map((c) => [c.nombre, c.motivo, c.dias])).toEqual([['falto', 'falto', 3], ['viejo', 'inactivo', 30]])
  })
})
