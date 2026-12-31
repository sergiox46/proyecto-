import { describe, expect, it } from 'vitest'
import { origenesDe, regresoSeguro, salidaSegura } from './regreso'

const LISTA = origenesDe('https://cancha.example, https://www.cancha.example/ruta')
describe('regreso del inicio de sesión', () => {
  it('vuelve a la raíz de la app', () => {
    expect(regresoSeguro('https://cancha.example', '/', LISTA)).toBe('https://cancha.example/')
    expect(regresoSeguro('https://www.cancha.example', '/', LISTA)).toBe('https://www.cancha.example/')
    expect(regresoSeguro('http://localhost:5173', '/', [])).toBe('http://localhost:5173/')
  })
  it.each([['https://cancha.example.evil.com', '/'], ['https://evil.com', '/'], ['http://cancha.example', '/'], ['https://cancha.example', 'https://evil.com/'], ['https://cancha.example', '//evil.com']])('rechaza %s %s', (origen, base) => {
    expect(() => regresoSeguro(origen, base, LISTA)).toThrow()
  })
  it('sin lista exige https', () => expect(() => regresoSeguro('http://otra.com', '/', [])).toThrow())
  it('solo sale por el servidor de cuentas', () => {
    expect(salidaSegura('https://x.supabase.co/auth/v1/authorize?provider=google', 'https://x.supabase.co')).toContain('provider=google')
    expect(() => salidaSegura('https://evil.com/auth/v1/authorize', 'https://x.supabase.co')).toThrow()
    expect(() => salidaSegura('javascript:alert(1)', 'https://x.supabase.co')).toThrow()
  })
})
