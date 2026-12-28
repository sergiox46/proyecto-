import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../../auth/AuthProvider'
import { AuthFailure } from '../../auth/errors'
import { BannerManager } from '../../components/BannerManager'
import { Badge, Card, Chips, Empty, FilePick, Load, Page, Section, Select, Stat, TextArea, Toggle } from '../../components/blocks'
import { Button, FailureNotice, Field } from '../../components/ui'
import { must, useAction, useData } from '../../lib/data'
import { addDays, BOOKING_STATUS, formatDay, hhmm, label, LINKS, linksOf, minutes, money, options, photosOf, platformNow, SPORTS, SURFACES, weekday, WEEKDAYS } from '../../lib/domain'
import { upload, useSignedUrl } from '../../lib/media'
import { db, type Row, type Tables } from '../../lib/supabase'
import { useLive } from '../../live/LiveProvider'
import { FieldForm, PhotoEditor } from './FieldForm'

const VIEWS = { agenda: 'Agenda', field: 'Mi cancha', rewards: 'Fichas y chatbot', tournaments: 'Torneos', plan: 'Plan y banners' }

export function Host() {
  const { user, profile } = useAuth()
  const [view, setView] = useState<keyof typeof VIEWS>('agenda')
  const [chosen, setChosen] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const fields = useData('host-fields', async () => {
    const staff = await must(db.from('field_staff').select('field_id').eq('user_id', user!.id))
    return must(db.from('fields').select('*, field_verifications(rejection_reason)').or(`owner_id.eq.${user!.id}${staff.length ? `,id.in.(${staff.map((row) => row.field_id).join(',')})` : ''}`).order('created_at'))
  })
  return (
    <Load from={fields}>
      {(list) => {
        const own = list.filter((row) => row.owner_id === user!.id)
        const field = list.find((row) => row.id === chosen) ?? list[0]
        if (!field || adding) {
          return (
            <Page title="Publica tu cancha" back>
              {own.length >= (profile?.max_fields ?? 1) ? <MultiFieldNotice /> : <FieldForm onDone={async () => { await fields.reload(); setAdding(false); setView('field') }} />}
              {adding && <Button variant="quiet" className="w-full" onClick={() => setAdding(false)}>Volver al panel</Button>}
            </Page>
          )
        }
        const owner = field.owner_id === user!.id
        return (
          <Page title="Panel de anfitrión" back>
            {list.length > 1 && <Select label="Cancha" value={field.id} onChange={(event) => setChosen(event.target.value)} options={list.map((row) => ({ value: row.id, label: row.name }))} />}
            <StatusNotice field={field} owner={owner} reload={fields.reload} />
            <Chips label="Sección" value={view} onChange={setView} items={VIEWS} />
            <div key={field.id} className="space-y-6">
              {view === 'agenda' && <Agenda field={field} />}
              {view === 'field' && <FieldSettings field={field} owner={owner} reload={fields.reload} />}
              {view === 'rewards' && <Rewards field={field} reload={fields.reload} />}
              {view === 'tournaments' && <Tournaments field={field} owner={owner} />}
              {view === 'plan' && (owner ? <Plan field={field} onAdd={() => setAdding(true)} /> : <Empty>Solo el anfitrión titular gestiona el plan.</Empty>)}
            </div>
          </Page>
        )
      }}
    </Load>
  )
}

function MultiFieldNotice() {
  const navigate = useNavigate()
  const { busy, failure, run } = useAction()
  return (
    <Card className="space-y-4">
      <p><strong className="block text-lg">Tu cuenta ya tiene su cancha</strong>Cada cuenta de anfitrión administra una cancha. Si tienes más, el equipo de CanchaYa te arma un plan.</p>
      <FailureNotice failure={failure} />
      <Button className="w-full" busy={busy === 'chat'} onClick={() => run('chat', async () => navigate(`/chats/${await must(db.rpc('open_support_chat', { p_first_message: 'Hola, quiero negociar un plan multi-cancha.' }))}`))}>Negociar plan multi-cancha</Button>
    </Card>
  )
}

