import { describe, expect, it } from 'vitest'
import { pinCorrecto, respuestaValida, trasFallo, type Intentos } from './acceso'

describe('acceso del creador', () => {
  it('acepta solo el PIN de prueba', async () => {
    expect(await pinCorrecto('262626')).toBe(true)
    for (const mal of ['262627', '26262', '2626266', '']) expect(await pinCorrecto(mal)).toBe(false)
  })
  it('el PIN no está escrito en el código de la app', () => {
    const archivos = import.meta.glob<string>(['/src/**/*.{ts,tsx}', '!/src/**/*.test.ts'], { query: '?raw', import: 'default', eager: true })
    expect(Object.keys(archivos).length).toBeGreaterThan(30)
    for (const texto of Object.values(archivos)) expect(texto).not.toContain('262626')
  })
  it('bloquea al quinto fallo y cada vez más tiempo, hasta una hora', () => {
    let i: Intentos = { fallos: 0, hasta: 0 }
    const minutos = Array.from({ length: 13 }, () => { i = trasFallo(i, 0, 5, 1); return i.hasta / 60_000 })
    expect(minutos).toEqual([0, 0, 0, 0, 1, 2, 4, 8, 16, 32, 60, 60, 60])
  })
  it('rechaza respuestas de otro pedido u otra página', () => {
    const reto = new Uint8Array([1, 2, 3])
    const datos = (o: object) => new TextEncoder().encode(JSON.stringify({ type: 'webauthn.get', challenge: 'AQID', origin: 'https://a', ...o })).buffer as ArrayBuffer
    expect(respuestaValida(datos({}), 'webauthn.get', reto, 'https://a')).toBe(true)
    for (const o of [{ challenge: 'AQIE' }, { origin: 'https://b' }, { type: 'webauthn.create' }]) expect(respuestaValida(datos(o), 'webauthn.get', reto, 'https://a')).toBe(false)
  })
})
