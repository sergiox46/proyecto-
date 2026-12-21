// Edge Function: crea el PaymentIntent de Stripe para el anticipo de una reserva.
// El monto se lee de la base de datos (nunca del navegador).
//
// Secretos requeridos (supabase secrets set ...):
//   STRIPE_SECRET_KEY, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
import Stripe from 'npm:stripe@17';
import { createClient } from 'npm:@supabase/supabase-js@2';

const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY')!);
const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, content-type, apikey',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const token = req.headers.get('Authorization')?.replace('Bearer ', '');
    const { data: auth } = await admin.auth.getUser(token);
    if (!auth.user) return json({ error: 'No autenticado' }, 401);

    const { bookingId, currency = 'cop' } = await req.json();
    const { data: b } = await admin.from('bookings').select('*').eq('id', bookingId).single();
    if (!b || b.user_id !== auth.user.id) return json({ error: 'Reserva no encontrada' }, 404);
    if (b.status !== 'pending' || b.payment_status !== 'processing' || b.payment_method !== 'card') {
      return json({ error: 'La reserva no está esperando pago' }, 409);
    }

    const intent = await stripe.paymentIntents.create(
      {
        amount: b.deposit * 100, // COP se expresa en centavos en Stripe
        currency,
        automatic_payment_methods: { enabled: true, allow_redirects: 'never' },
        description: `Anticipo reserva ${b.code}`,
        metadata: { booking_id: b.id, booking_code: b.code },
      },
      { idempotencyKey: `deposit-${b.id}` }
    );
    return json({ clientSecret: intent.client_secret });
  } catch (err) {
    return json({ error: String(err?.message || err) }, 500);
  }
});

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