type HostField = Row<'fields'> & { field_verifications: { rejection_reason: string | null } | null }
function StatusNotice({ field, owner, reload }: { field: HostField; owner: boolean; reload: () => Promise<void> }) {
  const { user } = useAuth()
  const { busy, failure, run } = useAction()
  const [path, setPath] = useState<string | null>(null)
  if (field.status === 'active') return null
  return (
    <Card className="space-y-3 border-2 border-amber">
      <strong className="block text-lg">{{ pending_verification: 'Estamos verificando tu cancha', rejected: 'Tu cancha necesita correcciones', suspended: 'Tu cancha está suspendida' }[field.status]}</strong>
      <p>{field.status === 'pending_verification' ? 'Un administrador revisará las fotos, la ubicación y el documento. Hasta entonces no aparece en la app ni puede recibir pagos.' : field.field_verifications?.rejection_reason}</p>
      {field.status === 'rejected' && owner && (
        <form className="space-y-3" onSubmit={(event) => {
          event.preventDefault()
          const url = String(new FormData(event.currentTarget).get('evidence'))
          void run('send', async () => {
            if (!path) throw new AuthFailure('Sube el documento corregido.', 'missing')
            await must(db.rpc('resubmit_field', { p_field: field.id, p_evidence_url: url, p_document_path: path }))
            await reload()
          })
        }}>
          <Field label="Enlace que demuestre que existe" name="evidence" type="url" pattern="https://.*" placeholder="https://" required />
          <FilePick label={path ? 'Documento listo, cambiar' : 'Subir documento'} accept="image/jpeg,image/png,image/webp,application/pdf" busy={busy === 'doc'} onFiles={([file]) => run('doc', async () => setPath(await upload('field-docs', user!.id, file)))} />
          <FailureNotice failure={failure} />
          <Button type="submit" className="w-full" busy={busy === 'send'}>Enviar otra vez a revisión</Button>
        </form>
      )}
    </Card>
  )
}

