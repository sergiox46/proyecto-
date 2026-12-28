import { AnimatePresence, motion } from 'framer-motion'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { toAuthFailure, type AuthFailure } from '../auth/errors'
import type { Channel, Contact, Provider } from '../auth/types'
import { AuthLayout } from '../components/AuthLayout'
import { CodeStep } from '../components/CodeStep'
import { PhoneField } from '../components/PhoneField'
import { FacebookLogo, GoogleLogo } from '../components/ProviderLogos'
import { SettingsWarnings } from '../components/SettingsWarnings'
import { Button, FailureNotice, Field, Segmented } from '../components/ui'
import { defaultCountry, parseEmail, parsePhone } from '../lib/contact'
import { remainingCooldown, startCooldown } from '../lib/cooldown'

type Busy = Provider | 'password' | 'code'

export function Login() {
  const { backend, settings } = useAuth()
  const [channel, setChannel] = useState<Channel>('email')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [phone, setPhone] = useState('')
  const [country, setCountry] = useState(defaultCountry)
  const [invalid, setInvalid] = useState<string | null>(null)
  const [failure, setFailure] = useState<AuthFailure | null>(null)
  const [busy, setBusy] = useState<Busy | null>(null)
  const [sent, setSent] = useState<Contact | null>(null)

  async function run(kind: Busy, action: () => Promise<void>) {
    setBusy(kind)
    setFailure(null)
    setInvalid(null)
    try {
      await action()
    } catch (error) {
      setFailure(toAuthFailure(error, channel))
    } finally {
      setBusy(null)
    }
  }

  function readContact(): Contact | null {
    const value = channel === 'email' ? parseEmail(email) : parsePhone(phone, country)
    if (value) return { channel, value }
    setFailure(null)
    setInvalid(
      channel === 'email' ? 'Escribe un correo válido, como ana@correo.com.' : 'Ese número no es válido para el país elegido.',
    )
    return null
  }

  async function sendCode(contact: Contact) {
    // Si acaba de pedir uno, el código anterior sigue vigente: volvemos a esa pantalla.
    if (!remainingCooldown(contact.value)) {
      await backend.sendLoginCode(contact)
      startCooldown(contact.value)
    }
    setSent(contact)
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    const contact = readContact()
    if (!contact) return
    if (channel === 'phone' || !password) return void run('code', () => sendCode(contact))
    void run('password', async () => {
      try {
        await backend.signInWithPassword(contact.value, password)
      } catch (error) {
        if (toAuthFailure(error).code !== 'email_not_confirmed') throw error
        // La contraseña es correcta, pero dejó el registro a medias: retomamos donde quedó.
        await sendCode(contact)
      }
    })
  }

  if (sent) {
    return (
      <AuthLayout title={sent.channel === 'email' ? 'Revisa tu correo' : 'Revisa tus mensajes'}>
        <CodeStep
          contact={sent}
          verify={(code) => backend.verifyLoginCode(sent, code)}
          resend={() => backend.sendLoginCode(sent)}
          onChange={() => setSent(null)}
        />
      </AuthLayout>
    )
  }

  const providers = [
    { id: 'google', name: 'Google', Logo: GoogleLogo },
    { id: 'facebook', name: 'Facebook', Logo: FacebookLogo },
  ] as const

  return (
    <AuthLayout title="Entra a la cancha">
      <div className="grid grid-cols-2 gap-3">
        {providers.map(({ id, name, Logo }) => (
          <Button
            key={id}
            variant="secondary"
            aria-label={`Continuar con ${name}`}
            busy={busy === id}
            // Con el proveedor apagado, Supabase mostraría una página de error en JSON.
            disabled={!!busy || settings?.[id] === false}
            onClick={() => run(id, () => backend.signInWithProvider(id))}
          >
            {busy !== id && <Logo />}
            {name}
          </Button>
        ))}
      </div>
      <p className="text-center text-sm text-muted">o usa tu correo o celular</p>

      <Segmented
        label="Forma de entrar"
        value={channel}
        onChange={(next) => {
          setChannel(next)
          setInvalid(null)
          setFailure(null)
        }}
        options={[
          { value: 'email', label: 'Correo' },
          { value: 'phone', label: 'Celular' },
        ]}
      />

      <form onSubmit={submit} noValidate className="space-y-4">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={channel}
            initial={{ opacity: 0, x: channel === 'email' ? -16 : 16 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="space-y-4"
          >
            {channel === 'email' ? (
              <>
                <Field
                  label="Correo"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  error={invalid}
                />
                <Field
                  label="Contraseña"
                  type="password"
                  autoComplete="current-password"
                  hint="¿No tienes o la olvidaste? Déjala vacía y te enviamos un código."
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                />
              </>
            ) : (
              <PhoneField value={phone} country={country} onValue={setPhone} onCountry={setCountry} error={invalid} />
            )}
          </motion.div>
        </AnimatePresence>
        <FailureNotice failure={failure} />
        <Button type="submit" className="w-full" busy={busy === 'password' || busy === 'code'} disabled={!!busy}>
          {channel === 'email' && password ? 'Entrar' : 'Enviarme un código'}
        </Button>
      </form>

      <p className="text-center text-muted">
        ¿Primera vez?{' '}
        <Link to="/registro" className="inline-block py-2 font-semibold text-ink underline decoration-bib decoration-2 underline-offset-4">
          Crear cuenta
        </Link>
      </p>
      <SettingsWarnings />
    </AuthLayout>
  )
}
