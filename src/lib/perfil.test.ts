import { describe, expect, it } from 'vitest'
import { DEMO } from '../data/demo'
import { reductor } from '../state/reductor'
import type { DatosEditables, Perfil, Reta } from '../types/app'
import { leerFormulario, marcas } from './perfil'

const perfil = { ...DEMO.perfiles.jugador, partidosGanados: 10, racha: 2, equipos: [{ id: 'e', nombre: 'Mío', capitan: true }] } as Perfil
const reta = (fecha: string, golesLocal: number, golesRival: number, extra: Partial<Reta> = {}): Reta => ({
  id: fecha, equipoLocal: 'Mío', equipoRival: 'Otro', creadorId: 'u', formato: 'futbol7', categoria: 'libre', fecha, hora: '20:00', canchaId: 'c', estado: 'jugada',
  acta: { golesLocal, golesRival, propuestoPor: 'local', corregida: false, validadaEn: 'x' }, ...extra,
})

describe('marcas', () => {
  it('una victoria validada suma a ganados y a la racha', () => {
    expect(marcas(perfil, [reta('2026-03-01', 2, 1)])).toEqual({ ganados: 11, racha: 3 })
    expect(marcas(perfil, [reta('2026-03-01', 1, 4, { equipoLocal: 'Otro', equipoRival: 'Mío' })])).toEqual({ ganados: 11, racha: 3 })
  })
  it('empate y derrota cortan la racha, por orden de fecha', () => {
    expect(marcas(perfil, [reta('2026-03-02', 3, 0), reta('2026-03-01', 1, 1)])).toEqual({ ganados: 11, racha: 1 })
  })
  it('sin validar o de otros equipos no cuenta', () => {
    expect(marcas(perfil, [reta('2026-03-01', 5, 0, { estado: 'aceptada' }), reta('2026-03-01', 5, 0, { equipoLocal: 'X' })])).toEqual({ ganados: 10, racha: 2 })
  })
})

describe('editar perfil', () => {
  it('edad y zona son opcionales', () => {
    expect(leerFormulario({ nombre: ' Ana ', zona: ' ', edad: '' })).toEqual({ nombre: 'Ana', zona: undefined, edad: undefined, avatarUrl: undefined })
  })
  it('rechaza nombre vacío y edades imposibles', () => {
    expect(leerFormulario({ nombre: ' ', zona: '', edad: '' })).toMatch('nombre')
    for (const edad of ['4', '101', '20.5', 'abc']) expect(leerFormulario({ nombre: 'Ana', zona: '', edad })).toMatch('edad')
  })
  it('nadie puede subirse de rol ni cambiar sus marcas', () => {
    const datos = { nombre: 'Ana', rol: 'admin', nivel: 99 } as DatosEditables
    const d = reductor(DEMO, { tipo: 'editar_perfil', datos, actor: { actorId: 'u-sergio', actorRol: 'jugador' }, ahora: new Date() })
    expect(d.perfiles.jugador).toMatchObject({ nombre: 'Ana', rol: 'jugador', nivel: 14 })
    expect(d.perfiles.admin).toBe(DEMO.perfiles.admin)
  })
})
