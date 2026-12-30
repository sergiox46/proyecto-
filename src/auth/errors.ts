import type { Channel } from './types'

export interface DevHelp {
  title: string
  steps: string[]
}

export class AuthFailure extends Error {
  constructor(
    /** Texto para el usuario final. */
    message: string,
    readonly code: string,
    readonly extra: {
      /** Qué tiene que arreglar el desarrollador. */
      dev?: DevHelp
      /** Respuesta literal del servidor. */
      raw?: string
      /** Segundos hasta poder pedir otro código. */
      retryAfter?: number
    } = {},
  ) {
    super(message)
    this.name = 'AuthFailure'
  }
}

const SMTP_HELP: DevHelp = {
  title: 'Supabase no pudo entregar el correo',
  steps: [
    'Configura tu propio SMTP (Resend, Brevo, SES…) en Authentication > Emails > SMTP Settings. El servicio incluido solo escribe a miembros de tu organización y permite muy pocos correos por hora.',
    'Usa un remitente de un dominio con SPF y DKIM verificados en ese proveedor.',
    'Revisa el motivo exacto en Logs > Auth.',
  ],
}

const SMS_HELP: DevHelp = {
  title: 'El proveedor de SMS no está configurado o rechazó el envío',
  steps: [
    'Activa Phone en Authentication > Sign In / Providers y guarda las credenciales de Twilio.',
    'Con una cuenta Twilio de prueba solo puedes enviar a números que hayas verificado allí.',
    'Habilita el país de destino en Twilio > Messaging > Geo permissions.',
    'Para probar sin enviar SMS, añade un número en "Test Phone Numbers and OTPs", en la misma pantalla de Phone.',
  ],
}

const RATE_HELP: DevHelp = {
  title: 'Se agotó el cupo de envíos por hora del proyecto',
  steps: [
    'Sin SMTP propio el límite es de muy pocos correos por hora: configura uno en Authentication > Emails.',
    'Con proveedor propio, sube el límite en Authentication > Rate Limits.',
  ],
}

const MIGRATION_HELP: DevHelp = {
  title: 'Falta aplicar la migración en este proyecto',
  steps: ['Ejecuta `npx supabase link` y `npx supabase db push`, o pega el SQL de supabase/migrations en el SQL Editor.'],
}

const USER_MESSAGES: Record<string, string> = {
  otp_expired: 'El código no es correcto o ya venció. Revísalo o pide uno nuevo.',
  invalid_credentials: 'El correo o la contraseña no coinciden.',
  email_not_confirmed: 'Todavía no has confirmado tu correo.',
  email_exists: 'Ese correo ya está vinculado a otra cuenta.',
  phone_exists: 'Ese número ya está vinculado a otra cuenta.',
  user_already_exists: 'Ese correo ya tiene una cuenta. Inicia sesión.',
  weak_password: 'Elige una contraseña de al menos 8 caracteres, con letras y números.',
  same_password: 'La contraseña nueva debe ser distinta de la actual.',
  reauthentication_needed: 'Por seguridad, cierra sesión, entra otra vez y vuelve a cambiarla.',
  signup_disabled: 'El registro de cuentas nuevas está cerrado por ahora.',
  user_banned: 'Esta cuenta está suspendida. Escribe a soporte.',
  email_address_invalid: 'Ese correo no parece válido. Revísalo.',
  over_request_rate_limit: 'Demasiados intentos seguidos. Espera unos minutos y prueba otra vez.',
  session_not_found: 'Tu sesión terminó. Vuelve a entrar.',
}

interface RawError {
  code?: string
  message?: string
  status?: number
  name?: string
}

/** Traduce un error de Supabase a algo útil para el usuario y, aparte, para el desarrollador. */
export function toAuthFailure(error: unknown, channel: Channel = 'email'): AuthFailure {
  if (error instanceof AuthFailure) return error
  const { code = '', message = String(error), status, name } = (error ?? {}) as RawError
  const raw = [status, code, message].filter(Boolean).join(' · ')
  const fail = (text: string, dev?: DevHelp, retryAfter?: number) =>
    new AuthFailure(text, code || 'unknown', { dev, raw, retryAfter })

  if (code === 'over_email_send_rate_limit' || code === 'over_sms_send_rate_limit') {
    // Un mismo código cubre dos casos: la pausa por usuario (dice los segundos) y el cupo del proyecto.
    const seconds = Number(/after (\d+) second/.exec(message)?.[1])
    return seconds
      ? fail(`Ya te enviamos un código hace un momento. Puedes pedir otro en ${seconds} s.`, undefined, seconds)
      : fail('Ahora mismo no podemos enviar más códigos. Inténtalo más tarde.', RATE_HELP)
  }

  if (USER_MESSAGES[code]) return fail(USER_MESSAGES[code])

  if (code === 'sms_send_failed') {
    return fail('No pudimos enviar el SMS. Revisa el número o inténtalo más tarde.', SMS_HELP)
  }
  if (code === 'phone_provider_disabled') {
    return fail('El acceso con teléfono no está disponible en este momento.', SMS_HELP)
  }
  if (code === 'email_address_not_authorized') {
    return fail('No pudimos enviar el correo. Inténtalo más tarde.', SMTP_HELP)
  }
  if (code === 'email_provider_disabled' || code === 'provider_disabled' || code === 'oauth_provider_not_supported') {
    return fail('Esta forma de entrar no está disponible en este momento.', {
      title: 'Proveedor desactivado en Supabase',
      steps: ['Actívalo en Authentication > Sign In / Providers.'],
    })
  }
  if (code === 'captcha_failed') {
    return fail('No pudimos comprobar que eres una persona. Inténtalo otra vez.', {
      title: 'CAPTCHA activado en Supabase',
      steps: ['La app todavía no envía el token de CAPTCHA. Desactívalo hasta integrarlo.'],
    })
  }
  if (code === 'PGRST205' || code === '42P01' || code === 'PGRST116') {
    return fail('No pudimos cargar tu perfil. Inténtalo más tarde.', MIGRATION_HELP)
  }
  if (/error sending|smtp/i.test(message)) {
    return channel === 'phone'
      ? fail('No pudimos enviar el SMS. Inténtalo más tarde.', SMS_HELP)
      : fail('No pudimos enviar el correo. Inténtalo más tarde.', SMTP_HELP)
  }
  if (name === 'AuthRetryableFetchError' || /failed to fetch|networkerror|load failed/i.test(message)) {
    return fail('No hay conexión con el servidor. Revisa tu internet e inténtalo otra vez.', {
      title: 'No se pudo contactar con Supabase',
      steps: ['Comprueba VITE_SUPABASE_URL y que el proyecto no esté en pausa.'],
    })
  }
  return fail('Algo salió mal. Inténtalo otra vez.', {
    title: 'Error de Auth sin tratamiento específico',
    steps: ['Busca el detalle en Logs > Auth.'],
  })
}
