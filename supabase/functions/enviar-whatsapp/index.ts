import { Webhook } from 'npm:standardwebhooks@1.4.2'
import { llamar, type Intento } from '../_shared/comun.ts'

/**
 * Hook "Send SMS" de Auth. Supabase lo llama así, pero aquí el código sale solo por WhatsApp (API oficial de Meta).
 * Pasan por aquí todos los códigos a un teléfono, venga de donde venga el pedido. Máximo 5 por número cada hora.
 *
 * WhatsApp solo deja escribirle primero a alguien con una plantilla aprobada: la de códigos es de categoría
 * "Autenticación" con botón de copiar código. El texto lo pone WhatsApp; nosotros mandamos el código.
 */
const fallo = (codigo: number, mensaje: string) => Response.json({ error: { http_code: codigo, message: mensaje } })

Deno.serve(async (pedido) => {
  const texto = await pedido.text()
  let datos: { user?: { phone?: string; new_phone?: string }; sms?: { otp?: string } } | undefined
  // Puede haber dos secretos separados por "|" mientras se cambia uno por otro.
  for (const s of (Deno.env.get('SEND_SMS_HOOK_SECRET') ?? '').split('|').filter(Boolean)) {
    try {
      datos = new Webhook(s.replace('v1,whsec_', '')).verify(texto, Object.fromEntries(pedido.headers)) as typeof datos
      break
    } catch {
      /* se prueba el siguiente */
    }
  }
  if (!datos) return new Response(JSON.stringify({ error: 'firma' }), { status: 401 })

  // Al cambiar de número, el código va al nuevo.
  const numero = (datos.user?.new_phone || datos.user?.phone || '').replace(/\D/g, '')
  const codigo = datos.sms?.otp ?? ''
  if (!/^\d{7,15}$/.test(numero) || !/^\d{4,10}$/.test(codigo)) return fallo(400, 'Invalid phone')
  try {
    const intento = await llamar<Intento>('acceso_tomar', { p_accion: 'sms', p_sujeto: numero })
    if (!intento.permitido) return fallo(429, `For security purposes, you can only request this after ${intento.espera} seconds.`)
    const parametro = [{ type: 'text', text: codigo }]
    const r = await fetch(`https://graph.facebook.com/${Deno.env.get('WHATSAPP_API_VERSION') || 'v24.0'}/${Deno.env.get('WHATSAPP_PHONE_NUMBER_ID')}/messages`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${Deno.env.get('WHATSAPP_TOKEN')}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messaging_product: 'whatsapp', recipient_type: 'individual', to: numero, type: 'template',
        template: {
          name: Deno.env.get('WHATSAPP_PLANTILLA') || 'codigo_acceso',
          language: { code: Deno.env.get('WHATSAPP_IDIOMA') || 'es' },
          // El código va dos veces: en el texto y en el botón de copiar.
          components: [{ type: 'body', parameters: parametro }, { type: 'button', sub_type: 'url', index: '0', parameters: parametro }],
        },
      }),
      signal: AbortSignal.timeout(4000),
    })
    if (r.ok) return Response.json({})
    // Solo el número de error de Meta: sin el teléfono ni el código en los registros.
    const { error } = (await r.json().catch(() => ({}))) as { error?: { code?: number; error_subcode?: number } }
    console.error('WhatsApp', r.status, error?.code, error?.error_subcode)
  } catch (e) {
    console.error(e instanceof Error ? e.message : 'fallo')
  }
  return fallo(500, 'Error sending WhatsApp message')
})
