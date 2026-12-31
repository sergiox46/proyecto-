import { describe, expect, it } from 'vitest'
import { codigoCorto, firmarPase, leerPase, limpiarCodigo, verCodigo } from './pase'

describe('pase de membresía', () => {
  it('la firma solo vale para su compra', async () => {
    const [a, b] = await Promise.all([firmarPase('uno'), firmarPase('dos')])
    expect(await leerPase(a)).toBe('uno')
    expect(await leerPase(a.replace('uno', 'dos'))).toBeUndefined()
    expect(await leerPase(`CANCHA1.uno.${b.split('.')[2]}`)).toBeUndefined()
    expect(await Promise.all(['', 'https://x.com', 'CANCHA1.uno', `${a}0`].map(leerPase))).toEqual([undefined, undefined, undefined, undefined])
  })
  it('el código corto se dicta sin letras confusas y se limpia al escribirlo', () => {
    const lista = Array.from({ length: 200 }, codigoCorto)
    expect(lista.every((c) => /^[A-HJKMNP-Z2-9]{8}$/.test(c))).toBe(true)
    expect(new Set(lista).size).toBe(200)
    expect([limpiarCodigo(' k7mp-3wxa9 '), verCodigo('K7MP3WXA')]).toEqual(['K7MP3WXA', 'K7MP-3WXA'])
  })
})
