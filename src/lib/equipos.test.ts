import { describe, expect, it } from 'vitest'
import type { Refuerzo, Reta } from '../types/app'
import { confirmarMarcador, cuposLibres, faseDe, proponerMarcador, puedeUnirse, responderPostulacion } from './equipos'

const ahora = new Date('2026-03-04T23:00:00')
const reta: Reta = {
  id: 't', equipoLocal: 'A', equipoRival: 'B', creadorId: 'u', formato: 'futbol7', categoria: 'libre',
  fecha: '2026-03-04', hora: '19:00', canchaId: 'c', estado: 'aceptada',
}

describe('acta con doble validación', () => {
  it('no se carga antes de terminar el partido', () => {
    const temprano = new Date('2026-03-04T20:00:00')
    expect(faseDe(reta, 'local', temprano)).toBe('por_jugar')
    expect(proponerMarcador(reta, 'local', 1, 0, temprano).acta).toBeUndefined()
  })
  it('quien propone no puede validarse a sí mismo', () => {
    const r = proponerMarcador(reta, 'local', 3, 2, ahora)
    expect(faseDe(r, 'local', ahora)).toBe('espera_rival')
    expect(confirmarMarcador(r, 'local', ahora).estado).toBe('aceptada')
    expect(proponerMarcador(r, 'local', 9, 0, ahora).acta?.golesLocal).toBe(3)
  })
  it('se valida cuando el otro confirma y ya no cambia', () => {
    const r = confirmarMarcador(proponerMarcador(reta, 'local', 3, 2, ahora), 'rival', ahora)
    expect(r.estado).toBe('jugada')
    expect(proponerMarcador(r, 'rival', 0, 5, ahora)).toBe(r)
  })
  it('una corrección devuelve el turno al primero', () => {
    const r = proponerMarcador(proponerMarcador(reta, 'local', 3, 2, ahora), 'rival', 2, 2, ahora)
    expect(r.acta).toMatchObject({ golesLocal: 2, propuestoPor: 'rival', corregida: true })
    expect(faseDe(r, 'local', ahora)).toBe('me_toca')
    expect(confirmarMarcador(r, 'local', ahora).estado).toBe('jugada')
  })
})

describe('refuerzos', () => {
  const p = (jugadorId: string) => ({ jugadorId, nombre: jugadorId, posicion: 'medio' as const, condicion: 'suplente' as const, estado: 'pendiente' as const })
  const f: Refuerzo = {
    id: 'f', tipo: 'refuerzo', autorId: 'u', titulo: 'A', categoria: 'libre', zona: '', estado: 'abierto', creadoEn: '',
    cupos: 1, fecha: '2026-03-05', hora: '19:00', canchaId: 'c', postulaciones: [p('x'), p('y')],
  }
  it('al llenarse se cierra y no acepta de más', () => {
    const lleno = responderPostulacion(f, 'x', true)
    expect([cuposLibres(lleno), lleno.estado]).toEqual([0, 'cerrado'])
    expect(cuposLibres(responderPostulacion(lleno, 'y', true))).toBe(0)
  })
  it('rechazar no gasta cupo', () => expect(cuposLibres(responderPostulacion(f, 'x', false))).toBe(1))
  it('las categorías por edad no se mezclan', () => {
    expect(puedeUnirse('infantil', 'libre')).toBe(false)
    expect(puedeUnirse('juvenil', 'juvenil')).toBe(true)
    expect(puedeUnirse('libre', 'juvenil')).toBe(true)
  })
})
