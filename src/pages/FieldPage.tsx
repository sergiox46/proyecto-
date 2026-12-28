import { AnimatePresence } from 'framer-motion'
import { BadgeCheck, MessageCircle } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Banners } from '../components/Banners'
import { Card, Load, Page, Section, Select } from '../components/blocks'
import { FieldPhoto, SocialLinks } from '../components/FieldCard'
import { Sheet } from '../components/Sheet'
import { useGuard } from '../components/VerifiedGate'
import { Button, FailureNotice, Field } from '../components/ui'
import { must, useAction, useData } from '../lib/data'
import { addDays, formatDay, fromMinutes, hhmm, label, minutes, money, photosOf, platformNow, SPORTS, startSlots, SURFACES, weekday, WEEKDAYS } from '../lib/domain'
import { db, type Row } from '../lib/supabase'
import { useLive } from '../live/LiveProvider'

export function FieldPage() {
  const { id = '' } = useParams()
  const { search } = useLocation()
  const navigate = useNavigate()
  const guard = useGuard()
  const { features } = useLive()
  const { busy, failure, run } = useAction()
  const [redeemed, setRedeemed] = useState<string | null>(null)
  const page = useData(`field:${id}`, async () => {
    const [field, hours, rewards, balances] = await Promise.all([
      must(db.from('fields').select('*').eq('id', id).single()),
      must(db.from('field_hours').select('*').eq('field_id', id).order('weekday')),
      must(db.from('field_rewards').select('*').eq('field_id', id).eq('active', true).order('token_cost')),
      must(db.rpc('my_token_balances')),
    ])
    const tokens = balances.filter((row) => row.field_id === null || row.field_id === id).reduce((sum, row) => sum + row.balance, 0)
    return { field, hours, rewards, tokens }
  })

  return (
    <Load from={page}>
      {({ field, hours, rewards, tokens }) => (
        <Page title={field.name} back>
          <div className="-mx-5 flex snap-x snap-mandatory gap-3 overflow-x-auto px-5">
            {(photosOf(field.photos_json).length ? photosOf(field.photos_json) : [undefined]).map((url, index) => (
              <FieldPhoto key={url ?? index} url={url} className="h-56 w-full shrink-0 snap-center rounded-2xl" />
            ))}
          </div>
          <div className="space-y-2">
            {field.status === 'active' && (
              <p className="flex items-center gap-1.5 font-semibold text-ok">
                <BadgeCheck aria-hidden className="size-5" /> Cancha verificada
              </p>
            )}
            <p>
              {field.location}, {field.city}
            </p>
            <p className="text-muted">
              {label(SPORTS, field.sport)}, {label(SURFACES, field.surface_type).toLowerCase()}
            </p>
            {field.description && <p>{field.description}</p>}
          </div>
          <SocialLinks links={field.social_links_json} />
          <p><strong className="score text-6xl">{money(field.price_per_hour)}</strong> <span className="text-muted">por hora</span></p>
          <Booker key={search} field={field} hours={hours} />
          <Button
            variant="secondary"
            className="w-full"
            busy={busy === 'chat'}
            onClick={() => run('chat', async () => navigate(`/chats/${await must(db.rpc('open_field_chat', { p_field: id }))}`))}
          >
            <MessageCircle aria-hidden className="size-5" /> Escribir al anfitrión
          </Button>
          <FailureNotice failure={failure} />
          <Banners placement="field" fieldId={id} />
          {features?.tokens_enabled && field.tokens_enabled && rewards.length > 0 && (
            <Section title="Canjea tus fichas">
              <p className="text-muted">
                Tienes {tokens} fichas para usar aquí. Cada partido suma {field.tokens_per_match}.
              </p>
              <ul className="divide-y divide-line rounded-2xl border border-line bg-surface px-4">
                {rewards.map((reward) => (
                  <li key={reward.id} className="flex min-h-16 items-center gap-3">
                    <span className="flex-1">
                      <span className="block font-medium">{reward.name}</span>
                      <span className="text-sm text-muted">{reward.token_cost} fichas</span>
                    </span>
                    <Button
                      variant="secondary"
                      disabled={tokens < reward.token_cost || !!busy}
                      busy={busy === reward.id}
                      onClick={() =>
                        guard('canjear fichas', () =>
                          void run(reward.id, async () => {
                            setRedeemed(await must(db.rpc('redeem_reward', { p_reward: reward.id })))
                            await page.reload()
                          }),
                        )
                      }
                    >
                      Canjear
                    </Button>
                  </li>
                ))}
              </ul>
            </Section>
          )}
          <Section title="Horario">
            <dl className="space-y-1">
              {WEEKDAYS.map((day, index) => {
                const open = hours.find((row) => row.weekday === index)
                return (
                  <div key={day} className="flex justify-between tabular-nums">
                    <dt className="text-muted">{day}</dt>
                    <dd>{open ? `${hhmm(open.open_time)} a ${hhmm(open.close_time)}` : 'Cerrado'}</dd>
                  </div>
                )
              })}
            </dl>
          </Section>
          <AnimatePresence>
            {redeemed && (
              <Sheet title="Canje listo" onClose={() => setRedeemed(null)}>
                <p>Muestra este código en la cancha:</p>
                <p className="rounded-2xl bg-raised py-5 text-center font-display text-5xl font-semibold tracking-widest">{redeemed}</p>
                <p className="text-sm text-muted">También queda guardado en tu perfil.</p>
              </Sheet>
            )}
          </AnimatePresence>
        </Page>
      )}
    </Load>
  )
}

