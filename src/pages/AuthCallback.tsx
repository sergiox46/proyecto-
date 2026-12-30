import { useEffect, useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { AuthFailure } from '../auth/errors'
import { AuthLayout } from '../components/AuthLayout'
import { Button, FailureNotice, FullScreenSpinner } from '../components/ui'

/** Los proveedores devuelven los errores en la URL, en ?query o en #hash. */
export function readCallbackError(search: string, hash: string): AuthFailure | null {
  const query = new URLSearchParams(search)
  const params = query.has('error') ? query : new URLSearchParams(hash.replace(/^#/, ''))
  const error = params.get('error')
  if (!error) return null
  const code = params.get('error_code') ?? error
  const description = params.get('error_description') ?? ''
  if (error === 'access_denied' && !params.get('error_code')) {
    return new AuthFailure('Cancelaste el acceso. Puedes intentarlo de nuevo cuando quieras.', code)
  }
  if (code === 'provider_email_needs_verification') {
    return new AuthFailure('Ese proveedor no ha confirmado tu correo. Entra con tu correo y un código.', code)
  }
  return new AuthFailure('No pudimos completar el acceso. Inténtalo otra vez.', code, {
    raw: `${code} · ${description}`,
    dev: {
      title: 'El proveedor OAuth devolvió un error',
      steps: [
        'Comprueba Client ID y Secret en Authentication > Sign In / Providers.',
        'La URL de retorno en Google o Meta debe ser https://TU-PROYECTO.supabase.co/auth/v1/callback.',
        'Añade esta web a Authentication > URL Configuration > Redirect URLs.',
      ],
    },
  })
}

export function AuthCallback() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [failure] = useState(() => readCallbackError(location.search, location.hash))
  const [timedOut, setTimedOut] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setTimedOut(true), 10_000)
    return () => clearTimeout(timer)
  }, [])

  if (user) return <Navigate to="/" replace />
  if (!failure && user !== null && !timedOut) return <FullScreenSpinner />
  return (
    <AuthLayout title="No pudimos entrar">
      <FailureNotice
        failure={failure ?? new AuthFailure('El enlace de acceso ya no es válido. Inténtalo otra vez.', 'callback_failed')}
      />
      <Button className="w-full" onClick={() => navigate('/login', { replace: true })}>
        Volver a intentarlo
      </Button>
    </AuthLayout>
  )
}
