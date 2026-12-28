// Sin SDK: solo fetch y WebCrypto. El número de tarjeta se escribe en la página de Stripe
// y nunca pasa por nuestros servidores ni por la base de datos.

const encoder = new TextEncoder()

async function hmacHex(secret: string, payload: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(payload))
  return Array.from(new Uint8Array(signature), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

/** Valida la cabecera Stripe-Signature, con 5 minutos de tolerancia contra repeticiones. */
export async function isValidStripeSignature(body: string, header: string | null, secret: string, now = Date.now()): Promise<boolean> {
  if (!header || !secret) return false
  const parts = header.split(',').map((part) => part.split('=', 2) as [string, string])
  const timestamp = parts.find(([name]) => name === 't')?.[1]
  if (!timestamp || Math.abs(now / 1000 - Number(timestamp)) > 300) return false
  const expected = await hmacHex(secret, `${timestamp}.${body}`)
  return parts.some(([name, value]) => name === 'v1' && safeEqual(value, expected))
}

export function checkoutParams(booking: { id: string; advance_due: number }, fieldName: string, appUrl: string): URLSearchParams {
  return new URLSearchParams({
    mode: 'payment',
    client_reference_id: booking.id,
    success_url: `${appUrl}/reservas?pago=ok`,
    cancel_url: `${appUrl}/reservas`,
    'line_items[0][quantity]': '1',
    'line_items[0][price_data][currency]': 'usd',
    'line_items[0][price_data][unit_amount]': String(Math.round(Number(booking.advance_due) * 100)),
    'line_items[0][price_data][product_data][name]': `Anticipo: ${fieldName}`,
    'metadata[booking_id]': booking.id,
  })
}
