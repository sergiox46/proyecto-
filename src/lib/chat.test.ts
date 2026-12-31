import { describe, expect, it } from 'vitest'
import type { Conversacion, Mensaje, PartidoChat, Reta } from '../types/app'
import { agregarMensaje, chatsDe, ordenar, retoPendiente, textoManana } from './chat'

const ahora = new Date('2026-03-04T18:00:00')
const partido: PartidoChat = { fecha: '2026-03-04', hora: '20:30', canchaId: 'c', cupo: 10, asistencia: [{ jugadorId: 'x', nombre: 'X', estado: 'confirmado' }] }
const msj = (id: string, enviadoEn: string): Mensaje => ({ id, autorId: 'yo', texto: 'hola', enviadoEn })
const base = { titulo: '', sinLeer: { jugador: 0, anfitrion: 0 } }
const reto: Conversacion = { ...base, id: 'r', tipo: 'reta', retaId: 't', retoDeclinado: false, partido, mensajes: [msj('1', '2026-03-01')] }
const equipo: Conversacion = { ...base, id: 'e', tipo: 'equipo', partido, mensajes: [msj('2', '2026-03-03')] }
const canchero: Conversacion = { ...base, id: 'k', tipo: 'canchero', jugadorNombre: 'S', mensajes: [msj('3', '2026-03-04')] }
const reta: Reta = { id: 't', equipoLocal: 'A', creadorId: 'u', formato: 'futbol7', categoria: 'libre', fecha: '2026-03-04', hora: '20:30', canchaId: 'c', estado: 'busca_rival' }

describe('chat', () => {
  it('un reto está pendiente hasta que se responde o empieza', () => {
    expect(retoPendiente(reto, [reta], ahora)).toBe(reta)
    expect(retoPendiente(reto, [{ ...reta, estado: 'aceptada' }], ahora)).toBeUndefined()
    expect(retoPendiente({ ...reto, retoDeclinado: true } as Conversacion, [reta], ahora)).toBeUndefined()
    expect(retoPendiente(reto, [reta], new Date('2026-03-04T21:00:00'))).toBeUndefined()
  })
  it('lo pendiente va primero y luego lo reciente', () => {
    expect(ordenar([equipo, canchero, reto], [reta], ahora).map((c) => c.id)).toEqual(['r', 'k', 'e'])
  })
  it('cada jugador cuenta una sola vez en la asistencia', () => {
    const yo = { jugadorId: 'yo', nombre: 'Yo' }
    let c = agregarMensaje(equipo, msj('a', ''), 'jugador', { ...yo, estado: 'confirmado' })
    c = agregarMensaje(c, msj('b', ''), 'jugador', { ...yo, estado: 'tarde' })
    expect(c.tipo === 'equipo' && c.partido?.asistencia.map((x) => x.estado)).toEqual(['confirmado', 'tarde'])
    c = agregarMensaje(c, msj('c', ''), 'jugador', null)
    expect(c.tipo === 'equipo' && c.partido?.asistencia).toHaveLength(1)
  })
  it('el mensaje queda sin leer solo para el otro lado', () => {
    expect(agregarMensaje(canchero, msj('a', ''), 'jugador').sinLeer).toEqual({ jugador: 0, anfitrion: 1 })
    expect(agregarMensaje(canchero, msj('a', ''), 'anfitrion').sinLeer).toEqual({ jugador: 1, anfitrion: 0 })
  })
  it('el canchero no ve chats de equipos ni retas', () => {
    expect(chatsDe([equipo, reto, canchero], 'anfitrion').map((c) => c.id)).toEqual(['k'])
  })
  it('"mañana a esta hora" usa la hora del partido', () => {
    expect(textoManana(partido, '2026-03-04')).toBe('¿Y si jugamos mañana a las 20:30?')
    expect(textoManana(partido, '2026-03-03')).toBe('Nos vemos mañana a las 20:30')
  })
})
