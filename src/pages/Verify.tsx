import { motion } from 'framer-motion'
import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { pendingInvite } from '../lib/invite'
import { useAuth } from '../auth/AuthProvider'
import { toAuthFailure, type AuthFailure } from '../auth/errors'
import type { Channel, Contact } from '../auth/types'
import { CodeStep } from '../components/CodeStep'
import { PhoneField } from '../components/PhoneField'
import { VerificationPitch } from '../components/Pitch'
import { SettingsWarnings } from '../components/SettingsWarnings'
import { Button, FailureNotice, Field, spring } from '../components/ui'
import { defaultCountry, formatContact, parseEmail, parsePhone } from '../lib/contact'
import { remainingCooldown, startCooldown } from '../lib/cooldown'

export function Verify() {
  const { profile, user } = useAuth()
  const navigate = useNavigate()
  if (!profile || !user) return null
  const done = profile.email_verified && profile.phone_verified

  return (
    <main className="safe-top safe-bottom mx-auto w-full max-w-md space-y-6 px-5">
      <header className="space-y-2">
        <h1 className="text-4xl leading-none">{done ? 'Cuenta verificada' : 'Verifica tu cuenta'}</h1>
        <p className="text-muted">
          {done ? 'Ya puedes reservar canchas y crear equipos.' : 'Necesitas ambos para reservar canchas y crear equipos.'}
        </p>
      </header>
      <VerificationPitch email={profile.email_verified} phone={profile.phone_verified} />
      {!profile.email_verified && <ContactCard key="email" channel="email" initial={user.email} />}
      {!profile.phone_verified && <ContactCard key="phone" channel="phone" initial={user.phone} />}
      {!done && <SettingsWarnings />}
      <Button variant={done ? 'primary' : 'quiet'} className="w-full" onClick={() => navigate(done && pendingInvite() ? `/unirse/${pendingInvite()}` : '/')}>
        {done ? 'Ir al inicio' : 'Lo hago más tarde'}
      </Button>
    </main>
  )
}

function ContactCard({ channel, initial }: { channel: Channel; initial: string | null }) {
  const { backend, refreshProfile } = useAuth()
  const isEmail = channel === 'email'
  const [value, setValue] = useState(initial ? formatContact(channel, initial) : '')
  const [country, setCountry] = useState(defaultCountry)
  const [invalid, setInvalid] = useState<string | null>(null)
  const [failure, setFailure] = useState<AuthFailure | null>(null)
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState<Contact | null>(null)

  async function submit(event: FormEvent) {
    event.preventDefault()
    const parsed = isEmail ? parseEmail(value) : parsePhone(value, country)
    setFailure(null)
    setInvalid(
      parsed ? null : isEmail ? 'Escribe un correo válido, como ana@correo.com.' : 'Ese número no es válido para el país elegido.',
    )
    if (!parsed) return
    const contact: Contact = { channel, value: parsed }
    setBusy(true)
    try {
      if (!remainingCooldown(parsed)) {
        if ((await backend.sendContactCode(contact)) === 'verified') return await refreshProfile()
        startCooldown(parsed)
      }
      setSent(contact)
    } catch (error) {
      setFailure(toAuthFailure(error, channel))
    } finally {
      setBusy(false)
    }
  }

  return (
    <motion.section
      layout="position"
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={spring}
      aria-label={isEmail ? 'Verificar correo' : 'Verificar celular'}
      className="space-y-4 rounded-2xl border border-line bg-surface p-5"
    >
      <h2 className="text-2xl leading-none">{isEmail ? 'Tu correo' : 'Tu celular'}</h2>
      {sent ? (
        <CodeStep
          contact={sent}
          verify={(code) => backend.verifyContactCode(sent, code)}
          resend={() => backend.sendContactCode(sent)}
          onVerified={refreshProfile}
          onChange={() => setSent(null)}
        />
      ) : (
        <form onSubmit={submit} noValidate className="space-y-4">
          {isEmail ? (
            <Field label="Correo" type="email" autoComplete="email" value={value} onChange={(e) => setValue(e.target.value)} error={invalid} />
          ) : (
            <PhoneField value={value} country={country} onValue={setValue} onCountry={setCountry} error={invalid} />
          )}
          <FailureNotice failure={failure} />
          <Button type="submit" className="w-full" busy={busy}>
            {isEmail ? 'Enviar código por correo' : 'Enviar código por SMS'}
          </Button>
        </form>
      )}
    </motion.section>
  )
}
