import {
  generateAuthenticationOptions, generateRegistrationOptions, verifyAuthenticationResponse, verifyRegistrationResponse,
  type AuthenticationResponseJSON, type RegistrationResponseJSON,
} from 'npm:@simplewebauthn/server@14.2.1'
import { atender, Aviso, llamar, PUBLICA, SERVIDOR } from '../_shared/comun.ts'

/**
 * Doble barrera del panel de administración.
 *   pin     comprueba el PIN en la base (bcrypt, con límite de intentos) y entrega un reto de un solo uso
 *   huella  comprueba la firma de WebAuthn y abre una sesión corta del panel
 */
const aTexto = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const aBytes = (t: string) => Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))

interface Pin { estado: 'bien' | 'incorrecto' | 'bloqueado' | 'sin_pin' | 'sin_permiso'; llaves?: string[]; quedan?: number; espera?: number }
interface Reto { reto: string; registro: boolean; llaves: { id: string; clave: string; contador: number }[] }

/** Se pregunta a Auth, no solo se lee el token: una sesión cerrada deja de servir al momento. */
async function quien(pedido: Request): Promise<{ id: string; sesion: string }> {
  const token = /^Bearer (.+)$/.exec(pedido.headers.get('Authorization') ?? '')?.[1]
  if (!token) throw new Aviso(401, 'sesion')
  const r = await fetch(`${SERVIDOR}/auth/v1/user`, { headers: { apikey: PUBLICA, Authorization: `Bearer ${token}` } })
  if (!r.ok) throw new Aviso(r.status >= 500 ? 502 : 401, 'sesion')
  const { id } = (await r.json()) as { id: string }
  const { sub, session_id } = JSON.parse(new TextDecoder().decode(aBytes(token.split('.')[1]))) as { sub?: string; session_id?: string }
  if (!id || sub !== id || !session_id) throw new Aviso(401, 'sesion')
  return { id, sesion: session_id }
}

Deno.serve(atender(async (d, pedido, origen) => {
  const { id, sesion } = await quien(pedido)
  const rpID = new URL(origen).hostname

  if (d.accion === 'pin') {
    if (typeof d.pin !== 'string' || !/^\d{6}$/.test(d.pin)) throw new Aviso(400, 'datos')
    const reto = crypto.getRandomValues(new Uint8Array(32))
    const r = await llamar<Pin>('panel_pin', { p_usuario: id, p_sesion: sesion, p_pin: d.pin, p_reto: aTexto(reto) })
    if (r.estado !== 'bien') throw new Aviso(r.estado === 'bloqueado' ? 429 : r.estado === 'incorrecto' ? 401 : 403, r.estado, { quedan: r.quedan, espera: r.espera })
    return r.llaves?.length
      ? { registro: false, opciones: await generateAuthenticationOptions({ rpID, challenge: reto, allowCredentials: r.llaves.map((l) => ({ id: l })), userVerification: 'required' }) }
      : {
          registro: true,
          opciones: await generateRegistrationOptions({
            rpName: 'Cancha', rpID, userName: 'Panel de administración', userID: new TextEncoder().encode(id), challenge: reto, attestationType: 'none',
            authenticatorSelection: { authenticatorAttachment: 'platform', residentKey: 'discouraged', userVerification: 'required' },
          }),
        }
  }

  if (d.accion === 'huella') {
    const paso = await llamar<Reto | null>('panel_reto', { p_usuario: id, p_sesion: sesion })
    if (!paso) throw new Aviso(401, 'vencido')
    const esperado = { expectedChallenge: paso.reto, expectedOrigin: origen, expectedRPID: rpID, requireUserVerification: true }
    let llave: { id: string; clave: string | null; contador: number } | undefined
    try {
      if (paso.registro) {
        const v = await verifyRegistrationResponse({ ...esperado, response: d.respuesta as RegistrationResponseJSON })
        if (v.verified) llave = { id: v.registrationInfo.credential.id, clave: aTexto(v.registrationInfo.credential.publicKey), contador: v.registrationInfo.credential.counter }
      } else {
        const respuesta = d.respuesta as AuthenticationResponseJSON
        const guardada = paso.llaves.find((l) => l.id === respuesta?.id)
        if (guardada) {
          const v = await verifyAuthenticationResponse({ ...esperado, response: respuesta, credential: { id: guardada.id, publicKey: aBytes(guardada.clave), counter: guardada.contador } })
          if (v.verified) llave = { id: guardada.id, clave: null, contador: v.authenticationInfo.newCounter }
        }
      }
    } catch (e) {
      console.error('WebAuthn:', e instanceof Error ? e.message : e)
    }
    if (!llave) throw new Aviso(401, 'huella')
    return await llamar('panel_abrir', { p_usuario: id, p_sesion: sesion, p_llave: llave.id, p_clave: llave.clave, p_contador: llave.contador })
  }
  throw new Aviso(400, 'datos')
}))
