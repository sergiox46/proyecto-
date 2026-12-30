import { AnimatePresence } from 'framer-motion'
import { Sparkles } from 'lucide-react'
import { useCallback, useDeferredValue, useEffect, useState } from 'react'
import { useAuth } from '../../auth/AuthProvider'
import { AuthFailure } from '../../auth/errors'
import { BannerManager } from '../../components/BannerManager'
import { FlashMessageForm } from '../../components/FlashMessageForm'
import { Badge, Card, Chips, Empty, Load, Page, Section, Select, Stat, TextArea, Toggle } from '../../components/blocks'
import { FieldPhoto } from '../../components/FieldCard'
import { Sheet } from '../../components/Sheet'
import { Button, FailureNotice, Field } from '../../components/ui'
import { emptyChat, type Chat } from '../../flash/chat'
import { FlashSheet } from '../../flash/FlashSheet'
import { formatContact } from '../../lib/contact'
import { must, useAction, useData } from '../../lib/data'
import type { Json } from '../../lib/database.types'
import { label, money, photosOf, SPORTS, timeAgo } from '../../lib/domain'
import { useSignedUrl } from '../../lib/media'
import { db, type Fn, type Row, type Tables } from '../../lib/supabase'
import { useLive } from '../../live/LiveProvider'
import { AdminSecurityGate, adminStatus } from './AdminSecurityGate'

const VIEWS = { summary: 'Resumen', fields: 'Canchas', users: 'Usuarios', settings: 'Ajustes', features: 'Funciones', consensus: 'Consenso', banners: 'Banners', audit: 'Auditoría' }
type Action = 'UPDATE_SETTINGS' | 'GRANT_ADMIN' | 'REMOVE_ADMIN' | 'DELETE_USER'
interface Change {
  action: Action
  title: string
  target?: string
  payload?: Record<string, unknown>
  /** Texto inicial del motivo: lo propone Flash y se puede editar. */
  reason?: string
}
const ACTIONS: Record<Action, string> = { UPDATE_SETTINGS: 'Cambiar ajustes de la plataforma', GRANT_ADMIN: 'Nombrar administrador', REMOVE_ADMIN: 'Quitar permisos de administrador', DELETE_USER: 'Eliminar un usuario' }

/** Tiempo para elegir una foto o un documento: en el celular, el selector también oculta la app. */
const FILE_PICK_MS = 120_000
/**
 * Cierra el panel al minimizar, cambiar de pestaña o salir de /admin. admin_lock() lo cierra en el servidor:
 * ocultar la pantalla no bastaría, porque el desbloqueo de 30 minutos vive en la base de datos.
 */
function useAutoLock(unlocked: boolean, onLock: () => void) {
  useEffect(() => {
    if (!unlocked) return
    let picking = false
    let hiddenAt = 0
    const onClick = (event: MouseEvent) => { picking = event.target instanceof HTMLInputElement && event.target.type === 'file' }
    const onVisibility = () => {
      if (document.hidden) {
        if (picking) hiddenAt = Date.now()
        else onLock()
      } else {
        if (hiddenAt && Date.now() - hiddenAt > FILE_PICK_MS) onLock()
        picking = false
        hiddenAt = 0
      }
    }
    document.addEventListener('click', onClick, true)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      document.removeEventListener('click', onClick, true)
      document.removeEventListener('visibilitychange', onVisibility)
      void db.rpc('admin_lock').then(() => {})
    }
  }, [unlocked, onLock])
}

