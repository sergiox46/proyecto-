// Stripe llama aquí al completarse un pago. Es lo único que confirma una reserva pagada con tarjeta:
// que el navegador vuelva a success_url no demuestra nada.
import { isValidStripeSignature } from '../_shared/stripe.ts'

const env = (name: string) => Deno.env.get(name) ?? ''

Deno.serve(async (request) => {
  const body = await request.text()
  if (!(await isValidStripeSignature(body, request.headers.get('stripe-signature'), env('STRIPE_WEBHOOK_SECRET')))) {
    return new Response('firma no válida', { status: 400 })
  }
  const event = JSON.parse(body)
  const session = event.data?.object
  if (event.type !== 'checkout.session.completed' || session.payment_status !== 'paid') return new Response('ignorado')

  const response = await fetch(`${env('SUPABASE_URL')}/rest/v1/rpc/confirm_card_payment`, {
    method: 'POST',
    headers: {
      apikey: env('SUPABASE_SERVICE_ROLE_KEY'),
      Authorization: `Bearer ${env('SUPABASE_SERVICE_ROLE_KEY')}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      p_booking: session.metadata?.booking_id,
      p_provider: 'stripe',
      p_ref: session.id,
      p_amount: session.amount_total / 100,
      p_currency: session.currency,
    }),
  })
  // Un error hace que Stripe reintente; la función ignora los duplicados.
  if (!response.ok) console.error('confirm_card_payment', response.status, await response.text())
  return new Response(response.ok ? await response.text() : 'error', { status: response.ok ? 200 : 500 })
})