const HOUR = 52 // píxeles por hora en la agenda
function Agenda({ field }: { field: HostField }) {
  const { settings, notifications } = useLive()
  const today = platformNow(settings?.timezone ?? 'America/Guayaquil').day
  const [day, setDay] = useState(today)
  const [open, setOpen] = useState<string | null>(null)
  const week = addDays(day, -((weekday(day) + 6) % 7)) // lunes
  const days = Array.from({ length: 7 }, (_, index) => addDays(week, index))
  const data = useData(`agenda:${field.id}:${week}:${notifications[0]?.id}`, async () => {
    const [bookings, pending, hours, metrics] = await Promise.all([
      must(db.from('bookings').select('*').eq('field_id', field.id).neq('status', 'cancelled').gte('booking_date', week).lte('booking_date', days[6]).order('start_time')),
      must(db.from('bookings').select('*').eq('field_id', field.id).eq('status', 'pending_advance').not('payment_proof_url', 'is', null).order('booking_date')),
      must(db.from('field_hours').select('*').eq('field_id', field.id)),
      must(db.rpc('field_metrics', { p_field: field.id })),
    ])
    const ids = [...new Set([...bookings, ...pending].map((row) => row.player_id))].filter((id) => id !== null)
    const cards = ids.length ? await must(db.from('player_cards').select('id, full_name, username').in('id', ids)) : []
    return { bookings, pending, hours, metrics: metrics as unknown as { month_bookings: number; month_total: number; month_advances: number }, people: new Map(cards.map((row) => [row.id, row.full_name ?? row.username])) }
  })
  return (
    <>
      <Load from={data}>
        {({ bookings, pending, hours, metrics, people }) => {
          const nameOf = (id: string | null) => (id && people.get(id)) || 'Jugador'
          const list = bookings.filter((row) => row.booking_date === day)
          const schedule = hours.find((row) => row.weekday === weekday(day))
          const from = Math.floor(Math.min(schedule ? minutes(schedule.open_time) : 480, ...list.map((row) => minutes(row.start_time))) / 60)
          const to = Math.ceil(Math.max(schedule ? minutes(schedule.close_time) : 1320, ...list.map((row) => minutes(row.end_time))) / 60)
          const selected = [...bookings, ...pending].find((row) => row.id === open)
          return (
            <>
              {pending.length > 0 && <Section title={`Comprobantes por revisar (${pending.length})`}>{pending.map((row) => <BookingReview key={row.id} booking={row} name={nameOf(row.player_id)} reload={data.reload} />)}</Section>}
              <Section title={formatDay(day, { month: 'long', year: 'numeric' })} action={<span className="flex gap-2"><Button variant="secondary" aria-label="Semana anterior" onClick={() => setDay(addDays(day, -7))}>‹</Button><Button variant="secondary" aria-label="Semana siguiente" onClick={() => setDay(addDays(day, 7))}>›</Button></span>}>
                <div role="group" aria-label="Día" className="grid grid-cols-7 gap-1.5">
                  {days.map((option) => {
                    const count = bookings.filter((row) => row.booking_date === option).length
                    return (
                      <button key={option} type="button" aria-pressed={option === day} aria-label={`${formatDay(option, { weekday: 'long', day: 'numeric', month: 'long' })}, ${count} reservas`} onClick={() => setDay(option)}
                        className={`flex min-h-16 flex-col items-center justify-center rounded-xl border text-sm ${option === day ? 'border-go bg-go/15 text-ok' : option === today ? 'border-go bg-surface' : 'border-line bg-surface'}`}>
                        {formatDay(option, { weekday: 'narrow' })}<strong className="text-lg leading-tight tabular-nums">{Number(option.slice(8))}</strong>
                        <span className={`size-1.5 rounded-full ${count ? 'bg-amber' : ''}`} />
                      </button>
                    )
                  })}
                </div>
                {!schedule && <p className="text-muted">Cerrado este día.</p>}
                <div className="relative rounded-2xl border border-line bg-surface" style={{ height: (to - from) * HOUR + 16 }}>
                  {Array.from({ length: to - from + 1 }, (_, index) => <div key={index} aria-hidden className="absolute inset-x-0 border-t border-line first:border-0" style={{ top: index * HOUR + 8 }}><span className="absolute -top-2.5 left-2 bg-surface pr-1 text-xs text-muted tabular-nums">{String(from + index).padStart(2, '0')}:00</span></div>)}
                  {list.map((row) => (
                    <button key={row.id} type="button" onClick={() => setOpen(row.id)} style={{ top: ((minutes(row.start_time) - from * 60) / 60) * HOUR + 9, height: ((minutes(row.end_time) - minutes(row.start_time)) / 60) * HOUR - 2 }}
                      className={`absolute right-2 left-16 overflow-hidden rounded-lg px-3 py-1 text-left text-sm leading-tight ${row.status === 'pending_advance' ? 'border-2 border-dashed border-amber bg-bg' : 'bg-turf text-chalk'}`}>
                      <strong className="block truncate">{nameOf(row.player_id)}</strong>{hhmm(row.start_time)} a {hhmm(row.end_time)}, {label(BOOKING_STATUS, row.status).toLowerCase()}
                    </button>
                  ))}
                </div>
                {selected && !pending.includes(selected) && <BookingReview booking={selected} name={nameOf(selected.player_id)} reload={data.reload} />}
              </Section>
              <Section title="Este mes"><dl className="grid grid-cols-3 gap-2"><Stat label="Reservas" value={metrics.month_bookings} /><Stat label="Anticipos" value={money(metrics.month_advances)} /><Stat label="Total" value={money(metrics.month_total)} /></dl></Section>
            </>
          )
        }}
      </Load>
    </>
  )
}