export function Admin() {
  const { profile } = useAuth()
  const [isAdminUnlocked, setIsAdminUnlocked] = useState(false)
  const [view, setView] = useState<keyof typeof VIEWS>('summary')
  const [change, setChange] = useState<Change | null>(null)
  const [flash, setFlash] = useState(false)
  const [chat, setChat] = useState<Chat>(emptyChat)
  const unlock = useCallback(() => setIsAdminUnlocked(true), [])
  const lock = useCallback(() => {
    setIsAdminUnlocked(false)
    setFlash(false)
    setChange(null)
    setChat(emptyChat)
  }, [])
  useAutoLock(isAdminUnlocked, lock)

  // El desbloqueo caduca en el servidor a los 30 minutos: la pantalla lo acompaña.
  useEffect(() => {
    if (!isAdminUnlocked) return
    const timer = setInterval(() => void adminStatus().then((status) => !status?.unlocked && lock()).catch(() => {}), 30_000)
    return () => clearInterval(timer)
  }, [isAdminUnlocked, lock])

  if (profile?.role !== 'admin') return <Page title="Administración" back><Empty>Tu cuenta no tiene acceso a esta sección.</Empty></Page>
  if (!isAdminUnlocked) return <AdminSecurityGate isDevMode={import.meta.env.DEV} onVerified={unlock} />
  return (
    <Page title="Administración" back action={<Button variant="secondary" onClick={lock}>Bloquear</Button>}>
      <Button variant="amber" className="w-full" onClick={() => setFlash(true)}><Sparkles aria-hidden className="size-5" /> Flash: resúmenes y revisiones</Button>
      <Chips label="Sección" value={view} onChange={setView} items={VIEWS} />
      {view === 'summary' && <Summary />}
      {view === 'fields' && <Fields />}
      {view === 'users' && <Users onChange={setChange} />}
      {view === 'settings' && <PlatformSettings onChange={setChange} />}
      {view === 'features' && <Features />}
      {view === 'consensus' && <Consensus />}
      {view === 'banners' && <><GlobalBanners /><BannerManager admin /></>}
      {view === 'audit' && <Audit />}
      <AnimatePresence>
        {flash && <FlashSheet mode="admin" chat={chat} setChat={setChat} onClose={() => setFlash(false)} onVotes={() => { setFlash(false); setView('consensus') }}
          onDraft={({ action, target, target_name, payload, reason }) => { setFlash(false); setChange({ action, target, payload, reason, title: target_name ? `${ACTIONS[action]}: ${target_name}` : ACTIONS[action] }) }} />}
      </AnimatePresence>
      <AnimatePresence>{change && <ChangeSheet change={change} onClose={(done) => { setChange(null); if (done) setView('consensus') }} />}</AnimatePresence>
    </Page>
  )
}

interface Metrics {
  users: number
  members: number
  fields_active: number
  fields_pending: number
  bookings_total: number
  bookings_completed: number
  advances_total: number
  advances_by_month: { month: string; amount: number }[]
  top_fields: { id: string; name: string; bookings: number; advances: number }[]
}
function Bars({ rows, format }: { rows: { key: string; name: string; value: number }[]; format: (value: number) => string }) {
  const max = Math.max(1, ...rows.map((row) => row.value))
  return (
    <dl className="space-y-3">
      {rows.map((row) => (
        <div key={row.key}>
          <div className="mb-1 flex justify-between gap-3"><dt className="truncate">{row.name}</dt><dd className="font-medium tabular-nums">{format(row.value)}</dd></div>
          <div aria-hidden className="h-2 rounded-r bg-raised"><div className="h-full rounded-r bg-ok" style={{ width: `${(row.value / max) * 100}%` }} /></div>
        </div>
      ))}
    </dl>
  )
}
function Summary() {
  const metrics = useData('metrics', async () => (await must(db.rpc('admin_metrics'))) as unknown as Metrics)
  return (
    <Load from={metrics}>
      {(m) => (
        <>
          <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="Reservas" value={m.bookings_total} />
            <Stat label="Partidos jugados" value={m.bookings_completed} />
            <Stat label="Anticipos cobrados" value={money(m.advances_total)} />
            <Stat label="Usuarios" value={m.users} />
            <Stat label="Membresías activas" value={m.members} />
            <Stat label="Canchas activas" value={m.fields_active} />
            <Stat label="Canchas por revisar" value={m.fields_pending} />
          </dl>
          <Section title="Anticipos por mes"><Bars format={money} rows={m.advances_by_month.map((row) => ({ key: row.month, name: new Date(`${row.month}-01T00:00:00Z`).toLocaleDateString('es', { month: 'long', year: 'numeric', timeZone: 'UTC' }), value: row.amount }))} /></Section>
          <Section title="Canchas más activas">{m.top_fields.length ? <Bars format={(value) => `${value} reservas`} rows={m.top_fields.map((row) => ({ key: row.id, name: row.name, value: row.bookings }))} /> : <Empty>Aún no hay reservas confirmadas.</Empty>}</Section>
        </>
      )}
    </Load>
  )
}

