import { describe, expect, it } from 'vitest'
import { isSecretKey } from '../config'
import { parseEmail, parsePhone } from './contact'

describe('parsePhone', () => {
  it('normaliza el formato local a E.164', () => {
    expect(parsePhone('099 123 4567', 'EC')).toBe('+593991234567')
    expect(parsePhone('300 123 4567', 'CO')).toBe('+573001234567')
  })
  it('respeta un número internacional aunque el país elegido sea otro', () => {
    expect(parsePhone('+51 987 654 321', 'EC')).toBe('+51987654321')
  })
  it('rechaza números imposibles', () => {
    expect(parsePhone('12', 'EC')).toBeNull()
    expect(parsePhone('', 'EC')).toBeNull()
  })
})

it('parseEmail limpia y valida', () => {
  expect(parseEmail('  Ana@Correo.COM ')).toBe('ana@correo.com')
  expect(parseEmail('ana@correo')).toBeNull()
})

it('isSecretKey detecta claves que no deben llegar al navegador', () => {
  const jwt = (role: string) => `x.${btoa(JSON.stringify({ role }))}.y`
  expect(isSecretKey('sb_secret_abc')).toBe(true)
  expect(isSecretKey(jwt('service_role'))).toBe(true)
  expect(isSecretKey(jwt('anon'))).toBe(false)
  expect(isSecretKey('sb_publishable_abc')).toBe(false)
})