function BookingReview({ booking: b, name, reload }: { booking: Row<'bookings'>; name: string; reload: () => Promise<void> }) {
  const navigate = useNavigate()
  const { busy, failure, run } = useAction()
  const proof = useSignedUrl('payment-proofs', b.payment_proof_url)
  const [reason, setReason] = useState<string | null>(null)
  const act = (key: string, action: () => PromiseLike<{ data: unknown; error: unknown }>) => run(key, async () => { await must(action()); setReason(null); await reload() })
  const reviewing = b.status === 'pending_advance' && b.payment_proof_url
  return (
    <Card className="space-y-3">
      <div className="flex justify-between gap-3"><strong className="text-lg">{name}</strong><Badge tone={b.status === 'pending_advance' ? 'warn' : 'ok'}>{label(BOOKING_STATUS, b.status)}</Badge></div>
      <p>{formatDay(b.booking_date)}, {hhmm(b.start_time)} a {hhmm(b.end_time)}. Total {money(b.total_price)}, anticipo {money(b.status === 'pending_advance' ? b.advance_due : b.advance_paid)}.{b.discount > 0 && ` Cupón: -${money(b.discount)}.`}</p>
      {proof && <a href={proof} target="_blank" rel="noopener noreferrer"><img src={proof} alt="Comprobante de pago" className="max-h-72 w-full rounded-xl bg-raised object-contain" /></a>}
      {reviewing && <p className="text-sm text-muted">Confirma en tu banco que el dinero llegó antes de aceptar.</p>}
      <FailureNotice failure={failure} />
      {reason === null ? (
        <>
          {reviewing && <div className="grid grid-cols-2 gap-3"><Button variant="secondary" onClick={() => setReason('')}>Rechazar</Button><Button busy={busy === 'ok'} onClick={() => act('ok', () => db.rpc('review_payment_proof', { p_booking: b.id, p_accept: true }))}>Aceptar pago</Button></div>}
          <div className="flex gap-2">
            {b.player_id && <Button variant="quiet" busy={busy === 'chat'} onClick={() => run('chat', async () => navigate(`/chats/${await must(db.rpc('open_field_chat', { p_field: b.field_id, p_player: b.player_id ?? undefined }))}`))}>Escribir</Button>}
            {!reviewing && ['pending_advance', 'confirmed'].includes(b.status) && <Button variant="quiet" onClick={() => setReason('')}>Cancelar reserva</Button>}
          </div>
        </>
      ) : (
        <>
          <Field label="Motivo" value={reason} maxLength={300} onChange={(event) => setReason(event.target.value)} />
          <div className="grid grid-cols-2 gap-3">
            <Button variant="secondary" onClick={() => setReason(null)}>Volver</Button>
            <Button disabled={reason.trim().length < 3} busy={busy === 'no'} onClick={() => act('no', () => reviewing ? db.rpc('review_payment_proof', { p_booking: b.id, p_accept: false, p_reason: reason }) : db.rpc('cancel_booking', { p_booking: b.id, p_reason: reason }))}>{reviewing ? 'Rechazar pago' : 'Cancelar reserva'}</Button>
          </div>
        </>
      )}
    </Card>
  )
}

function useFieldUpdate(field: HostField, reload: () => Promise<void>) {
  const action = useAction()
  const [saved, setSaved] = useState(false)
  const update = (changes: Tables['fields']['Update']) => action.run('save', async () => { setSaved(false); await must(db.from('fields').update(changes).eq('id', field.id)); await reload(); setSaved(true) })
  return { ...action, saved, update }
}
const Saved = ({ on }: { on: boolean }) => <p role="status" className="font-medium text-ok empty:hidden">{on && 'Cambios guardados.'}</p>

