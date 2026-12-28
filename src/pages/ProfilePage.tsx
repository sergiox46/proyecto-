import { BadgeCheck, LogOut } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { toAuthFailure, type AuthFailure } from '../auth/errors'
import { Button, FailureNotice, Field, Segmented } from '../components/ui'
import { formatContact } from '../lib/contact'
import { setTheme, useIsDark } from '../lib/theme'
import { isStrongPassword } from './Register'

const ROLE_NAMES = { admin: 'Administrador', owner: 'Dueño de cancha', player: 'Jugador' }

export function ProfilePage() {
  const { backend, user, profile, refreshProfile } = useAuth()
  const dark = useIsDark()
  const [name, setName] = useState(profile?.full_name ?? '')
  const [password, setPassword] = useState('')
  const [failure, setFailure] = useState<AuthFailure | null>(null)
  const [busy, setBusy] = useState<'name' | 'password' | 'out' | null>(null)
  const [saved, setSaved] = useState('')
  if (!profile || !user) return null

  async function run(kind: 'name' | 'password' | 'out', action: () => Promise<void>, message = '') {
    setBusy(kind)
    setFailure(null)
    setSaved('')
    try {
      await action()
      setSaved(message)
    } catch (error) {
      setFailure(toAuthFailure(error))
    } finally {
      setBusy(null)
    }
  }

  const stats = [
    { label: 'Nivel', value: profile.level },
    { label: 'XP', value: profile.xp_points },
    { label: 'Partidos', value: profile.matches_played },
    { label: 'Racha', value: profile.streak_count },
  ]
  const contacts = [
    { channel: 'email', label: 'Correo', value: user.email, verified: profile.email_verified },
    { channel: 'phone', label: 'Celular', value: user.phone, verified: profile.phone_verified },
  ] as const

  return (
    <main className="safe-top mx-auto w-full max-w-md space-y-7 px-5 pb-28">
      <header>
        <h1 className="text-4xl leading-none break-words">{profile.full_name ?? 'Tu perfil'}</h1>
        <p className="mt-2 text-muted">{ROLE_NAMES[profile.role]}</p>
      </header>

      <dl className="grid grid-cols-4 divide-x divide-line rounded-2xl border border-line bg-surface py-4 text-center">
        {stats.map((stat) => (
          <div key={stat.label} className="flex flex-col-reverse">
            <dt className="text-sm text-muted">{stat.label}</dt>
            <dd className="font-display text-3xl font-semibold tabular-nums">{stat.value}</dd>
          </div>
        ))}
      </dl>

      <section className="space-y-3">
        <h2 className="text-2xl leading-none">Contacto</h2>
        <ul className="divide-y divide-line rounded-2xl border border-line bg-surface px-4">
          {contacts.map(({ channel, label, value, verified }) => (
            <li key={channel} className="flex min-h-16 items-center gap-3 py-2">
              <span className="min-w-0 flex-1">
                <span className="block text-sm text-muted">{label}</span>
                <span className="block break-words">{value ? formatContact(channel, value) : 'Sin agregar'}</span>
              </span>
              {verified ? (
                <span className="flex items-center gap-1.5 text-sm font-medium text-ok">
                  <BadgeCheck aria-hidden className="size-5" /> Verificado
                </span>
              ) : (
                <Link to="/verificar" className="py-3 font-semibold underline decoration-bib decoration-2 underline-offset-4">
                  Verificar
                </Link>
              )}
            </li>
          ))}
        </ul>
      </section>

      <section className="space-y-3">
        <h2 className="text-2xl leading-none">Apariencia</h2>
        <Segmented
          label="Tema"
          value={dark ? 'dark' : 'light'}
          onChange={(value) => setTheme(value === 'dark')}
          options={[
            { value: 'light', label: 'Claro' },
            { value: 'dark', label: 'Oscuro' },
          ]}
        />
      </section>

      <section className="space-y-5">
        <h2 className="text-2xl leading-none">Tus datos</h2>
        <form
          className="space-y-3"
          onSubmit={(event: FormEvent) => {
            event.preventDefault()
            void run('name', async () => {
              await backend.updateName(user.id, name.trim())
              await refreshProfile()
            }, 'Nombre guardado.')
          }}
        >
          <Field label="Nombre" autoComplete="name" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
          <Button
            type="submit"
            variant="secondary"
            className="w-full"
            busy={busy === 'name'}
            disabled={!!busy || !name.trim() || name.trim() === profile.full_name}
          >
            Guardar nombre
          </Button>
        </form>
        <form
          className="space-y-3"
          onSubmit={(event: FormEvent) => {
            event.preventDefault()
            void run('password', async () => {
              await backend.updatePassword(password)
              setPassword('')
            }, 'Contraseña guardada.')
          }}
        >
          <Field
            label="Contraseña nueva"
            type="password"
            autoComplete="new-password"
            hint="Al menos 8 caracteres, con letras y números."
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <Button type="submit" variant="secondary" className="w-full" busy={busy === 'password'} disabled={!!busy || !isStrongPassword(password)}>
            Guardar contraseña
          </Button>
        </form>
        <FailureNotice failure={failure} />
        <p role="status" className="font-medium text-ok empty:hidden">
          {saved}
        </p>
      </section>

      <Button variant="secondary" className="w-full" busy={busy === 'out'} disabled={!!busy} onClick={() => run('out', () => backend.signOut())}>
        <LogOut aria-hidden className="size-5" /> Cerrar sesión
      </Button>
    </main>
  )
}
