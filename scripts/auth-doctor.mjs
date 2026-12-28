// Revisa la configuración real de Supabase Auth.
//   npm run auth:doctor
//   npm run auth:doctor -- --email tu@correo.com     envía un código de verdad
//   npm run auth:doctor -- --phone +593991234567     envía un SMS de verdad (tiene costo)
import { existsSync } from 'node:fs'
import { parseArgs } from 'node:util'

if (existsSync('.env.local')) process.loadEnvFile('.env.local')
const { VITE_SUPABASE_URL: url, VITE_SUPABASE_PUBLISHABLE_KEY: key } = process.env
if (!url || !key) {
  console.error('Falta VITE_SUPABASE_URL o VITE_SUPABASE_PUBLISHABLE_KEY en .env.local')
  process.exit(1)
}
const { values } = parseArgs({ options: { email: { type: 'string' }, phone: { type: 'string' } } })

async function call(path, body) {
  const response = await fetch(`${url}/auth/v1/${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { apikey: key, 'content-type': 'application/json' },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(20_000),
  })
  return { ok: response.ok, status: response.status, data: await response.json().catch(() => ({})) }
}

let failed = false
function report(ok, good, bad) {
  if (!ok) failed = true
  console.log(ok ? `  OK     ${good}` : `  FALTA  ${bad}`)
}

const settings = await call('settings').catch((error) => ({ ok: false, status: error.message }))
if (!settings.ok) {
  console.error(`No se pudo leer la configuración de Auth (${settings.status}). Revisa la URL, la clave y que el proyecto no esté en pausa.`)
  process.exit(1)
}
const s = settings.data
console.log(`\nAuth en ${url}`)
report(s.external.email, 'Correo activado', 'Activa Email en Authentication > Sign In / Providers')
report(!s.mailer_autoconfirm, 'El correo exige código', 'PELIGRO: activa "Confirm email"; ahora los correos se dan por verificados sin código')
report(s.external.phone, `Teléfono activado (${s.sms_provider})`, 'Activa Phone y configura Twilio')
report(!s.phone_autoconfirm, 'El teléfono exige código', 'PELIGRO: activa "Confirm phone"; ahora los números se dan por verificados sin SMS')
report(s.external.google, 'Google activado', 'Activa Google')
report(s.external.facebook, 'Facebook activado', 'Activa Facebook')

async function send(label, body) {
  const result = await call('otp', { ...body, create_user: true })
  report(result.ok, `${label}: Supabase aceptó el envío`, `${label}: ${result.status} ${result.data.error_code ?? ''} ${result.data.msg ?? ''}`)
  if (result.ok) console.log('         Comprueba que llegue y que traiga un CÓDIGO, no un enlace. Si no llega, mira el panel de tu proveedor.')
}
if (values.email) await send('Correo de prueba', { email: values.email })
if (values.phone) await send('SMS de prueba', { phone: values.phone })
if (!values.email && !values.phone) {
  console.log('\nEsto no comprueba SMTP, plantillas ni Twilio. Para eso añade: -- --email tu@correo.com')
}
process.exitCode = failed ? 1 : 0