const FIELD_STATUS = { pending_verification: 'Por revisar', active: 'Activas', rejected: 'Rechazadas', suspended: 'Suspendidas' }
const loadFields = (status: string) => must(db.from('fields').select('*, field_verifications(evidence_url, document_path, rejection_reason), profiles!fields_owner_id_fkey(full_name)').eq('status', status).order('updated_at', { ascending: false }).limit(50))
function Fields() {
  const [status, setStatus] = useState<keyof typeof FIELD_STATUS>('pending_verification')
  const list = useData(`admin-fields:${status}`, () => loadFields(status))
  return (
    <>
      <Select label="Estado" value={status} onChange={(event) => setStatus(event.target.value as typeof status)} options={Object.entries(FIELD_STATUS).map(([value, text]) => ({ value, label: text }))} />
      <Load from={list}>{(rows) => (rows.length ? <>{rows.map((row) => <Review key={row.id} field={row} reload={list.reload} />)}</> : <Empty>No hay canchas en este estado.</Empty>)}</Load>
    </>
  )
}
function Review({ field, reload }: { field: Awaited<ReturnType<typeof loadFields>>[number]; reload: () => Promise<void> }) {
  const { busy, failure, run } = useAction()
  const [reason, setReason] = useState('')
  const evidence = field.field_verifications
  const documentUrl = useSignedUrl('field-docs', evidence?.document_path)
  const review = (status: string) => run(status, async () => { await must(db.rpc('admin_review_field', { p_field: field.id, p_status: status, p_reason: reason || undefined })); await reload() })
  const link = 'inline-block py-2 font-semibold underline underline-offset-4'
  return (
    <Card className="space-y-3">
      <div className="flex gap-2 overflow-x-auto">{photosOf(field.photos_json).map((url) => <a key={url} href={url} target="_blank" rel="noopener noreferrer" className="shrink-0"><FieldPhoto url={url} className="h-28 w-40 rounded-xl" /></a>)}</div>
      <h2 className="text-2xl leading-none">{field.name}</h2>
      <p>{field.location}, {field.city}<span className="block text-muted">{label(SPORTS, field.sport)}, {money(field.price_per_hour)} por hora. Anfitrión: {field.profiles?.full_name ?? 'sin nombre'}</span></p>
      <p className="flex flex-wrap gap-x-5">
        <a className={link} target="_blank" rel="noopener noreferrer" href={`https://www.openstreetmap.org/?mlat=${field.lat}&mlon=${field.lng}#map=18/${field.lat}/${field.lng}`}>Ubicación exacta</a>
        {evidence && <a className={link} target="_blank" rel="noopener noreferrer nofollow" href={evidence.evidence_url}>Enlace de evidencia</a>}
        {documentUrl && <a className={link} target="_blank" rel="noopener noreferrer" href={documentUrl}>Documento</a>}
      </p>
      {evidence?.rejection_reason && <p className="text-sm text-muted">Último motivo: {evidence.rejection_reason}</p>}
      <TextArea label="Motivo (obligatorio para rechazar o suspender)" value={reason} onChange={(event) => setReason(event.target.value)} rows={2} />
      <FailureNotice failure={failure} />
      <div className="grid grid-cols-2 gap-3">
        <Button variant="secondary" disabled={reason.trim().length < 5} busy={busy === 'rejected' || busy === 'suspended'} onClick={() => review(field.status === 'active' ? 'suspended' : 'rejected')}>{field.status === 'active' ? 'Suspender' : 'Rechazar'}</Button>
        {field.status !== 'active' && <Button busy={busy === 'active'} onClick={() => review('active')}>Aprobar</Button>}
      </div>
    </Card>
  )
}