function FieldSettings({ field, owner, reload }: { field: HostField; owner: boolean; reload: () => Promise<void> }) {
  const { settings } = useLive()
  const { busy, failure, saved, update } = useFieldUpdate(field, reload)
  const links = Object.fromEntries(linksOf(field.social_links_json))
  return (
    <>
      <Link to={`/cancha/${field.id}`} className="inline-block py-1 font-semibold underline underline-offset-4">Ver cómo la ven los jugadores</Link>
      <Card className="space-y-2">
        <Toggle label="Recibir reservas" checked={field.accepting_bookings} onChange={(on) => void update({ accepting_bookings: on })} />
        <Toggle label="Aceptar cupones de cancha gratis" hint="El descuento lo asume tu cancha" checked={field.accepts_coupons} onChange={(on) => void update({ accepts_coupons: on })} />
      </Card>
      <PhotoEditor photos={photosOf(field.photos_json)} onChange={(photos) => update({ photos_json: photos })} />
      <form className="space-y-4" onSubmit={(event) => {
        event.preventDefault()
        const form = new FormData(event.currentTarget)
        const text = (key: string) => String(form.get(key) ?? '').trim()
        void update({
          name: text('name'), description: text('description'), location: text('location'), city: text('city'), sport: text('sport'), surface_type: text('surface'), price_per_hour: Number(text('price')),
          advance_percentage_override: text('advance') === '' ? null : Number(text('advance')),
          social_links_json: Object.fromEntries(Object.keys(LINKS).map((key) => [key, text(`link_${key}`)]).filter(([, url]) => url)),
        })
      }}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Precio por hora (USD)" name="price" type="number" inputMode="decimal" step="0.01" min={0} required defaultValue={field.price_per_hour} />
          <Field label="Anticipo (%)" name="advance" type="number" inputMode="decimal" step="0.01" min={0} max={100} defaultValue={field.advance_percentage_override ?? ''} hint={`Vacío usa el de la plataforma: ${settings?.default_advance_percentage}%.`} />
          <Field label="Nombre" name="name" required minLength={3} maxLength={80} defaultValue={field.name} />
          <Field label="Ciudad" name="city" required defaultValue={field.city} />
          <Select label="Deporte" name="sport" defaultValue={field.sport} options={options(SPORTS)} />
          <Select label="Superficie" name="surface" defaultValue={field.surface_type} options={options(SURFACES)} />
        </div>
        <Field label="Dirección" name="location" required minLength={5} defaultValue={field.location} hint="Cambiar el nombre o la dirección envía la cancha otra vez a verificación." />
        <TextArea label="Descripción" name="description" maxLength={1000} defaultValue={field.description} />
        <details className="rounded-2xl border border-line p-4"><summary className="cursor-pointer font-semibold">Redes y enlaces</summary><div className="mt-3 space-y-3">{Object.entries(LINKS).map(([key, text]) => <Field key={key} label={text} name={`link_${key}`} type="url" pattern="https://.*" placeholder="https://" defaultValue={links[key] ?? ''} />)}</div></details>
        <FailureNotice failure={failure} />
        <Saved on={saved} />
        <Button type="submit" className="w-full" busy={busy === 'save'}>Guardar cambios</Button>
      </form>
      <Hours field={field} />
      {owner && <><PaymentInfo field={field} /><Staff field={field} /></>}
    </>
  )
}
function Hours({ field }: { field: HostField }) {
  const { busy, failure, run } = useAction()
  const [saved, setSaved] = useState(false)
  const hours = useData(`hours:${field.id}`, () => must(db.from('field_hours').select('*').eq('field_id', field.id)))
  return (
    <Section title="Horas disponibles">
      <Load from={hours}>
        {(rows) => (
          <form className="space-y-2" onSubmit={(event) => {
            event.preventDefault()
            const form = new FormData(event.currentTarget)
            void run('save', async () => {
              setSaved(false)
              const open = WEEKDAYS.map((_, day) => ({ field_id: field.id, weekday: day, open_time: String(form.get(`open${day}`) ?? ''), close_time: String(form.get(`close${day}`) ?? '') })).filter((row) => row.open_time && row.close_time)
              if (open.some((row) => row.close_time <= row.open_time)) throw new AuthFailure('La hora de cierre debe ser posterior a la de apertura.', 'hours')
              const closed = WEEKDAYS.map((_, day) => day).filter((day) => !open.some((row) => row.weekday === day))
              if (open.length) await must(db.from('field_hours').upsert(open))
              if (closed.length) await must(db.from('field_hours').delete().eq('field_id', field.id).in('weekday', closed))
              setSaved(true)
            })
          }}>
            {WEEKDAYS.map((name, day) => {
              const row = rows.find((item) => item.weekday === day)
              const input = 'min-h-11 min-w-0 rounded-xl border border-line bg-raised px-2 tabular-nums'
              return <div key={day} className="grid grid-cols-[6rem_1fr_1fr] items-center gap-2"><span>{name}</span><input type="time" step={1800} name={`open${day}`} aria-label={`${name}, apertura`} defaultValue={row ? hhmm(row.open_time) : ''} className={input} /><input type="time" step={1800} name={`close${day}`} aria-label={`${name}, cierre`} defaultValue={row ? hhmm(row.close_time) : ''} className={input} /></div>
            })}
            <p className="text-sm text-muted">Deja un día vacío para marcarlo como cerrado.</p>
            <FailureNotice failure={failure} /><Saved on={saved} />
            <Button type="submit" variant="secondary" className="w-full" busy={busy === 'save'}>Guardar horario</Button>
          </form>
        )}
      </Load>
    </Section>
  )
}
function PaymentInfo({ field }: { field: HostField }) {
  const { busy, failure, run } = useAction()
  const [saved, setSaved] = useState(false)
  const info = useData(`pay:${field.id}`, () => must(db.from('field_payment_info').select('instructions').eq('field_id', field.id).single()))
  return (
    <Section title="Datos para recibir el anticipo">
      <Load from={info}>{(row) => (
        <form className="space-y-3" onSubmit={(event) => { event.preventDefault(); const instructions = String(new FormData(event.currentTarget).get('info')); void run('save', async () => { setSaved(false); await must(db.from('field_payment_info').update({ instructions }).eq('field_id', field.id)); setSaved(true) }) }}>
          <TextArea label="Banco, cuenta y titular" name="info" required minLength={5} maxLength={1000} defaultValue={row.instructions} hint="Solo los ve quien ya reservó en tu cancha." />
          <FailureNotice failure={failure} /><Saved on={saved} />
          <Button type="submit" variant="secondary" className="w-full" busy={busy === 'save'}>Guardar datos de cobro</Button>
        </form>
      )}</Load>
    </Section>
  )
}
function Staff({ field }: { field: HostField }) {
  const { busy, failure, run } = useAction()
  const [username, setUsername] = useState('')
  const staff = useData(`staff:${field.id}`, async () => {
    const rows = await must(db.from('field_staff').select('user_id').eq('field_id', field.id))
    return rows.length ? must(db.from('player_cards').select('id, full_name, username').in('id', rows.map((row) => row.user_id))) : []
  })
  return (
    <Section title="Personal de apoyo">
      <p className="text-muted">Pueden ver la agenda, aceptar comprobantes y editar la cancha. No ven tus datos de cobro ni tu plan.</p>
      <Load from={staff}>{(rows) => <ul className="divide-y divide-line">{rows.map((row) => <li key={row.id} className="flex min-h-14 items-center justify-between gap-3">{row.full_name ?? `@${row.username}`}<Button variant="quiet" onClick={() => run('remove', async () => { await must(db.from('field_staff').delete().eq('field_id', field.id).eq('user_id', row.id!)); await staff.reload() })}>Quitar</Button></li>)}</ul>}</Load>
      <form className="flex items-end gap-2" onSubmit={(event) => { event.preventDefault(); void run('add', async () => { await must(db.rpc('add_field_staff', { p_field: field.id, p_username: username })); setUsername(''); await staff.reload() }) }}>
        <div className="flex-1"><Field label="@usuario de la persona" autoCapitalize="none" required value={username} onChange={(event) => setUsername(event.target.value)} /></div>
        <Button type="submit" variant="secondary" busy={busy === 'add'}>Agregar</Button>
      </form>
      <FailureNotice failure={failure} />
    </Section>
  )
}

