import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { toAuthFailure, type AuthFailure } from '../auth/errors'
import type { Contact } from '../auth/types'
import { AuthLayout } from '../components/AuthLayout'
import { CodeStep } from '../components/CodeStep'
import { Button, FailureNotice, Field } from '../components/ui'
import { parseEmail } from '../lib/contact'
import { startCooldown } from '../lib/cooldown'

export const isStrongPassword = (value: string) => value.length >= 8 && /[a-z]/i.test(value) && /\d/.test(value)

export function Register() {
  const { backend } = useAuth()
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [invalid, setInvalid] = useState<{ name?: string; email?: string; password?: string }>({})
  const [failure, setFailure] = useState<AuthFailure | null>(null)
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState<Contact | null>(null)

  async function submit(event: FormEvent) {
    event.preventDefault()
    const name = fullName.trim()
    const validEmail = parseEmail(email)
    const errors = {
      name: name ? undefined : 'Escribe tu nombre.',
      email: validEmail ? undefined : 'Escribe un correo válido, como ana@correo.com.',
      password: isStrongPassword(password) ? undefined : 'Usa al menos 8 caracteres, con letras y números.',
    }
    setInvalid(errors)
    setFailure(null)
    if (!validEmail || errors.name || errors.password) return
    setBusy(true)
    try {
      if ((await backend.signUp({ fullName: name, email: validEmail, password })) === 'code_sent') {
        startCooldown(validEmail)
        setSent({ channel: 'email', value: validEmail })
      }
    } catch (error) {
      setFailure(toAuthFailure(error))
    } finally {
      setBusy(false)
    }
  }

  if (sent) {
    return (
      <AuthLayout title="Confirma tu correo">
        <CodeStep
          contact={sent}
          verify={(code) => backend.verifyLoginCode(sent, code)}
          resend={() => backend.resendSignUp(sent.value)}
          onChange={() => setSent(null)}
        />
      </AuthLayout>
    )
  }

  return (
    <AuthLayout title="Crea tu cuenta">
      <form onSubmit={submit} noValidate className="space-y-4">
        <Field label="Nombre" autoComplete="name" maxLength={80} value={fullName} onChange={(e) => setFullName(e.target.value)} error={invalid.name} />
        <Field label="Correo" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} error={invalid.email} />
        <Field
          label="Contraseña"
          type="password"
          autoComplete="new-password"
          hint="Al menos 8 caracteres, con letras y números."
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={invalid.password}
        />
        <FailureNotice failure={failure} />
        <Button type="submit" className="w-full" busy={busy}>
          Crear cuenta
        </Button>
      </form>
      <p className="text-center text-muted">
        ¿Ya tienes cuenta?{' '}
        <Link to="/login" className="inline-block py-2 font-semibold text-ink underline decoration-bib decoration-2 underline-offset-4">
          Entrar
        </Link>
      </p>
    </AuthLayout>
  )
}