type Person = Fn<'admin_search_users'>[number]
function Users({ onChange }: { onChange: (change: Change) => void }) {
  const [text, setText] = useState('')
  const query = useDeferredValue(text)
  const list = useData(`users:${query}`, () => must(db.rpc('admin_search_users', { p_query: query })))
  const [open, setOpen] = useState<string | null>(null)
  const selected = list.data?.find((row) => row.id === open)
  return (
    <>
      <Field label="Buscar por nombre, usuario, correo o celular" type="search" value={text} onChange={(event) => setText(event.target.value)} />
      <Load from={list}>
        {(rows) => (
          <ul className="divide-y divide-line">
            {rows.map((row) => (
              <li key={row.id}>
                <button type="button" onClick={() => setOpen(row.id)} className="flex min-h-16 w-full items-center justify-between gap-3 py-2 text-left">
                  <span className="min-w-0"><strong className="block truncate">{row.full_name ?? 'Sin nombre'}</strong><span className="block truncate text-sm text-muted">{row.email ?? row.phone}</span></span>
                  <span className="flex shrink-0 gap-1.5">{row.membership_active && <Badge tone="ok">Membresía</Badge>}<Badge>{{ admin: 'Admin', owner: 'Anfitrión', player: 'Jugador' }[row.role]}</Badge></span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Load>
      <AnimatePresence>{selected && <UserSheet user={selected} reload={list.reload} onClose={() => setOpen(null)} onChange={(change) => { setOpen(null); onChange(change) }} />}</AnimatePresence>
    </>
  )
}
function UserSheet({ user, reload, onClose, onChange }: { user: Person; reload: () => Promise<void>; onClose: () => void; onChange: (change: Change) => void }) {
  const { busy, failure, run } = useAction()
  const { settings } = useLive()
  const act = (name: string, action: () => PromiseLike<{ data: unknown; error: unknown }>) => run(name, async () => { await must(action()); await reload() })
  const name = user.full_name ?? user.email ?? 'esta cuenta'
  return (
    <Sheet title={user.full_name ?? 'Sin nombre'} onClose={onClose}>
      <p className="break-words text-muted">{[user.username && `@${user.username}`, user.email, user.phone && formatContact('phone', user.phone)].filter(Boolean).join(', ')}</p>
      <p>Correo {user.email_verified ? 'verificado' : 'sin verificar'}, celular {user.phone_verified ? 'verificado' : 'sin verificar'}, {user.matches_played} partidos.</p>
      <Toggle label="Verificar manualmente" hint="Le permite reservar aunque no haya confirmado correo o celular" checked={user.manually_verified} disabled={!!busy} onChange={(on) => void act('verify', () => db.rpc('admin_update_user', { target_user: user.id, p_manually_verified: on }))} />
      {user.role !== 'admin' && <Toggle label="Es anfitrión" checked={user.role === 'owner'} disabled={!!busy} onChange={(on) => void act('role', () => db.rpc('admin_set_role', { target_user: user.id, new_role: on ? 'owner' : 'player' }))} />}
      <Card className="space-y-3">
        <p>{user.membership_active && user.membership_expires_at ? `Membresía activa hasta el ${new Date(user.membership_expires_at).toLocaleDateString('es')}.` : 'Sin membresía.'}</p>
        <div className="grid grid-cols-2 gap-2">
          <Button variant="secondary" busy={busy === 'member'} onClick={() => act('member', () => db.rpc('admin_set_membership', { target_user: user.id, active: true }))}>{user.membership_active ? 'Renovar' : 'Activar'} {settings?.membership_duration_days} días</Button>
          <Button variant="secondary" disabled={!user.membership_active} busy={busy === 'unmember'} onClick={() => act('unmember', () => db.rpc('admin_set_membership', { target_user: user.id, active: false }))}>Desactivar</Button>
        </div>
      </Card>
      <Select label="Canchas permitidas" value={user.max_fields} disabled={!!busy} onChange={(event) => void act('max', () => db.rpc('admin_update_user', { target_user: user.id, p_max_fields: Number(event.target.value) }))}
        options={[...new Set([1, 2, 3, 5, 10, user.max_fields])].sort((a, b) => a - b).map((value) => ({ value: String(value), label: String(value) }))} />
      <FailureNotice failure={failure} />
      <Section title="Requiere consenso">
        {user.role === 'admin'
          ? <Button variant="secondary" className="w-full" onClick={() => onChange({ action: 'REMOVE_ADMIN', target: user.id, title: `Quitar a ${name} como administrador` })}>Quitar como administrador</Button>
          : <>
            <Button variant="secondary" className="w-full" onClick={() => onChange({ action: 'GRANT_ADMIN', target: user.id, title: `Nombrar administrador a ${name}` })}>Nombrar administrador</Button>
            <Button variant="secondary" className="w-full text-danger!" onClick={() => onChange({ action: 'DELETE_USER', target: user.id, title: `Eliminar la cuenta de ${name}` })}>Eliminar cuenta</Button>
          </>}
      </Section>
    </Sheet>
  )
}

const pinInput = { type: 'password', inputMode: 'numeric', autoComplete: 'off', pattern: '\\d{6}', maxLength: 6, required: true, title: '6 dígitos' } as const
function ChangeSheet({ change, onClose }: { change: Change; onClose: (done: boolean) => void }) {
  const { busy, failure, run } = useAction()
  const { refresh } = useLive()
  return (
    <Sheet title={change.title} onClose={() => onClose(false)}>
      <p className="text-muted">Se aplica cuando todos los administradores lo aprueben. Tu PIN cuenta como tu voto a favor.</p>
      <form className="space-y-4" onSubmit={(event) => {
        event.preventDefault()
        const form = new FormData(event.currentTarget)
        void run('send', async () => {
          const result = await must(db.rpc('admin_request_change', { p_action: change.action, p_target: (change.target ?? null) as string, p_payload: (change.payload ?? {}) as Json, p_reason: String(form.get('reason')), p_pin: String(form.get('pin')) }))
          if (result === 'wrong_pin') throw new AuthFailure('PIN incorrecto.', 'wrong_pin')
          await refresh()
          onClose(true)
        })
      }}>
        {change.action === 'UPDATE_SETTINGS' && <dl className="rounded-xl bg-raised p-3 text-sm">{Object.entries(change.payload ?? {}).map(([key, value]) => <div key={key} className="flex justify-between gap-3"><dt className="text-muted">{label(SETTING_LABELS, key)}</dt><dd className="max-w-[60%] text-right font-medium break-words">{typeof value === 'boolean' ? (value ? 'Sí' : 'No') : String(value)}</dd></div>)}</dl>}
        <TextArea label="Motivo" name="reason" required minLength={5} maxLength={500} defaultValue={change.reason} />
        <Field label="Tu PIN" name="pin" {...pinInput} />
        <FailureNotice failure={failure} />
        <Button type="submit" className="w-full" busy={busy === 'send'}>Enviar a votación</Button>
      </form>
    </Sheet>
  )
}

const SETTING_NUMBERS = [
  ['membership_price_usd', 'Precio de la membresía (USD)', 0, 0.01], ['membership_duration_days', 'Duración de la membresía (días)', 1, 1],
  ['default_advance_percentage', 'Anticipo por defecto (%)', 0, 0.01],
  ['booking_hold_minutes', 'Minutos para pagar el anticipo', 1, 1],
] as const
const SETTING_LABELS: Record<string, string> = {
  ...Object.fromEntries(SETTING_NUMBERS), timezone: 'Zona horaria', card_payments_enabled: 'Pagos con tarjeta', safety_policy: 'Política de seguridad',
}
function PlatformSettings({ onChange }: { onChange: (change: Change) => void }) {
  const { settings } = useLive()
  const [error, setError] = useState('')
  const [cards, setCards] = useState(settings?.card_payments_enabled ?? false)
  if (!settings) return null
  return (
    <form className="space-y-4" onSubmit={(event) => {
      event.preventDefault()
      const form = new FormData(event.currentTarget)
      const next: Record<string, unknown> = { ...Object.fromEntries(SETTING_NUMBERS.map(([key]) => [key, Number(form.get(key))])), timezone: String(form.get('timezone')).trim(), safety_policy: String(form.get('safety_policy')).trim(), card_payments_enabled: cards }
      // Solo se piden votos para lo que de verdad cambia.
      const payload = Object.fromEntries(Object.entries(next).filter(([key, value]) => settings[key as keyof typeof settings] !== value))
      if (!Object.keys(payload).length) return setError('No cambiaste ningún valor.')
      setError('')
      onChange({ action: 'UPDATE_SETTINGS', title: 'Cambiar ajustes de la plataforma', payload })
    }}>
      <p className="text-muted">Estos valores afectan a todos, así que requieren la aprobación de todos los administradores.</p>
      {SETTING_NUMBERS.map(([key, text, min, step]) => <Field key={key} label={text} name={key} type="number" inputMode="decimal" required min={min} step={step} defaultValue={settings[key]} />)}
      <Field label="Zona horaria" name="timezone" required defaultValue={settings.timezone} hint="Formato IANA, por ejemplo America/Guayaquil." />
      <Toggle label="Pagos con tarjeta" hint="Actívalo solo después de configurar Stripe" checked={cards} onChange={setCards} />
      <TextArea label="Política de seguridad y responsabilidad" name="safety_policy" required rows={8} defaultValue={settings.safety_policy} />
      {error && <p role="alert" className="text-danger">{error}</p>}
      <Button type="submit" className="w-full">Proponer cambios</Button>
    </form>
  )
}

function GlobalBanners() {
  const { settings, refresh } = useLive()
  const { failure, run } = useAction()
  return (
    <Card className="space-y-3">
      <Toggle label="Publicidad en toda la app" checked={settings?.global_banners_enabled ?? false} onChange={(on) => void run('banners', async () => { await must(db.from('platform_settings').update({ global_banners_enabled: on }).eq('id', 1)); await refresh() })} />
      <FailureNotice failure={failure} />
    </Card>
  )
}

type FeatureKey = keyof Tables['app_features_config']['Update']
const FEATURE_TOGGLES: [FeatureKey, string][] = [['streak_enabled', 'Racha diaria y mascota'], ['tokens_enabled', 'Fichas de canje'], ['chatbot_enabled', 'Mensajes automáticos de Flash, también los de las canchas']]
const FEATURE_NUMBERS: [FeatureKey, string][] = [
  ['streak_grace_days', 'Días de gracia antes de perder la racha'], ['streak_reward_days', 'Días de racha para ganar fichas'], ['streak_reward_tokens', 'Fichas por racha diaria'],
  ['xp_per_match', 'XP por partido'], ['xp_per_week_streak', 'XP por semana de racha'], ['xp_per_tournament', 'XP por torneo completado'],
  ['loyalty_matches', 'Partidos para el cupón'], ['coupon_percent', 'Descuento del cupón (%)'], ['coupon_max_hours', 'Horas que cubre el cupón'], ['coupon_valid_days', 'Días de validez del cupón'],
]
function Features() {
  const { features, refresh } = useLive()
  const { busy, failure, run } = useAction()
  const [saved, setSaved] = useState('')
  const achievements = useData('admin-achievements', () => must(db.from('achievements').select('*').order('sort')))
  const update = (changes: Tables['app_features_config']['Update'], what = 'values') => run('save', async () => { setSaved(''); await must(db.from('app_features_config').update(changes).eq('id', 1)); await refresh(); setSaved(what) })
  if (!features) return null
  return (
    <>
      <Card className="space-y-2">{FEATURE_TOGGLES.map(([key, text]) => <Toggle key={key} label={text} checked={features[key as 'streak_enabled']} onChange={(on) => void update({ [key]: on })} />)}</Card>
      <form className="grid gap-4 sm:grid-cols-2" onSubmit={(event) => {
        event.preventDefault()
        const form = new FormData(event.currentTarget)
        void update({ ...Object.fromEntries(FEATURE_NUMBERS.map(([key]) => [key, Number(form.get(key))])), streak_mascot_name: String(form.get('streak_mascot_name')).trim() })
      }}>
        <Field label="Nombre de la mascota" name="streak_mascot_name" required maxLength={20} defaultValue={features.streak_mascot_name} />
        {FEATURE_NUMBERS.map(([key, text]) => <Field key={key} label={text} name={key} type="number" inputMode="decimal" step="any" min={0} required defaultValue={features[key as 'xp_per_match']} />)}
        <Button type="submit" className="self-end" busy={busy === 'save'}>Guardar valores</Button>
      </form>
      <FailureNotice failure={failure} />
      <p role="status" className="font-medium text-ok empty:hidden">{saved === 'values' && 'Cambios guardados.'}</p>
      <Section title="Mensajes automáticos de Flash">
        <p className="text-muted">Plantilla general: un aviso en la app para quien dejó de reservar. Las canchas con membresía pueden usar la suya. Cada persona recibe como máximo un mensaje por semana.</p>
        <FlashMessageForm field="La Bombonera" disabled={!features.chatbot_enabled} busy={busy === 'save'} failure={failure} saved={<p role="status" className="font-medium text-ok empty:hidden">{saved === 'message' && 'Mensaje guardado.'}</p>}
          value={{ enabled: features.retention_enabled, days: features.retention_days, message: features.retention_message }}
          onSave={({ enabled, days, message }) => void update({ retention_enabled: enabled, retention_days: days, retention_message: message }, 'message')} />
      </Section>
      <Section title="Logros">
        <Load from={achievements}>{(rows) => <>{rows.map((row) => <AchievementForm key={row.key} item={row} />)}</>}</Load>
      </Section>
    </>
  )
}
function AchievementForm({ item }: { item: Row<'achievements'> }) {
  const { busy, failure, run } = useAction()
  const [active, setActive] = useState(item.active)
  return (
    <details className="rounded-2xl border border-line bg-surface p-4">
      <summary className="cursor-pointer font-semibold">{item.name}{!active && ' (desactivado)'}</summary>
      <form className="mt-4 space-y-3" onSubmit={(event) => {
        event.preventDefault()
        const form = new FormData(event.currentTarget)
        void run('save', () => must(db.from('achievements').update({ active, name: String(form.get('name')), description: String(form.get('description')), glory_title: String(form.get('title')).trim() || null, threshold: Number(form.get('threshold')), xp_reward: Number(form.get('xp')), token_reward: Number(form.get('tokens')) }).eq('key', item.key)))
      }}>
        <Toggle label="Activo" checked={active} onChange={setActive} />
        <Field label="Nombre" name="name" required defaultValue={item.name} />
        <Field label="Descripción" name="description" required defaultValue={item.description} />
        <Field label="Título de Gloria que otorga (opcional)" name="title" defaultValue={item.glory_title ?? ''} />
        <div className="grid grid-cols-3 gap-2">
          <Field label="Meta" name="threshold" type="number" min={1} required defaultValue={item.threshold} />
          <Field label="XP" name="xp" type="number" min={0} required defaultValue={item.xp_reward} />
          <Field label="Fichas" name="tokens" type="number" min={0} required defaultValue={item.token_reward} />
        </div>
        <FailureNotice failure={failure} />
        <Button type="submit" variant="secondary" className="w-full" busy={busy === 'save'}>Guardar logro</Button>
      </form>
    </details>
  )
}

const REQUEST_STATUS = { pending: 'En votación', executed: 'Aplicado', rejected: 'Rechazado', cancelled: 'Cancelado' }
const loadRequests = async () => {
  const requests = await must(db.from('admin_change_requests').select('*, admin_change_votes(admin_id, decision, comment)').order('created_at', { ascending: false }).limit(30))
  const ids = [...new Set(requests.flatMap((row) => [row.requested_by, row.target_id, ...row.admin_change_votes.map((vote) => vote.admin_id)]).filter((id) => id !== null))]
  const people = ids.length ? await must(db.from('profiles').select('id, full_name').in('id', ids)) : []
  return { requests, names: new Map(people.map((row) => [row.id, row.full_name ?? 'Sin nombre'])) }
}
function Consensus() {
  const requests = useData('requests', loadRequests)
  return <Load from={requests}>{({ requests: rows, names }) => (rows.length ? <>{rows.map((row) => <Request key={row.id} request={row} names={names} reload={requests.reload} />)}</> : <Empty>No hay cambios propuestos.</Empty>)}</Load>
}
function Request({ request: r, names, reload }: { request: Awaited<ReturnType<typeof loadRequests>>['requests'][number]; names: Map<string, string>; reload: () => Promise<void> }) {
  const { user } = useAuth()
  const { refresh } = useLive()
  const { busy, failure, run } = useAction()
  const [pin, setPin] = useState('')
  const expired = r.status === 'pending' && new Date(r.expires_at) < new Date()
  const canVote = r.status === 'pending' && !expired && !r.admin_change_votes.some((vote) => vote.admin_id === user!.id)
  const vote = (decision: string) => run(decision, async () => {
    const result = await must(db.rpc('admin_vote', { p_request: r.id, p_decision: decision, p_pin: pin }))
    setPin('')
    if (result === 'wrong_pin') throw new AuthFailure('PIN incorrecto.', 'wrong_pin')
    await Promise.all([reload(), refresh()])
  })
  return (
    <Card className="space-y-3">
      <div className="flex items-start justify-between gap-3"><h2 className="text-xl leading-tight">{label(ACTIONS, r.action_type)}{r.target_id && `: ${names.get(r.target_id) ?? 'cuenta eliminada'}`}</h2><Badge tone={r.status === 'executed' ? 'ok' : r.status === 'pending' && !expired ? 'warn' : 'muted'}>{expired ? 'Vencido' : label(REQUEST_STATUS, r.status)}</Badge></div>
      {r.action_type === 'UPDATE_SETTINGS' && <dl className="rounded-xl bg-raised p-3 text-sm">{Object.entries(r.payload as Record<string, unknown>).map(([key, value]) => <div key={key} className="flex justify-between gap-3"><dt className="text-muted">{label(SETTING_LABELS, key)}</dt><dd className="max-w-[60%] text-right font-medium break-words">{typeof value === 'boolean' ? (value ? 'Sí' : 'No') : String(value)}</dd></div>)}</dl>}
      <p>{r.reason}</p>
      <p className="text-sm text-muted">Propuesto por {names.get(r.requested_by) ?? 'un administrador'}, {timeAgo(r.created_at)}. Votos: {r.admin_change_votes.map((item) => `${names.get(item.admin_id) ?? 'Admin'} ${item.decision === 'approve' ? 'aprueba' : 'rechaza'}`).join(', ') || 'ninguno'} ({r.current_approvals} de {r.required_approvals}).</p>
      {canVote && <>
        <Field label="Tu PIN para votar" {...pinInput} value={pin} onChange={(event) => setPin(event.target.value.replace(/\D/g, ''))} />
        <div className="grid grid-cols-2 gap-3">
          <Button variant="secondary" disabled={pin.length !== 6 || !!busy} busy={busy === 'reject'} onClick={() => vote('reject')}>Rechazar</Button>
          <Button disabled={pin.length !== 6 || !!busy} busy={busy === 'approve'} onClick={() => vote('approve')}>Aprobar</Button>
        </div>
      </>}
      {r.status === 'pending' && r.requested_by === user!.id && <Button variant="quiet" busy={busy === 'cancel'} onClick={() => run('cancel', async () => { await must(db.rpc('admin_cancel_request', { p_request: r.id })); await reload() })}>Retirar propuesta</Button>}
      <FailureNotice failure={failure} />
    </Card>
  )
}

function Audit() {
  const [limit, setLimit] = useState(50)
  const logs = useData(`audit:${limit}`, async () => {
    const rows = await must(db.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(limit))
    const ids = [...new Set(rows.map((row) => row.actor_id).filter((id) => id !== null))]
    const people = ids.length ? await must(db.from('profiles').select('id, full_name').in('id', ids)) : []
    return { rows, names: new Map(people.map((row) => [row.id, row.full_name])) }
  })
  return (
    <Load from={logs}>
      {({ rows, names }) => (
        <>
          <ul className="divide-y divide-line">
            {rows.map((row) => (
              <li key={row.id} className="py-3">
                <details>
                  <summary className="cursor-pointer"><strong className="break-words">{row.action}</strong><span className="block text-sm text-muted">{row.actor_id ? (names.get(row.actor_id) ?? 'Cuenta eliminada') : 'Sistema'}, {new Date(row.created_at).toLocaleString('es')}{row.ip_address ? `, ${row.ip_address}` : ''}</span></summary>
                  <pre className="mt-2 overflow-x-auto rounded-xl bg-raised p-3 text-xs">{JSON.stringify({ tabla: row.entity_table, id: row.entity_id, antes: row.old_data, después: row.new_data }, null, 2)}</pre>
                </details>
              </li>
            ))}
          </ul>
          {rows.length === limit && <Button variant="secondary" className="w-full" onClick={() => setLimit(limit + 50)}>Ver más</Button>}
        </>
      )}
    </Load>
  )
}
