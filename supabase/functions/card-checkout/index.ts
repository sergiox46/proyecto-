// Crea una página de pago de Stripe para el anticipo de una reserva propia.
import { checkoutParams } from '../_shared/stripe.ts'

const env = (name: string) => Deno.env.get(name) ?? ''
const appUrl = env('APP_URL')
const cors = {
  'Access-Control-Allow-Origin': appUrl,
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
}
const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'content-type': 'application/json' } })

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response(null, { headers: cors })
  if (!env('STRIPE_SECRET_KEY') || !appUrl) return reply(503, { error: 'Los pagos con tarjeta no están configurados' })
  const { booking_id } = await request.json().catch(() => ({}))
  if (!/^[0-9a-f-]{36}$/.test(booking_id ?? '')) return reply(400, { error: 'Reserva no válida' })

  // Se consulta con el token del usuario: RLS decide si puede ver la reserva.
  const read = async (path: string) => {
    const response = await fetch(`${env('SUPABASE_URL')}/rest/v1/${path}`, {
      headers: { apikey: env('SUPABASE_ANON_KEY'), Authorization: request.headers.get('Authorization') ?? '' },
    })
    return response.ok ? (await response.json())[0] : null
  }
  const settings = await read('platform_settings?select=card_payments_enabled')
  if (!settings?.card_payments_enabled) return reply(403, { error: 'Los pagos con tarjeta están desactivados' })
  const booking = await read(`bookings?id=eq.${booking_id}&status=eq.pending_advance&select=id,advance_due,fields(name,status)`)
  if (!booking || booking.fields?.status !== 'active') return reply(404, { error: 'Esta reserva no espera un pago' })

  const response = await fetch('https://api.stripe.com/v1/checkout/sessions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env('STRIPE_SECRET_KEY')}`, 'content-type': 'application/x-www-form-urlencoded' },
    body: checkoutParams(booking, booking.fields.name, appUrl),
  })
  const session = await response.json()
  if (!response.ok) {
    console.error('stripe', session.error?.code, session.error?.message)
    return reply(502, { error: 'No pudimos abrir el pago. Inténtalo otra vez.' })
  }
  return reply(200, { url: session.url })
})
