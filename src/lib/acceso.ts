import { PRUEBAS } from './pruebas'

/**
 * Doble barrera del panel del creador: PIN y biometría.
 * Aquí se comprueba en el teléfono, así que protege de quien lo toma prestado, no de quien modifica la app.
 * Con cuentas reales, el PIN y la firma de WebAuthn los verifica el servidor.
 */

const enBytes = (hex: string) => Uint8Array.from(hex.match(/../g) ?? [], (x) => parseInt(x, 16))
const VUELTAS = 600_000

/** PIN de prueba, solo como hash. La versión publicada no lo incluye y no deja entrar. */
const PIN = PRUEBAS ? { sal: '8f1d3c5b7a9e2046b1c4d7e80f632a95', hash: '621df0c8dcfa39881f0e07a27f85e17a2d2f48fbcbc7ab73f73b2d58b42547f4' } : null

/** Sin https el navegador no ofrece ni hash ni biometría. */
export const accesoDisponible = () => Boolean(PIN && globalThis.crypto?.subtle)

export async function pinCorrecto(pin: string): Promise<boolean> {
  if (!PIN || !/^\d{6}$/.test(pin)) return false
  const clave = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits'])
  const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enBytes(PIN.sal), iterations: VUELTAS }, clave, 256))
  // Compara todo siempre, para no dar pistas con el tiempo.
  return enBytes(PIN.hash).reduce((dif, b, i) => dif | (b ^ bits[i]), 0) === 0
}

// ── Intentos ────────────────────────────────────────────────────────────────

export interface Intentos {
  fallos: number
  hasta: number
}

/** Al gastar los intentos espera `minutos`, y el doble por cada fallo más, hasta una hora. */
export function trasFallo(i: Intentos, ahora: number, libres: number, minutos: number): Intentos {
  const fallos = i.fallos + 1
  const extra = fallos - libres
  return { fallos, hasta: extra < 0 ? 0 : ahora + Math.min(60, minutos * 2 ** extra) * 60_000 }
}

const CLAVE_INTENTOS = 'cancha:intentos'
export function leerIntentos(): Intentos {
  try {
    const { fallos, hasta } = JSON.parse(localStorage.getItem(CLAVE_INTENTOS) ?? '{}') as Partial<Intentos>
    return { fallos: Number(fallos) || 0, hasta: Number(hasta) || 0 }
  } catch {
    return { fallos: 0, hasta: 0 }
  }
}
export function guardarIntentos(i: Intentos): void {
  try {
    localStorage.setItem(CLAVE_INTENTOS, JSON.stringify(i))
  } catch {
    /* sin almacenamiento */
  }
}

// ── Biometría ───────────────────────────────────────────────────────────────

const CLAVE_LLAVE = 'cancha:llave'
const aTexto = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const deTexto = (t: string) => Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))
const VERIFICADO = 0x04

const llaveGuardada = () => {
  try {
    return localStorage.getItem(CLAVE_LLAVE)
  } catch {
    return null
  }
}
export const biometriaRegistrada = () => Boolean(llaveGuardada())

export async function hayBiometria(): Promise<boolean> {
  try {
    return Boolean(globalThis.PublicKeyCredential) && (await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable())
  } catch {
    return false
  }
}

/** Que la respuesta sea para este pedido y esta página. */
export function respuestaValida(clientData: ArrayBuffer, tipo: string, reto: Uint8Array, origen: string): boolean {
  try {
    const c = JSON.parse(new TextDecoder().decode(clientData)) as { type: string; challenge: string; origin: string }
    return c.type === tipo && c.challenge === aTexto(reto) && c.origin === origen
  } catch {
    return false
  }
}

async function registrar(usuario: { id: string; nombre: string }): Promise<boolean> {
  const challenge = crypto.getRandomValues(new Uint8Array(32))
  const llave = (await navigator.credentials.create({
    publicKey: {
      challenge, rp: { name: 'Cancha' }, user: { id: new TextEncoder().encode(usuario.id), name: usuario.nombre, displayName: usuario.nombre },
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
      authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required' }, timeout: 60_000,
    },
  })) as PublicKeyCredential | null
  if (!llave) return false
  const r = llave.response as AuthenticatorAttestationResponse
  if (!respuestaValida(r.clientDataJSON, 'webauthn.create', challenge, location.origin) || !(new Uint8Array(r.getAuthenticatorData())[32] & VERIFICADO)) return false
  localStorage.setItem(CLAVE_LLAVE, aTexto(llave.rawId))
  return true
}

/** Pide huella, rostro o el bloqueo del teléfono. La primera vez registra la llave. Falla si se cancela. */
export async function pedirBiometria(usuario: { id: string; nombre: string }): Promise<boolean> {
  const id = llaveGuardada()
  if (!id) return registrar(usuario)
  const challenge = crypto.getRandomValues(new Uint8Array(32))
  const llave = (await navigator.credentials.get({ publicKey: { challenge, allowCredentials: [{ type: 'public-key', id: deTexto(id) }], userVerification: 'required', timeout: 60_000 } })) as PublicKeyCredential | null
  if (!llave) return false
  const r = llave.response as AuthenticatorAssertionResponse
  return respuestaValida(r.clientDataJSON, 'webauthn.get', challenge, location.origin) && Boolean(new Uint8Array(r.authenticatorData)[32] & VERIFICADO)
}