const REWARD_KINDS = { drink: 'Bebida', gear: 'Equipamiento', discount: 'Descuento', other: 'Otro' }
function Rewards({ field, reload }: { field: HostField; reload: () => Promise<void> }) {
  const { profile, user } = useAuth()
  const { settings } = useLive()
  const { busy, failure, saved, update } = useFieldUpdate(field, reload)
  const list = useAction()
  const data = useData(`rewards:${field.id}`, async () => {
    const [rewards, pending] = await Promise.all([
      must(db.from('field_rewards').select('*').eq('field_id', field.id).order('token_cost')),
      must(db.from('reward_redemptions').select('*').eq('field_id', field.id).is('delivered_at', null).order('created_at')),
    ])
    return { rewards, pending }
  })
  const act = (key: string, action: () => PromiseLike<{ data: unknown; error: unknown }>) => list.run(key, async () => { await must(action()); await data.reload() })
  const hasBot = field.owner_id !== user!.id || profile?.chatbot_addon_active
  return (
    <>
      <Card className="space-y-3">
        <Toggle label="Dar fichas en mi cancha" checked={field.tokens_enabled} onChange={(on) => void update({ tokens_enabled: on })} />
        <form className="flex items-end gap-2" onSubmit={(event) => { event.preventDefault(); void update({ tokens_per_match: Number(new FormData(event.currentTarget).get('tokens')) }) }}>
          <div className="flex-1"><Field label="Fichas por partido" name="tokens" type="number" min={0} max={100} required defaultValue={field.tokens_per_match} /></div>
          <Button type="submit" variant="secondary" busy={busy === 'save'}>Guardar</Button>
        </form>
      </Card>
      <Load from={data}>
        {({ rewards, pending }) => (
          <>
            {pending.length > 0 && <Section title="Canjes por entregar"><ul className="divide-y divide-line">{pending.map((row) => <li key={row.id} className="flex min-h-14 items-center justify-between gap-3"><span>{row.reward_name}<strong className="block tracking-widest">{row.code}</strong></span><Button variant="secondary" busy={list.busy === row.id} onClick={() => act(row.id, () => db.rpc('deliver_redemption', { p_id: row.id }))}>Entregado</Button></li>)}</ul></Section>}
            <Section title="Recompensas">
              {rewards.map((row) => <Card key={row.id} className="space-y-2"><Toggle label={row.name} hint={`${row.token_cost} fichas, ${label(REWARD_KINDS, row.kind).toLowerCase()}`} checked={row.active} onChange={(active) => void act('toggle', () => db.from('field_rewards').update({ active }).eq('id', row.id))} /></Card>)}
              <form className="space-y-3" onSubmit={(event) => {
                event.preventDefault()
                const element = event.currentTarget
                const form = new FormData(element)
                void act('add', () => db.from('field_rewards').insert({ field_id: field.id, name: String(form.get('name')), kind: String(form.get('kind')), token_cost: Number(form.get('cost')) })).then((ok) => ok && element.reset())
              }}>
                <Field label="Nueva recompensa" name="name" required minLength={2} maxLength={60} />
                <div className="grid grid-cols-2 gap-3"><Select label="Tipo" name="kind" options={options(REWARD_KINDS)} /><Field label="Costo en fichas" name="cost" type="number" min={1} required /></div>
                <FailureNotice failure={list.failure} />
                <Button type="submit" variant="secondary" className="w-full" busy={list.busy === 'add'}>Agregar recompensa</Button>
              </form>
            </Section>
          </>
        )}
      </Load>
      <Section title="Chatbot de recordatorios">
        <p className="text-muted">Escribe por el chat de la app a tus clientes frecuentes que llevan días sin jugar.</p>
        {!hasBot && <p>Es un complemento de la membresía: {money(settings?.chatbot_addon_price_usd ?? 5)} adicionales. Pídelo en Plan y banners.</p>}
        <form className="space-y-3" onSubmit={(event) => { event.preventDefault(); const form = new FormData(event.currentTarget); void update({ chatbot_inactive_days: Number(form.get('days')), chatbot_message: String(form.get('message')) }) }}>
          <Toggle label="Enviar recordatorios" checked={field.chatbot_enabled} disabled={!hasBot} onChange={(on) => void update({ chatbot_enabled: on })} />
          <Field label="Días sin jugar" name="days" type="number" min={1} max={90} required defaultValue={field.chatbot_inactive_days} />
          <TextArea label="Mensaje" name="message" required minLength={5} maxLength={500} defaultValue={field.chatbot_message} hint="Usa {nombre}, {dias} y {cancha}." />
          <FailureNotice failure={failure} /><Saved on={saved} />
          <Button type="submit" variant="secondary" className="w-full" busy={busy === 'save'}>Guardar mensaje</Button>
        </form>
      </Section>
    </>
  )
}