const DURATIONS = [60, 90, 120, 180, 240]

function Booker({ field, hours }: { field: Row<'fields'>; hours: Row<'field_hours'>[] }) {
  const { settings } = useLive()
  const guard = useGuard()
  const navigate = useNavigate()
  const now = platformNow(settings?.timezone ?? 'America/Guayaquil')
  // Flash enlaza con el día, la duración y la hora ya elegidos.
  const [params] = useSearchParams()
  const [wanted, setWanted] = useState(params.get('hora'))
  const [taken, setTaken] = useState(false)
  const [day, setDay] = useState(() => {
    const asked = params.get('dia') ?? ''
    return asked >= now.day && asked <= addDays(now.day, 20) ? asked : now.day
  })
  const [duration, setDuration] = useState(() => DURATIONS.find((value) => value === Number(params.get('min'))) ?? 60)
  const [start, setStart] = useState<number | null>(null)
  const [team, setTeam] = useState('')
  const [coupon, setCoupon] = useState('')
  const [accepted, setAccepted] = useState(false)
  const { busy, failure, run, setFailure } = useAction()
  const slots = useData(`busy:${field.id}:${day}`, () => must(db.rpc('field_busy_slots', { p_field: field.id, p_date: day })))
  const extras = useData('booking-extras', async () => {
    const [memberships, coupons] = await Promise.all([
      must(db.from('team_members').select('teams(id, name)').eq('user_id', (await db.auth.getSession()).data.session!.user.id)),
      must(db.from('coupons').select('*').eq('status', 'available').gt('expires_at', new Date().toISOString())),
    ])
    return { teams: memberships.map((row) => row.teams).filter((row) => row !== null), coupons }
  })

  const today = hours.find((row) => row.weekday === weekday(day))
  const free = startSlots(
    today ? { start: minutes(today.open_time), end: minutes(today.close_time) } : null,
    (slots.data ?? []).map((row) => ({ start: minutes(row.start_time), end: minutes(row.end_time) })),
    duration,
    day === now.day ? now.minute : 0,
  )
  useEffect(() => {
    if (!wanted || !slots.data) return
    setWanted(null)
    const slot = free.find((item) => item.free && fromMinutes(item.minute) === wanted)
    if (slot) guard('reservar una cancha', () => setStart(slot.minute))
    else setTaken(true)
  }, [wanted, slots.data])
  const total = (field.price_per_hour * duration) / 60
  const chosen = extras.data?.coupons.find((row) => row.code === coupon)
  const discount = chosen ? (field.price_per_hour * Math.min(duration / 60, chosen.max_hours) * chosen.discount_percent) / 100 : 0
  const percent = field.advance_percentage_override ?? settings?.default_advance_percentage ?? 0
  const advance = ((total - discount) * percent) / 100

  if (field.status !== 'active' || !field.accepting_bookings) return <Card>Esta cancha no está recibiendo reservas por ahora.</Card>
  return (
    <Section title="Reserva tu horario">
      <div role="group" aria-label="Día" className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1">
        {Array.from({ length: 21 }, (_, index) => addDays(now.day, index)).map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={day === option}
            onClick={() => {
              setDay(option)
              setStart(null)
            }}
            className={`min-h-14 w-20 shrink-0 rounded-xl border text-sm font-semibold ${day === option ? 'border-go bg-go/15 text-ok' : 'border-line bg-surface'}`}
          >
            {option === now.day ? 'Hoy' : formatDay(option)}
          </button>
        ))}
      </div>
      <Select
        label="Duración"
        value={duration}
        onChange={(event) => {
          setDuration(Number(event.target.value))
          setStart(null)
        }}
        options={DURATIONS.map((value) => ({ value: String(value), label: value === 60 ? '1 hora' : `${value / 60} horas`.replace('.', ',') }))}
      />
      {taken && <p role="status" className="font-medium text-amber-ink">Esa hora ya no está libre. Elige otra.</p>}
      <Load from={slots}>
        {() =>
          free.some((slot) => slot.free) ? (
            <div role="group" aria-label="Hora de inicio" className="grid grid-cols-4 gap-2 sm:grid-cols-6">
              {free.map(({ minute, free: open }) => (
                <button
                  key={minute}
                  type="button"
                  disabled={!open}
                  aria-label={open ? fromMinutes(minute) : `${fromMinutes(minute)}, ocupado`}
                  onClick={() => guard('reservar una cancha', () => setStart(minute))}
                  className="min-h-11 rounded-xl border border-line bg-surface font-semibold tabular-nums active:border-go active:text-ok disabled:bg-raised disabled:text-muted disabled:line-through"
                >
                  {fromMinutes(minute)}
                </button>
              ))}
            </div>
          ) : (
            <p className="text-muted">{today ? 'No quedan horarios para esa duración. Prueba otro día.' : 'La cancha cierra ese día.'}</p>
          )
        }
      </Load>
      <AnimatePresence>
        {start !== null && (
          <Sheet
            title="Confirma tu reserva"
            onClose={() => {
              setStart(null)
              setFailure(null)
            }}
          >
            <p>
              {field.name}, {formatDay(day, { weekday: 'long', day: 'numeric', month: 'long' })}, de {fromMinutes(start)} a {fromMinutes(start + duration)}.
            </p>
            {!!extras.data?.teams.length && (
              <Select label="¿Juegas con un equipo?" value={team} onChange={(event) => setTeam(event.target.value)} options={[{ value: '', label: 'Sin equipo' }, ...extras.data.teams.map((row) => ({ value: row.id, label: row.name }))]} />
            )}
            {field.accepts_coupons &&
              (extras.data?.coupons.length ? (
                <Select label="Cupón" value={coupon} onChange={(event) => setCoupon(event.target.value)} options={[{ value: '', label: 'No usar' }, ...extras.data.coupons.map((row) => ({ value: row.code, label: `${row.discount_percent}% en ${row.max_hours} h (${row.code})` }))]} />
              ) : (
                <Field label="Código de cupón (opcional)" value={coupon} onChange={(event) => setCoupon(event.target.value)} />
              ))}
            <dl className="space-y-1.5 rounded-2xl bg-raised p-4 tabular-nums">
              <div className="flex justify-between"><dt>Total</dt><dd>{money(total)}</dd></div>
              {discount > 0 && <div className="flex justify-between text-ok"><dt>Cupón</dt><dd>-{money(discount)}</dd></div>}
              <div className="flex items-end justify-between font-semibold"><dt>Anticipo ({percent}%)</dt><dd className="score text-4xl">{money(advance)}</dd></div>
              <div className="flex justify-between text-muted"><dt>Pagas en la cancha</dt><dd>{money(total - discount - advance)}</dd></div>
            </dl>
            <details className="rounded-2xl border border-line p-4 text-sm" open>
              <summary className="cursor-pointer font-semibold">Seguridad y responsabilidad</summary>
              <p className="mt-2 text-muted">{settings?.safety_policy}</p>
            </details>
            <label className="flex min-h-11 items-center gap-3">
              <input type="checkbox" checked={accepted} onChange={(event) => setAccepted(event.target.checked)} className="size-5 accent-go" />
              Leí y acepto estas condiciones
            </label>
            <FailureNotice failure={failure} />
            <Button
              className="w-full"
              disabled={!accepted}
              busy={busy === 'book'}
              onClick={async () => {
                const ok = await run('book', () =>
                  must(db.rpc('create_booking', { p_field: field.id, p_date: day, p_start: fromMinutes(start), p_end: fromMinutes(start + duration), p_team: team || undefined, p_coupon: coupon || undefined, p_accept_policy: true })),
                )
                if (ok) navigate('/reservas')
                else void slots.reload()
              }}
            >
              {advance > 0 ? 'Reservar y pagar anticipo' : 'Reservar'}
            </Button>
          </Sheet>
        )}
      </AnimatePresence>
    </Section>
  )
}
