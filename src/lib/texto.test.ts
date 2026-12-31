import { describe, expect, it } from 'vitest'
import { DEMO } from '../data/demo'
import { reductor } from '../state/reductor'
import { limpiar, limpiarTodo } from './texto'

describe('textos', () => {
  it('quita etiquetas, también las que se forman al quitar otra', () => {
    expect(limpiar('<img src=x onerror=alert(1)>Hola')).toBe('Hola')
    expect(limpiar('<<b>script>alert(1)</script>')).toBe('alert(1)')
    expect(limpiar('Los Tigres <script')).toBe('Los Tigres ')
  })
  it('respeta lo que la gente escribe de verdad', () => {
    expect(limpiar('I <3 ⚽ 👨‍👩‍👧 y 5 < 6\nñandú')).toBe('I <3 ⚽ 👨‍👩‍👧 y 5 < 6\nñandú')
  })
  it('quita caracteres invisibles y los que invierten el texto', () => {
    expect(limpiar('a\u202Eb\u200Bc\u0007d')).toBe('abcd')
  })
  it('limpia por dentro sin tocar archivos ni fechas', () => {
    const en = new Date()
    expect(limpiarTodo({ a: ['<b>x</b>'], url: 'blob:https://x/<a>', en, n: 1 })).toEqual({ a: ['x'], url: 'blob:https://x/<a>', en, n: 1 })
  })
  it('nada llega sucio al estado de la app', () => {
    const d = reductor(DEMO, { tipo: 'editar_perfil', datos: { nombre: 'Ana<svg onload=alert(1)>' }, actor: { actorId: 'u-sergio', actorRol: 'jugador' }, ahora: new Date() })
    expect(d.perfiles.jugador.nombre).toBe('Ana')
  })
})
