import { Webhook } from 'npm:standardwebhooks@1.4.2'
import { llamar, type Intento } from '../_shared/comun.ts'

/**
 * Hook "Send SMS" de Auth: todos los códigos por mensaje salen por aquí, venga de donde venga el pedido.
 * Máximo 5 por número cada hora.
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
    const cuenta = Deno.env.get('TWILIO_ACCOUNT_SID')
    const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${cuenta}/Messages.json`, {
      method: 'POST',
      headers: { Authorization: `Basic ${btoa(`${cuenta}:${Deno.env.get('TWILIO_AUTH_TOKEN')}`)}`, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ To: `+${numero}`, From: Deno.env.get('TWILIO_PHONE_NUMBER') ?? '', Body: `Tu código de Cancha es ${codigo}. No lo compartas con nadie.` }),
      signal: AbortSignal.timeout(4000),
    })
    if (r.ok) return Response.json({})
    // Sin el número ni el código en los registros.
    console.error('Twilio', r.status)
  } catch (e) {
    console.error(e instanceof Error ? e.message : 'fallo')
  }
  return fallo(500, 'Error sending sms')
})
