// Edge Function: webhook de Stripe. Confirma la reserva cuando el anticipo se cobra
// y libera el horario si el pago falla.
//
// Secretos: STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
// Despliega con: supabase functions deploy stripe-webhook --no-verify-jwt
// Eventos a enviar desde Stripe: payment_intent.succeeded, payment_intent.payment_failed
import Stripe from 'npm:stripe@17';
import { createClient } from 'npm:@supabase/supabase-js@2';

const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY')!);
const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

Deno.serve(async (req) => {
  const signature = req.headers.get('stripe-signature');
  const body = await req.text();
  let event: Stripe.Event;
  try {
    event = await stripe.webhooks.constructEventAsync(body, signature!, Deno.env.get('STRIPE_WEBHOOK_SECRET')!);
  } catch {
    return new Response('Firma inválida', { status: 400 });
  }

  const intent = event.data.object as Stripe.PaymentIntent;
  const bookingId = intent.metadata?.booking_id;
  if (!bookingId) return new Response('ok');

  if (event.type === 'payment_intent.succeeded') {
    let brand = null;
    let last4 = null;
    if (typeof intent.payment_method === 'string') {
      const pm = await stripe.paymentMethods.retrieve(intent.payment_method);
      brand = pm.card?.brand ?? null;
      last4 = pm.card?.last4 ?? null;
    }
    await admin.rpc('confirm_card_payment', { p_booking_id: bookingId, p_provider_id: intent.id, p_brand: brand, p_last4: last4 });
  }

  if (event.type === 'payment_intent.payment_failed') {
    await admin.from('bookings').update({ status: 'cancelled', payment_status: 'failed' })
      .eq('id', bookingId).eq('status', 'pending').eq('payment_status', 'processing');
    await admin.from('booking_slots').delete().eq('booking_id', bookingId);
  }

  return new Response('ok');
});
