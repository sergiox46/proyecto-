import type { Rol } from '../types/app'

/** Lo que la app sabe de quien entró. Sale de `profiles`; el rol y las marcas los decide el servidor. */
export interface Cuenta {
  id: string
  rol: Rol
  nombre: string
  telefono?: string
  zona?: string
  avatarUrl?: string
  edad?: number
  xp: number
  racha: number
  partidosJugados: number
  partidosGanados: number
  creadoEn: string
}

export type DatosCuenta = Pick<Cuenta, 'nombre' | 'zona' | 'telefono' | 'edad'>

export const METODOS = ['google', 'facebook', 'correo', 'telefono'] as const
export type Metodo = (typeof METODOS)[number]
export type Proveedor = Extract<Metodo, 'google' | 'facebook'>
export const NOMBRE_PROVEEDOR: Record<Proveedor, string> = { google: 'Google', facebook: 'Facebook' }

/** A dónde se mandó un código. */
export type Destino = { correo: string } | { telefono: string }

/** Respuesta del servidor a un PIN. `espera` en segundos. */
export type RespuestaPin = { bien: true; nueva: boolean } | { bien: false; motivo: 'incorrecto' | 'bloqueado' | 'sin_pin' | 'sin_permiso'; quedan?: number; espera?: number }

/** La doble barrera del panel, comprobada en el servidor. */
export interface PuertaPanel {
  pin(pin: string): Promise<RespuestaPin>
  /** Pide la huella para el PIN que se acaba de aceptar. Falla si se cancela o no coincide. */
  huella(): Promise<boolean>
  /** Alarga la sesión del panel. `false` si ya venció. */
  latido(): Promise<boolean>
  /** La borra en el servidor. Se puede llamar al salir de la página. */
  cerrar(): void
}

/** Lo que la pantalla de acceso necesita del servidor de cuentas. Hay una versión real y una de prueba. */
export interface Puerto {
  simulado: boolean
  /** Vacío con cuentas simuladas: ahí el panel se comprueba en el teléfono. */
  panel?: PuertaPanel
  /** Métodos encendidos en `app_config`. */
  metodos(): Promise<Metodo[]>
  /** El id de quien tiene la sesión abierta, o null. Lanza un error si no lo pudo comprobar. */
  sesion(): Promise<string | null>
  /** Cambia el código que trae la vuelta de Google o Facebook por una sesión. */
  canjear(codigo: string): Promise<void>
  /** Se va a la página del proveedor; si no puede, lanza un error antes de salir de la app. */
  conProveedor(p: Proveedor): Promise<void>
  conClave(correo: string, clave: string): Promise<void>
  /** 'codigo' si falta confirmar el correo. */
  crearCuenta(correo: string, clave: string): Promise<'dentro' | 'codigo'>
  pedirCodigo(d: Destino): Promise<void>
  verificarCodigo(d: Destino, codigo: string): Promise<void>
  /** El perfil de la cuenta, o null si no existe. */
  perfil(id: string): Promise<Cuenta | null>
  guardarPerfil(id: string, d: DatosCuenta): Promise<void>
  salir(): Promise<void>
  /** Avisa de sesiones abiertas o cerradas, también desde otra ventana. */
  alCambiar(f: (id: string | null) => void): void
}

export const ROL_DE: Record<string, Rol> = { jugador: 'jugador', canchero: 'anfitrion', admin: 'admin', creador: 'admin' }

/** Es el nombre que pone la base cuando el proveedor no da ninguno. */
export const SIN_NOMBRE = 'Jugador'

/** Al entrar por primera vez se piden solo estos tres. */
export const faltan = (c: Cuenta): ('nombre' | 'zona' | 'telefono')[] =>
  (['nombre', 'zona', 'telefono'] as const).filter((k) => !c[k]?.trim() || (k === 'nombre' && c.nombre.trim() === SIN_NOMBRE))

