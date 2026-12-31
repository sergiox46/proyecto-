import { atender, Aviso, conClave, llamar, PUBLICA, SECRETA, SERVIDOR, type Intento } from '../_shared/comun.ts'

/**
 * Entrada con contraseña o con código, con límite de 5 intentos por cuenta.
 * El hook hook_entrada (supabase/seguridad.sql) hace que Auth no entregue la sesión si no se pasó por aquí.
 */
Deno.serve(atender(async (d, pedido) => {
  const correo = typeof d.correo === 'string' ? d.correo.trim().toLowerCase() : ''
  const telefono = typeof d.telefono === 'string' ? d.telefono : ''
  const secreto = typeof d.secreto === 'string' ? d.secreto : ''
  const conContrasena = d.tipo === 'clave'
  const cuenta = correo || telefono
  if ((!conContrasena && d.tipo !== 'codigo') || (conContrasena && !correo) || !secreto || secreto.length > 200) throw new Aviso(400, 'datos')
  if (correo ? correo.length > 254 || !/^[^\s@]+@[^\s@]+$/.test(correo) : !/^\+\d{7,15}$/.test(telefono)) throw new Aviso(400, 'datos')

  const accion = conContrasena ? 'clave' : 'codigo'
  const ip = pedido.headers.get('x-forwarded-for')?.split(',')[0].trim() || null
  const intento = await llamar<Intento>('acceso_tomar', { p_accion: accion, p_sujeto: cuenta, p_ip: ip })
  if (!intento.permitido) throw new Aviso(429, 'bloqueado', { espera: intento.espera })

  let bien = false
  // Para Auth, un código a un teléfono es de tipo "sms" aunque llegue por WhatsApp.
  try {
    const r = await fetch(`${SERVIDOR}/auth/v1/${conContrasena ? 'token?grant_type=password' : 'verify'}`, {
      method: 'POST',
      // Con la clave secreta nueva, Auth cuenta sus propios límites por la conexión de la persona y no por la de esta función.
      headers: { 'Content-Type': 'application/json', ...(ip && SECRETA.startsWith('sb_') ? { ...conClave(SECRETA), 'Sb-Forwarded-For': ip } : conClave(PUBLICA)) },
      body: JSON.stringify(conContrasena ? { email: correo, password: secreto } : correo ? { type: 'email', email: correo, token: secreto } : { type: 'sms', phone: telefono, token: secreto }),
    })
    const cuerpo = (await r.json().catch(() => ({}))) as Record<string, unknown>
    bien = r.ok && typeof cuerpo.access_token === 'string' && typeof cuerpo.refresh_token === 'string'
    if (!bien) {
      // Un fallo del hook llega sin código propio.
      const codigo = r.status >= 500 ? 'error' : r.status === 429 || typeof cuerpo.error_code === 'string' && !cuerpo.error_code.startsWith('hook') ? cuerpo.error_code ?? 'over_request_rate_limit' : conContrasena ? 'invalid_credentials' : 'otp_expired'
      throw new Aviso(r.status >= 500 ? 502 : r.status >= 400 ? r.status : 400, String(codigo), { quedan: intento.quedan, espera: intento.espera })
    }
    return { access_token: cuerpo.access_token, refresh_token: cuerpo.refresh_token }
  } finally {
    await llamar('acceso_cerrar', { p_accion: accion, p_sujeto: cuenta, p_bien: bien })
  }
}))
