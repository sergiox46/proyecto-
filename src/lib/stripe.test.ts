import { createHmac } from 'node:crypto'
import { expect, it } from 'vitest'
import { checkoutParams, isValidStripeSignature } from '../../supabase/functions/_shared/stripe'

const secret = 'whsec_prueba'
const body = '{"type":"checkout.session.completed"}'
const now = 1_800_000_000_000
const sign = (t: number, key = secret) => `t=${t},v1=${createHmac('sha256', key).update(`${t}.${body}`).digest('hex')}`

it('acepta solo webhooks firmados, recientes y sin alterar', async () => {
  const t = now / 1000
  expect(await isValidStripeSignature(body, sign(t), secret, now)).toBe(true)
  expect(await isValidStripeSignature(body + ' ', sign(t), secret, now)).toBe(false)
  expect(await isValidStripeSignature(body, sign(t, 'otra'), secret, now)).toBe(false)
  expect(await isValidStripeSignature(body, sign(t - 600), secret, now)).toBe(false)
  expect(await isValidStripeSignature(body, null, secret, now)).toBe(false)
  expect(await isValidStripeSignature(body, `t=${t},v1=`, '', now)).toBe(false)
})

it('cobra el anticipo exacto en centavos', () => {
  const params = checkoutParams({ id: 'b1', advance_due: 19.99 }, 'La 10', 'https://app.test')
  expect(params.get('line_items[0][price_data][unit_amount]')).toBe('1999')
  expect(params.get('metadata[booking_id]')).toBe('b1')
})
