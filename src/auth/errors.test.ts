import { describe, expect, it } from 'vitest'
import { toAuthFailure } from './errors'

// Mensajes copiados de respuestas reales de GoTrue v2.200.
describe('toAuthFailure', () => {
  it('lee los segundos de espera que dice el servidor', () => {
    const failure = toAuthFailure({
      code: 'over_email_send_rate_limit',
      status: 429,
      message: 'For security purposes, you can only request this after 59 seconds.',
    })
    expect(failure.extra.retryAfter).toBe(59)
    expect(failure.extra.dev).toBeUndefined()
  })

  it('distingue el cupo por hora del proyecto de la pausa por usuario', () => {
    const failure = toAuthFailure({ code: 'over_email_send_rate_limit', message: 'email rate limit exceeded' })
    expect(failure.extra.retryAfter).toBeUndefined()
    expect(failure.extra.dev?.steps.join()).toContain('SMTP')
  })

  it('explica al desarrollador que falta Twilio sin contárselo al usuario', () => {
    const failure = toAuthFailure({ code: 'sms_send_failed', message: 'Error sending confirmation OTP to provider' }, 'phone')
    expect(failure.extra.dev?.steps.join()).toContain('Twilio')
    expect(failure.message).not.toMatch(/twilio|supabase/i)
  })

  it.each([
    { code: 'email_address_not_authorized', message: 'Email address not authorized' },
    { code: 'unexpected_failure', status: 500, message: 'Error sending confirmation email' },
  ])('reconoce un SMTP sin configurar: $code', (error) => {
    expect(toAuthFailure(error).extra.dev?.steps.join()).toContain('SMTP')
  })

  it('avisa si falta la migración', () => {
    expect(toAuthFailure({ code: 'PGRST205', message: 'x' }).extra.dev?.title).toContain('migración')
  })

  it('no pierde un error desconocido', () => {
    expect(toAuthFailure({ code: 'algo_nuevo', message: 'boom' }).extra.raw).toContain('boom')
  })
})
