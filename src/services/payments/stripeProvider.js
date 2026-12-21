/**
 * Pasarela Stripe (Stripe Elements).
 *
 * Flujo:
 *  1. La app crea la reserva en estado "pending/processing" (aparta el horario).
 *  2. Se pide a TU backend un PaymentIntent para esa reserva:
 *       POST {VITE_PAYMENTS_API_URL}/create-payment-intent  { bookingId }
 *     El backend calcula el monto desde la base de datos (nunca desde el navegador).
 *     Ejemplo listo para Supabase: supabase/functions/create-payment-intent.
 *  3. Stripe.js confirma el pago con la tarjeta capturada por Stripe (los datos de
 *     tarjeta nunca pasan por nuestro código → cumplimiento PCI).
 *  4. Un webhook de Stripe marca la reserva como confirmada en el servidor.
 */
import { APP, PAYMENTS } from '../../config.js';

export const id = 'stripe';
export const usesOwnForm = false;

let stripePromise;
function loadStripe() {
  if (!stripePromise) {
    stripePromise = new Promise((resolve, reject) => {
      if (window.Stripe) return resolve(window.Stripe(PAYMENTS.stripePublishableKey, { locale: 'es' }));
      const s = document.createElement('script');
      s.src = 'https://js.stripe.com/v3/';
      s.onload = () => resolve(window.Stripe(PAYMENTS.stripePublishableKey, { locale: 'es' }));
      s.onerror = () => reject(new Error('No se pudo cargar la pasarela de pago.'));
      document.head.appendChild(s);
    });
  }
  return stripePromise;
}

/** Monta el campo seguro de tarjeta de Stripe dentro de `el`. */
export async function mount(el) {
  if (!PAYMENTS.stripePublishableKey) throw new Error('Falta VITE_STRIPE_PUBLISHABLE_KEY.');
  const stripe = await loadStripe();
  const elements = stripe.elements({ locale: 'es' });
  const card = elements.create('card', {
    hidePostalCode: true,
    style: {
      base: { color: '#f1f7f3', fontSize: '16px', iconColor: '#22e57a', '::placeholder': { color: '#5d6e65' } },
      invalid: { color: '#ff5d5d', iconColor: '#ff5d5d' },
    },
  });
  card.mount(el);
  return { stripe, card, destroy: () => card.destroy() };
}

export async function pay({ handle, booking, holderName, authToken }) {
  if (!PAYMENTS.apiUrl) return { status: 'failed', message: 'Falta VITE_PAYMENTS_API_URL.' };
  const res = await fetch(`${PAYMENTS.apiUrl}/create-payment-intent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}) },
    body: JSON.stringify({ bookingId: booking.id, currency: APP.currency.toLowerCase() }),
  });
  if (!res.ok) return { status: 'failed', message: 'No se pudo iniciar el pago. Intenta de nuevo.' };
  const { clientSecret } = await res.json();

  const result = await handle.stripe.confirmCardPayment(clientSecret, {
    payment_method: { card: handle.card, billing_details: { name: holderName } },
  });
  if (result.error) return { status: 'failed', message: result.error.message };
  const pi = result.paymentIntent;
  if (pi.status !== 'succeeded') return { status: 'failed', message: 'El pago no se completó.' };
  return { status: 'approved', providerId: pi.id, brand: '', last4: '' };
}