export const correoValido = (c: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(c.trim())
export const CLAVE_MIN = 8
/** Supabase permite códigos de 6 a 10 cifras. */
export const codigoValido = (c: string) => /^\d{6,10}$/.test(c)

// ── Vuelta del proveedor ────────────────────────────────────────────────────

export interface Vuelta {
  codigo?: string
  error?: { code?: string; message: string }
}

/** Lee lo que Google, Facebook o el enlace del correo dejan en la dirección al volver a la app. */
export function leerVuelta(url: URL): Vuelta | null {
  const q = url.searchParams
  // Los errores pueden llegar en la consulta o después de la almohadilla.
  const h = new URLSearchParams(url.hash.replace(/^#/, ''))
  const de = (k: string) => q.get(k) ?? h.get(k) ?? undefined
  if (de('error') || de('error_code')) return { error: { code: de('error_code') ?? de('error'), message: de('error_description') ?? '' } }
  const codigo = q.get('code')
  return codigo ? { codigo } : null
}

/** La misma dirección sin los datos de la vuelta, para que al recargar no se usen otra vez. */
export function sinVuelta(url: URL): string {
  const limpia = new URL(url)
  for (const k of ['code', 'state', 'sb_flow_id', 'error', 'error_code', 'error_description']) limpia.searchParams.delete(k)
  if (!limpia.hash.startsWith('#/')) limpia.hash = ''
  return limpia.pathname + limpia.search + limpia.hash
}

// ── Errores en palabras ─────────────────────────────────────────────────────

const MENSAJES: Record<string, string> = {
  otp_expired: 'Ese código no es correcto o ya venció. Revisa los números o pide otro.',
  invalid_credentials: 'El correo o la contraseña no coinciden. También puedes entrar con un código.',
  email_not_confirmed: 'Falta confirmar tu correo. Escribe el código que te mandamos.',
  user_already_exists: 'Ese correo ya tiene cuenta. Entra con tu contraseña o con un código.',
  weak_password: 'Esa contraseña es muy fácil. Usa al menos 8 letras y números.',
  email_address_invalid: 'Ese correo no existe. Revisa cómo lo escribiste.',
  email_address_not_authorized: 'Todavía no podemos mandar correos a esa dirección. Usa otra forma de entrar.',
  over_email_send_rate_limit: 'Pediste muchos correos seguidos. Espera unos minutos.',
  over_sms_send_rate_limit: 'Pediste muchos mensajes seguidos. Espera unos minutos.',
  over_request_rate_limit: 'Demasiados intentos seguidos. Espera unos minutos.',
  sms_send_failed: 'No se pudo mandar el WhatsApp. Revisa el número o usa otra forma de entrar.',
  access_denied: 'No se completó el acceso. Inténtalo otra vez o usa otra forma de entrar.',
  provider_email_needs_verification: 'Confirma tu correo con el enlace que te mandamos y vuelve a entrar.',
  user_banned: 'Esta cuenta está suspendida. Escribe al administrador.',
  captcha_failed: 'No pudimos comprobar que eres una persona. Inténtalo otra vez.',
  origen: 'Abre la app desde su dirección oficial para entrar.',
  signup_disabled: 'Por ahora no se aceptan cuentas nuevas.',
}
const APAGADO = 'Esa forma de entrar no está disponible ahora. Usa otra.'
const VENCIDA = 'El acceso tardó demasiado o se abrió en otro navegador. Inténtalo otra vez desde aquí.'
for (const k of ['provider_disabled', 'oauth_provider_not_supported', 'phone_provider_disabled', 'email_provider_disabled', 'otp_disabled']) MENSAJES[k] = APAGADO
for (const k of ['flow_state_expired', 'flow_state_not_found', 'bad_code_verifier', 'bad_oauth_state', 'bad_oauth_callback', 'pkce_code_verifier_not_found']) MENSAJES[k] = VENCIDA

export const SIN_SENAL = 'No hay señal suficiente. Muévete un poco o conéctate a otra red e inténtalo otra vez.'

type Fallo = { code?: string; name?: string; status?: number; message?: string; espera?: number; quedan?: number }

export const esperaEnPalabras = (s: number) => (s >= 60 ? `${Math.ceil(s / 60)} min` : `${s} s`)

/** Falló la red, no la cuenta. */
export function esDeRed(e: unknown): boolean {
  const { name, status, message = '' } = (e ?? {}) as Fallo
  return (name === 'AuthRetryableFetchError' && !status) || name === 'TimeoutError' || name === 'AbortError' || /failed to fetch|load failed|networkerror|fetch failed|aborted|timed? ?out/i.test(message)
}

export function mensajeDe(e: unknown, enLinea = true): string {
  const { code, message = '', status, espera: bloqueo, quedan } = (e ?? {}) as Fallo
  if (!enLinea || esDeRed(e)) return SIN_SENAL
  const espera = /after (\d+) seconds?/.exec(message)?.[1]
  if (espera) return `Espera ${espera} segundos para pedir otro código.`
  if (bloqueo) return `Demasiados intentos. Espera ${esperaEnPalabras(bloqueo)}${code === 'invalid_credentials' ? ' o entra con un código' : ''}.`
  if (code && Object.hasOwn(MENSAJES, code)) return MENSAJES[code] + (quedan && quedan < 3 ? ` ${quedan === 1 ? 'Queda 1 intento' : `Quedan ${quedan} intentos`}.` : '')
  if (status === 429) return MENSAJES.over_request_rate_limit
  return 'Algo falló de nuestro lado. Inténtalo otra vez en un momento.'
}