function Tournaments({ field, owner }: { field: HostField; owner: boolean }) {
  const navigate = useNavigate()
  const { settings } = useLive()
  const { busy, failure, run } = useAction()
  const today = platformNow(settings?.timezone ?? 'America/Guayaquil').day
  const list = useData(`host-tournaments:${field.id}`, () => must(db.from('tournaments').select('id, name, status, start_date').eq('field_id', field.id).order('start_date', { ascending: false })))
  return (
    <>
      <Load from={list}>{(rows) => rows.length ? <ul className="divide-y divide-line rounded-2xl border border-line bg-surface px-4">{rows.map((row) => <li key={row.id}><Link to={`/torneo/${row.id}`} className="flex min-h-14 items-center justify-between gap-3"><strong>{row.name}</strong><span className="text-sm text-muted">{formatDay(row.start_date)}</span></Link></li>)}</ul> : <Empty>Aún no organizas torneos.</Empty>}</Load>
      {owner && field.status === 'active' && (
        <Section title="Crear torneo">
          <form className="space-y-3" onSubmit={(event) => {
            event.preventDefault()
            const form = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>
            void run('create', async () => navigate(`/torneo/${await must(db.rpc('create_tournament', { p: { ...form, field_id: field.id } }))}`))
          }}>
            <Field label="Nombre" name="name" required minLength={3} maxLength={80} />
            <div className="grid grid-cols-2 gap-3">
              <Select label="Deporte" name="sport" defaultValue={field.sport} options={options(SPORTS)} />
              <Select label="Formato" name="format" options={[{ value: 'league', label: 'Todos contra todos' }, { value: 'knockout', label: 'Eliminación directa' }]} />
              <Field label="Cupo de equipos" name="max_teams" type="number" min={2} max={32} required defaultValue={8} />
              <Field label="Inscripción (USD)" name="entry_fee" type="number" step="0.01" min={0} required defaultValue={0} />
              <Field label="Empieza" name="start_date" type="date" min={today} required />
              <Field label="Termina" name="end_date" type="date" min={today} required />
            </div>
            <Field label="Premio" name="prize" maxLength={200} />
            <TextArea label="Descripción" name="description" maxLength={1000} />
            <FailureNotice failure={failure} />
            <Button type="submit" className="w-full" busy={busy === 'create'}>Publicar torneo</Button>
          </form>
        </Section>
      )}
    </>
  )
}

