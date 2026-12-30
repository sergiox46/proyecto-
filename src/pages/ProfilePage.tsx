import { motion } from 'framer-motion'
import { BadgeCheck, ChevronRight, Lock, LogOut, Ticket } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { WingedAvatar } from '../components/Avatar'
import { EquippedGear, LevelColors, PlayerGear } from '../components/PlayerLook'
import { SportsPicker } from '../components/SportsPicker'
import { Badge, Card, FilePick, Load, Section, Select, Toggle } from '../components/blocks'
import { Button, FailureNotice, Field, Segmented } from '../components/ui'
import { formatContact } from '../lib/contact'
import { must, useAction, useData } from '../lib/data'
import { levelProgress } from '../lib/domain'
import { getLevelTheme } from '../lib/levels'
import { uploadPublic } from '../lib/media'
import { setSoundEnabled, soundEnabled } from '../lib/sound'
import { db, hasDatabase, type Tables } from '../lib/supabase'
import { setTheme, useIsDark } from '../lib/theme'
import { useLive } from '../live/LiveProvider'
import { isStrongPassword } from './Register'

export function ProfilePage() {
  const { profile } = useAuth()
  if (!profile) return null
  return (
    <main data-accent={profile.accent_color} className="mx-auto w-full max-w-md space-y-7 px-5 pb-28">
      <header className="turf-stripes safe-top -mx-5 rounded-b-3xl border-b-4 border-accent px-5 pb-6 text-center text-chalk">
        <WingedAvatar name={profile.full_name} url={profile.avatar_url} level={profile.level} color={profile.accent_color} />
        {hasDatabase && <EquippedGear />}
        <h1 className="text-4xl leading-none break-words">{profile.full_name ?? 'Tu perfil'}</h1>
        {profile.username && <p className="mt-1">@{profile.username}</p>}
        {profile.glory_title && <p className="mt-2 inline-block rounded-lg bg-black/25 px-3 py-1 font-semibold">{profile.glory_title}</p>}
      </header>
      {hasDatabase && <><Progress /><PlayerGear /><LevelColors /></>}
      {hasDatabase && <Panels />}
      <Contacts />
      <Settings />
    </main>
  )
}

function Progress() {
  const { profile: p } = useAuth()
  const { features, notifications } = useLive()
  const extra = useData(`profile-extra:${notifications[0]?.id}`, async () => {
    const [achievements, unlocked, coupons, balances, redemptions] = await Promise.all([
      must(db.from('achievements').select('*').eq('active', true).order('sort')),
      must(db.from('player_achievements').select('achievement_key').eq('player_id', p!.id)),
      must(db.from('coupons').select('*').eq('status', 'available').gt('expires_at', new Date().toISOString()).order('expires_at')),
      must(db.rpc('my_token_balances')),
      must(db.from('reward_redemptions').select('*').eq('player_id', p!.id).is('delivered_at', null)),
    ])
    return { achievements, unlocked: new Set(unlocked.map((row) => row.achievement_key)), coupons, balances, redemptions }
  })
  const level = levelProgress(p!.xp_points, p!.level)
  const goal = features?.loyalty_matches ?? 10
  const played = p!.matches_played % goal
  return (
    <>
      <section className="space-y-2">
        <div className="flex items-baseline justify-between">
          <h2 className="text-2xl">Nivel {p!.level}, {getLevelTheme(p!.level).tier}</h2>
          <span className="text-sm text-muted tabular-nums">Faltan {level.missing} XP</span>
        </div>
        <div role="progressbar" aria-label="Progreso de nivel" aria-valuenow={Math.round(level.fraction * 100)} aria-valuemin={0} aria-valuemax={100} className="h-3 overflow-hidden rounded-full bg-raised">
          <motion.div className="h-full rounded-full bg-accent" initial={{ width: 0 }} animate={{ width: `${level.fraction * 100}%` }} transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }} />
        </div>
        <p className="text-muted">{p!.matches_played} partidos, {p!.streak_count} {p!.streak_count === 1 ? 'semana' : 'semanas'} de racha</p>
      </section>
      <Section title="Partidos para tu cancha gratis" action={<span className="score text-5xl text-amber-ink"><span className="sr-only">Llevas </span>{played}<span className="text-2xl text-muted">/{goal}</span></span>}>
        <div aria-hidden className="flex gap-1.5">
          {Array.from({ length: goal }, (_, index) => (
            <motion.span key={index} initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: index * 0.03 }} className={`aspect-square min-w-0 flex-1 rounded-full border-2 ${index < played ? 'border-accent bg-accent' : 'border-line'}`} />
          ))}
        </div>
      </Section>
      <Load from={extra}>
        {({ achievements, unlocked, coupons, balances, redemptions }) => (
          <>
            {coupons.map((coupon) => (
              <div key={coupon.id} className="turf-stripes flex items-center gap-4 rounded-2xl p-4 text-chalk">
                <Ticket aria-hidden className="size-9 shrink-0 text-amber" />
                <p className="min-w-0">
                  <strong className="block">{coupon.discount_percent === 100 ? 'Cancha gratis' : `${coupon.discount_percent}% de descuento`}, {coupon.max_hours} h</strong>
                  <span className="font-display text-2xl tracking-wide break-all select-all">{coupon.code}</span>
                  <span className="block text-sm">Vence el {new Date(coupon.expires_at).toLocaleDateString('es')}</span>
                </p>
              </div>
            ))}
            {features?.tokens_enabled && (
              <Section title="Fichas de canje">
                {balances.length === 0 && <p className="text-muted">Gana fichas al completar partidos y mantener tu racha.</p>}
                <ul className="divide-y divide-line">
                  {balances.map((row) => (
                    <li key={row.field_id ?? 'all'} className="flex min-h-11 items-center justify-between gap-3">
                      {row.field_id ? <Link to={`/cancha/${row.field_id}`} className="underline underline-offset-4">{row.field_name}</Link> : 'En cualquier cancha'}
                      <strong className="score text-3xl text-amber-ink">{row.balance}</strong>
                    </li>
                  ))}
                  {redemptions.map((row) => <li key={row.id} className="flex min-h-11 items-center justify-between gap-3"><span>Por retirar: {row.reward_name}</span><strong className="tracking-widest">{row.code}</strong></li>)}
                </ul>
              </Section>
            )}
            <Section title={`Logros (${unlocked.size} de ${achievements.length})`}>
              <ul className="grid grid-cols-2 gap-3">
                {achievements.map((item) => {
                  const won = unlocked.has(item.key)
                  return (
                    <li key={item.key} className={`rounded-2xl border p-3 ${won ? 'border-accent bg-surface' : 'border-dashed border-line'}`}>
                      <strong className="flex items-center gap-1.5">{!won && <Lock aria-hidden className="size-4 shrink-0 text-muted" />}{item.name}</strong>
                      <span className="text-sm text-muted">{item.description}</span>
                    </li>
                  )
                })}
              </ul>
              <Titles titles={achievements.filter((item) => unlocked.has(item.key) && item.glory_title).map((item) => item.glory_title!)} />
            </Section>
          </>
        )}
      </Load>
    </>
  )
}

