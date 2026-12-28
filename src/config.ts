export const APP_NAME = 'Canchero'

const env = import.meta.env
const url = env.VITE_SUPABASE_URL?.trim() ?? ''
const key = env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() ?? ''

/** Una clave secreta en el navegador se salta todo el RLS: mejor no arrancar. */
export function isSecretKey(value: string): boolean {
  if (value.startsWith('sb_secret_')) return true
  try {
    const payload = value.split('.')[1]
    return !!payload && JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/'))).role === 'service_role'
  } catch {
    return false
  }
}

if (isSecretKey(key)) {
  throw new Error('VITE_SUPABASE_PUBLISHABLE_KEY contiene una clave secreta. Usa la clave pública y rota la secreta.')
}

export const supabaseConfig = url && key && !url.includes('TU-PROYECTO') ? { url, key } : null
export const isLocalSupabase = /\/\/(127\.0\.0\.1|localhost)[:/]/.test(url + '/')
export const OTP_LENGTH = Math.min(10, Math.max(6, Number(env.VITE_OTP_LENGTH) || 6))
export const DEFAULT_COUNTRY = env.VITE_DEFAULT_COUNTRY || 'EC'
export const RESEND_SECONDS = 60

/** Muestra detalles técnicos de Auth a quien use la app. Nunca por defecto en producción. */
export const SHOW_DIAGNOSTICS = env.DEV || env.VITE_AUTH_DIAGNOSTICS === 'true'

const DEMO_KEY = 'canchero:demo'
export const canSwitchToDemo = env.DEV && !!supabaseConfig

/**
 * El modo de prueba vive solo en el navegador y no toca Supabase. En un build de producción
 * es inalcanzable si hay un proyecto configurado.
 */
export const isDemo = supabaseConfig
  ? env.DEV && globalThis.sessionStorage?.getItem(DEMO_KEY) === '1'
  : env.DEV || env.VITE_DEMO_MODE === 'true'

export function setDemo(on: boolean) {
  if (on) sessionStorage.setItem(DEMO_KEY, '1')
  else sessionStorage.removeItem(DEMO_KEY)
  location.assign('/')
}