function Plan({ field, onAdd }: { field: HostField; onAdd: () => void }) {
  const { user, profile, refreshProfile } = useAuth()
  const { settings } = useLive()
  const navigate = useNavigate()
  const { busy, failure, run } = useAction()
  const active = !!profile?.membership_active && !!profile.membership_expires_at && new Date(profile.membership_expires_at) > new Date()
  return (
    <>
      <div className="turf-stripes space-y-3 rounded-2xl p-5 text-chalk">
        <h2 className="text-3xl leading-none">{active ? 'Membresía activa' : 'Sin membresía'}</h2>
        <p>{active ? `Vence el ${new Date(profile!.membership_expires_at!).toLocaleDateString('es', { day: 'numeric', month: 'long', year: 'numeric' })}.` : `Por ${money(settings?.membership_price_usd ?? 20)} cada ${settings?.membership_duration_days ?? 30} días apareces en los primeros lugares y puedes ocultar la publicidad en tu perfil.`}</p>
        <Button busy={busy === 'chat'} onClick={() => run('chat', async () => navigate(`/chats/${await must(db.rpc('open_support_chat', { p_first_message: active ? 'Hola, quiero renovar mi membresía.' : 'Hola, quiero activar la membresía de mi cancha.' }))}`))}>{active ? 'Renovar' : 'Activar'} con CanchaYa</Button>
      </div>
      <FailureNotice failure={failure} />
      <Card><Toggle label="Ocultar publicidad externa en mi cancha" hint={active ? undefined : 'Disponible con membresía'} disabled={!active} checked={active && !!profile?.hide_external_banners} onChange={(on) => void run('hide', async () => { await must(db.from('profiles').update({ hide_external_banners: on }).eq('id', user!.id)); await refreshProfile() })} /></Card>
      {field.status === 'active' && <BannerManager />}
      <Button variant="secondary" className="w-full" onClick={onAdd}>Agregar otra cancha</Button>
    </>
  )
}