function Titles({ titles }: { titles: string[] }) {
  const { profile, refreshProfile } = useAuth()
  const { busy, failure, run } = useAction()
  if (!titles.length) return null
  return (
    <>
      <Select label="Título de Gloria que muestras" value={profile?.glory_title ?? ''} disabled={!!busy}
        onChange={(event) => void run('title', async () => { await must(db.rpc('set_glory_title', { p_title: (event.target.value || null) as string })); await refreshProfile() })}
        options={[{ value: '', label: 'Ninguno' }, ...titles.map((title) => ({ value: title, label: title }))]} />
      <FailureNotice failure={failure} />
    </>
  )
}

function Panels() {
  const { profile } = useAuth()
  const links = [
    { to: '/anfitrion', text: profile?.role === 'owner' ? 'Panel de anfitrión' : 'Publicar o administrar una cancha', show: true },
    { to: '/admin', text: 'Panel de administración', show: profile?.role === 'admin' },
  ]
  return (
    <nav aria-label="Paneles" className="divide-y divide-line rounded-2xl border border-line bg-surface px-4">
      {links.filter((link) => link.show).map((link) => (
        <Link key={link.to} to={link.to} className="flex min-h-14 items-center justify-between font-semibold">{link.text}<ChevronRight aria-hidden className="size-5 text-muted" /></Link>
      ))}
    </nav>
  )
}

function Contacts() {
  const { user, profile } = useAuth()
  const contacts = [
    { channel: 'email', label: 'Correo', value: user?.email, verified: profile?.email_verified },
    { channel: 'phone', label: 'Celular', value: user?.phone, verified: profile?.phone_verified },
  ] as const
  return (
    <Section title="Contacto">
      <ul className="divide-y divide-line rounded-2xl border border-line bg-surface px-4">
        {contacts.map(({ channel, label, value, verified }) => (
          <li key={channel} className="flex min-h-16 items-center gap-3 py-2">
            <span className="min-w-0 flex-1"><span className="block text-sm text-muted">{label}</span><span className="block break-words">{value ? formatContact(channel, value) : 'Sin agregar'}</span></span>
            {verified ? <Badge tone="ok"><BadgeCheck aria-hidden className="size-4" /> Verificado</Badge> : <Link to="/verificar" className="py-3 font-semibold underline decoration-go decoration-2 underline-offset-4">Verificar</Link>}
          </li>
        ))}
      </ul>
    </Section>
  )
}

