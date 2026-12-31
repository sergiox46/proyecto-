import { describe, expect, it } from 'vitest'
import { CONFIG_INICIAL, metodosDe, problemaConjunto } from './config'
import { codigoValido, correoValido, esDeRed, faltan, leerVuelta, mensajeDe, SIN_SENAL, sinVuelta, type Cuenta } from './sesion'
import { aInternacional, paisDe, separar } from './telefono'

const cuenta: Cuenta = { id: 'a', rol: 'jugador', nombre: 'Ana', zona: 'Centro', telefono: '+50377778888', xp: 0, racha: 0, partidosJugados: 0, partidosGanados: 0, creadoEn: '' }

describe('primeros datos', () => {
  it('no pide nada si está completo', () => expect(faltan(cuenta)).toEqual([]))
  it('pide lo que falta y no acepta el nombre provisional', () => expect(faltan({ ...cuenta, nombre: 'Jugador', zona: ' ', telefono: undefined })).toEqual(['nombre', 'zona', 'telefono']))
})

describe('vuelta de Google o Facebook', () => {
  const de = (s: string) => new URL(`https://cancha.app/${s}`)
  it('lee el código', () => expect(leerVuelta(de('?code=abc'))).toEqual({ codigo: 'abc' }))
  it('lee errores en la consulta y tras la almohadilla', () => {
    expect(leerVuelta(de('?error=access_denied&error_description=No'))).toEqual({ error: { code: 'access_denied', message: 'No' } })
    expect(leerVuelta(de('#error=access_denied&error_code=otp_expired'))?.error?.code).toBe('otp_expired')
  })
  it('ignora la navegación normal', () => expect(leerVuelta(de('#/reservas/reservar/c-1'))).toBeNull())
  it('limpia la dirección sin tocar lo demás', () => {
    expect(sinVuelta(de('?code=abc&x=1#/chat'))).toBe('/?x=1#/chat')
    expect(sinVuelta(de('?error=a#error=a'))).toBe('/')
  })
})

describe('mensajes', () => {
  it('distingue la señal de la cuenta', () => {
    expect(mensajeDe({ name: 'AuthRetryableFetchError', status: 0, message: 'Failed to fetch' })).toBe(SIN_SENAL)
    expect(mensajeDe({ code: 'otp_expired' }, false)).toBe(SIN_SENAL)
    expect(esDeRed({ name: 'AuthRetryableFetchError', status: 503 })).toBe(false)
  })
  it('explica el código, la espera y lo apagado', () => {
    expect(mensajeDe({ code: 'otp_expired' })).toMatch('ya venció')
    expect(mensajeDe({ code: 'over_sms_send_rate_limit', message: 'you can only request this after 42 seconds.' })).toMatch('42 segundos')
    expect(mensajeDe({ code: 'provider_disabled' })).toMatch('no está disponible')
  })
  it('nunca muestra el texto técnico', () => expect(mensajeDe({ code: 'constructor', message: 'Database error saving new user' })).toMatch('Algo falló'))
})

describe('teléfono', () => {
  it.each([['7777 8888', 'SV', '+50377778888'], ['503 7777-8888', 'SV', '+50377778888'], ['+1 (809) 555-0101', 'SV', '+18095550101'], ['0412 555 0101', 'VE', '+584125550101'], ['0050377778888', 'MX', '+50377778888']])(
    '%s en %s', (t, p, n) => expect(aInternacional(t, p)).toEqual({ numero: n }))
  it.each([['', 'SV'], ['7777', 'SV'], ['555 0101', 'MX'], ['+123', 'SV']])('rechaza "%s" en %s', (t, p) => expect(aInternacional(t, p)).toHaveProperty('problema'))
  it('deduce el país del reloj y separa lo guardado', () => {
    expect(paisDe('America/El_Salvador')).toBe('SV')
    expect(paisDe('America/Argentina/Cordoba')).toBe('AR')
    expect(paisDe('UTC', 'es-CO')).toBe('CO')
    expect(separar('+50377778888', 'MX')).toEqual({ paisId: 'SV', local: '77778888' })
    expect(separar('+18095550101', 'DO')).toEqual({ paisId: 'DO', local: '8095550101' })
  })
})

describe('formas de entrar', () => {
  it('valida correo y código', () => {
    expect([correoValido('a@b.co'), correoValido('a@b'), codigoValido('123456'), codigoValido('12345')]).toEqual([true, false, true, false])
  })
  it('siempre queda una', () => {
    const solo = { ...CONFIG_INICIAL, 'acceso.google': false, 'acceso.facebook': false, 'acceso.telefono': false }
    expect(metodosDe(solo)).toEqual(['correo'])
    expect(problemaConjunto(solo)).toBe('')
    expect(problemaConjunto({ ...solo, 'acceso.correo': false })).not.toBe('')
  })
})