function PlayerSetup() {
  const { profile, refreshProfile } = useAuth()
  const [sports, setSports] = useState(profile!.sports)
  const [saved, setSaved] = useState(false)
  const { busy, failure, run } = useAction()
  return (
    <form className="space-y-3" onSubmit={(event) => {
      event.preventDefault()
      const form = new FormData(event.currentTarget)
      setSaved(false)
      void run('setup', async () => {
        await must(db.rpc('save_player_setup', { p_sports: sports, p_location: String(form.get('location')), p_age: Number(form.get('age')) || undefined }))
        await refreshProfile()
        setSaved(true)
      })
    }}>
      <p className="text-sm font-medium">Deportes que juegas</p>
      <SportsPicker value={sports} onChange={setSports} />
      <Field label="Tu zona (opcional)" name="location" maxLength={80} defaultValue={profile!.location ?? ''} />
      <Field label="Edad (opcional)" name="age" type="number" inputMode="numeric" min={10} max={99} defaultValue={profile!.age ?? ''} hint="Otros jugadores no la ven." />
      <FailureNotice failure={failure} />
      <p role="status" className="font-medium text-ok empty:hidden">{saved && 'Preferencias guardadas.'}</p>
      <Button type="submit" variant="secondary" className="w-full" busy={!!busy} disabled={!sports.length}>Guardar preferencias</Button>
    </form>
  )
}

function Settings() {
  const { backend, user, profile, refreshProfile } = useAuth()
  const dark = useIsDark()
  const [name, setName] = useState(profile?.full_name ?? '')
  const [username, setUsername] = useState(profile?.username ?? '')
  const [password, setPassword] = useState('')
  const [sound, setSound] = useState(soundEnabled)
  const [saved, setSaved] = useState('')
  const { busy, failure, run } = useAction()
  const act = async (key: string, message: string, action: () => Promise<unknown>) => {
    setSaved('')
    if (await run(key, async () => { await action(); await refreshProfile() })) setSaved(message)
  }
  const update = (key: string, changes: Tables['profiles']['Update'], message = '') => act(key, message, () => must(db.from('profiles').update(changes).eq('id', user!.id)))
  if (!profile) return null
  return (
    <Section title="Ajustes">
      <Segmented label="Tema" value={dark ? 'dark' : 'light'} onChange={(value) => setTheme(value === 'dark')} options={[{ value: 'light', label: 'Claro' }, { value: 'dark', label: 'Oscuro' }]} />
      <Card className="space-y-2">
        <Toggle label="Sonido al celebrar" checked={sound} onChange={(on) => { setSoundEnabled(on); setSound(on) }} />
        {hasDatabase && <>
          <Toggle label="Mostrar mi actividad" hint="Tus amigos ven si estás en línea y dónde juegas" checked={profile.share_activity} onChange={(on) => void update('share', { share_activity: on })} />
          <Toggle label="Recordatorios de canchas" hint="Mensajes de Flash cuando llevas días sin jugar" checked={profile.allow_reminders} onChange={(on) => void update('remind', { allow_reminders: on })} />
        </>}
      </Card>
      {hasDatabase && <>
        <PlayerSetup />
        <FilePick label="Cambiar foto" busy={busy === 'photo'} onFiles={([file]) => void act('photo', 'Foto guardada.', async () => must(db.from('profiles').update({ avatar_url: await uploadPublic(user!.id, file, 512) }).eq('id', user!.id)))} />
        <form className="space-y-3" onSubmit={(event) => { event.preventDefault(); void update('username', { username }, 'Usuario guardado.') }}>
          <Field label="@usuario" autoCapitalize="none" autoComplete="username" maxLength={20} hint="De 3 a 20 letras minúsculas, números o _." value={username} onChange={(event) => setUsername(event.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))} />
          <Button type="submit" variant="secondary" className="w-full" busy={busy === 'username'} disabled={!!busy || username.length < 3 || username === profile.username}>Guardar usuario</Button>
        </form>
      </>}
      <form className="space-y-3" onSubmit={(event) => { event.preventDefault(); void act('name', 'Nombre guardado.', () => backend.updateName(user!.id, name.trim())) }}>
        <Field label="Nombre" autoComplete="name" maxLength={80} value={name} onChange={(event) => setName(event.target.value)} />
        <Button type="submit" variant="secondary" className="w-full" busy={busy === 'name'} disabled={!!busy || !name.trim() || name.trim() === profile.full_name}>Guardar nombre</Button>
      </form>
      <form className="space-y-3" onSubmit={(event) => { event.preventDefault(); void act('password', 'Contraseña guardada.', async () => { await backend.updatePassword(password); setPassword('') }) }}>
        <Field label="Contraseña nueva" type="password" autoComplete="new-password" hint="Al menos 8 caracteres, con letras y números." value={password} onChange={(event) => setPassword(event.target.value)} />
        <Button type="submit" variant="secondary" className="w-full" busy={busy === 'password'} disabled={!!busy || !isStrongPassword(password)}>Guardar contraseña</Button>
      </form>
      <FailureNotice failure={failure} />
      <p role="status" className="font-medium text-ok empty:hidden">{saved}</p>
      <Button variant="secondary" className="w-full" busy={busy === 'out'} disabled={!!busy} onClick={() => run('out', () => backend.signOut())}><LogOut aria-hidden className="size-5" /> Cerrar sesión</Button>
    </Section>
  )
}
