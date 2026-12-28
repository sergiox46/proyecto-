import { motion } from 'framer-motion'
import { MapPin, SendHorizontal, Sparkles, TriangleAlert } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { Badge } from '../components/blocks'
import { FieldPhoto } from '../components/FieldCard'
import { Sheet } from '../components/Sheet'
import { Button, FailureNotice, inputClass } from '../components/ui'
import { useAction } from '../lib/data'
import { formatDay, km, label, money, platformNow, SPORTS, timeAgo } from '../lib/domain'
import { locate, savedPlace } from '../lib/place'
import { useLive } from '../live/LiveProvider'
import type { BookingReport, Draft, FlashCard, FlashField } from '../../supabase/functions/_shared/flash-data'
import type { Chat } from './chat'
import { ask, type Turn } from './client'

const IDEAS = {
  player: ['Fútbol hoy a las 7 pm', 'Canchas baratas con parqueo', '¿Cómo funciona el cupón 10+1?'],
  admin: ['Resumen de la semana', 'Canchas con poca actividad', 'Solicitudes pendientes', 'Anomalías en la auditoría'],
}
const INTRO = {
  player: 'Dime qué quieres jugar, qué día y a qué hora. Te muestro las canchas libres.',
  admin: 'Preparo resúmenes y busco señales para revisar. No aplico cambios: los críticos quedan en un borrador que tú envías a votación con tu PIN.',
}
export function FlashSheet({ mode, chat, setChat, onClose, onDraft, onVotes }: {
  mode: 'player' | 'admin'
  chat: Chat
  setChat: (chat: Chat) => void
  onClose: () => void
  onDraft?: (draft: Draft) => void
  onVotes?: () => void
}) {
  const { profile } = useAuth()
  const { settings, features } = useLive()
  const { busy, failure, run } = useAction()
  const [text, setText] = useState('')
  const last = useRef<HTMLParagraphElement>(null)
  // La última pregunta queda arriba, con su respuesta completa debajo.
  useEffect(() => void last.current?.scrollIntoView({ block: 'start' }), [chat.turns.length])

  async function send(question: string) {
    if (!question.trim() || busy || !settings || !features) return
    const turns: Turn[] = [...chat.turns, { role: 'user', text: question.trim() }]
    setText('')
    setChat({ ...chat, turns })
    const ok = await run('ask', async () => {
      // "Cerca de mí" necesita la ubicación. Si no la comparte, la búsqueda sigue sin distancias.
      if (mode === 'player' && /cerca/i.test(question) && !savedPlace()) await locate().catch(() => {})
      const { basic, ...answer } = await ask(mode, turns, {
        today: platformNow(settings.timezone).day,
        played: profile?.matches_played ?? 0,
        rules: { ...features, advance: settings.default_advance_percentage, hold_minutes: settings.booking_hold_minutes },
      })
      setChat({ basic, turns: [...turns, { role: 'assistant', ...answer }] })
    })
    if (!ok) {
      setChat({ ...chat, turns: chat.turns })
      setText(question)
    }
  }

  return (
    <Sheet title="Flash" onClose={onClose}>
      <div role="log" aria-label="Conversación con Flash" className="space-y-4">
        <p className="flex gap-3 text-muted">
          <Sparkles aria-hidden className="mt-0.5 size-5 shrink-0 text-amber-ink" />
          {INTRO[mode]}
        </p>
        {chat.turns.map((turn, index) =>
          turn.role === 'user' ? (
            <p key={index} ref={index >= chat.turns.length - 2 ? last : undefined} className="ml-auto scroll-mt-4 w-fit max-w-[85%] rounded-2xl rounded-br-md bg-go/15 px-4 py-2.5 break-words">{turn.text}</p>
          ) : (
            <motion.div key={index} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-3">
              <p className="whitespace-pre-line">{turn.text}</p>
              {turn.cards?.map((card) => <CardView key={card.type} card={card} onClose={onClose} onDraft={onDraft} onVotes={onVotes} />)}
            </motion.div>
          ),
        )}
        {busy && (
          <p role="status" className="flex items-center gap-1.5 py-1">
            <span className="sr-only">Flash está buscando</span>
            {[0, 1, 2].map((n) => <motion.span key={n} aria-hidden className="size-2 rounded-full bg-amber" animate={{ opacity: [0.25, 1, 0.25] }} transition={{ repeat: Infinity, duration: 0.9, delay: n * 0.15 }} />)}
          </p>
        )}
        <FailureNotice failure={failure} />
      </div>
      <div className="sticky bottom-0 -mx-5 -mb-4 space-y-3 border-t border-line bg-surface px-5 pt-3 pb-4">
        {!chat.turns.length && (
          <div className="flex flex-wrap gap-2">
            {IDEAS[mode].map((idea) => <button key={idea} type="button" onClick={() => void send(idea)} className="min-h-11 rounded-xl border border-line bg-raised px-3.5 text-left text-sm font-medium">{idea}</button>)}
          </div>
        )}
        <form className="flex gap-2" onSubmit={(event) => { event.preventDefault(); void send(text) }}>
          <input aria-label="Pregúntale a Flash" placeholder="Pregúntale a Flash" autoComplete="off" enterKeyHint="send" maxLength={600} value={text} onChange={(event) => setText(event.target.value)} className={inputClass} />
          <Button variant="amber" type="submit" aria-label="Enviar pregunta" disabled={!text.trim() || !!busy} className="w-14 shrink-0 px-0!"><SendHorizontal aria-hidden className="size-5" /></Button>
        </form>
        {chat.basic && <p className="text-sm text-muted">Modo básico: la IA no está conectada, así que solo entiendo preguntas sencillas.</p>}
      </div>
    </Sheet>
  )
}

type CardProps = { onClose: () => void; onDraft?: (draft: Draft) => void; onVotes?: () => void }
function CardView({ card, onClose, onDraft, onVotes }: CardProps & { card: FlashCard }) {
  if (card.type === 'fields') return <ul className="space-y-2.5">{card.items.map((field) => <FieldRow key={field.id} field={field} time={card.time} onClose={onClose} />)}</ul>
  if (card.type === 'report') return <Report report={card.report} focus={card.focus} />
  if (card.type === 'anomalies')
    return (
      <ul className="divide-y divide-line rounded-2xl border border-line px-4">
        {card.items.map((item) => (
          <li key={`${item.kind}${item.detail}`} className="flex gap-3 py-3">
            <TriangleAlert aria-hidden className={`mt-0.5 size-5 shrink-0 ${item.severity === 'high' ? 'text-danger' : 'text-amber-ink'}`} />
            <p className="min-w-0"><strong className="block">{item.title}</strong><span className="break-words">{item.detail}</span><span className="block text-sm text-muted">{item.severity === 'high' ? 'Revísalo pronto' : 'Para vigilar'}, {timeAgo(item.last_at)}</span></p>
          </li>
        ))}
      </ul>
    )
  if (card.type === 'changes')
    return card.items.length ? (
      <div className="space-y-2.5">
        <ul className="divide-y divide-line rounded-2xl border border-line px-4">
          {card.items.map((item) => (
            <li key={item.id} className="flex items-center gap-4 py-3">
              <p className="min-w-0 flex-1"><strong className="block">{ACTION[item.action_type] ?? item.action_type}{item.target_name && `: ${item.target_name}`}</strong><span className="block break-words">{item.reason}</span><span className="text-sm text-muted">{item.requested_by_name}{item.i_voted ? ', ya votaste' : ', falta tu voto'}</span></p>
              <span className="score text-3xl">{item.approvals}<span className="text-lg text-muted">/{item.required}</span></span>
            </li>
          ))}
        </ul>
        {onVotes && <Button variant="secondary" className="w-full" onClick={onVotes}>Ir a votar</Button>}
      </div>
    ) : null
  return <DraftView draft={card.draft} onDraft={onDraft} />
}

function FieldRow({ field, time, onClose }: { field: FlashField; time: string | null; onClose: () => void }) {
  const to = (at?: string) => `/cancha/${field.id}?dia=${field.day}&min=${field.minutes}${at ? `&hora=${at}` : ''}`
  return (
    <li className="overflow-hidden rounded-2xl border border-line bg-raised">
      <Link to={to()} onClick={onClose} className="flex items-stretch gap-3">
        <FieldPhoto url={field.photo ?? undefined} className="w-20 shrink-0" />
        <span className="min-w-0 flex-1 py-3">
          <strong className="block font-display text-xl leading-tight font-semibold">{field.name}</strong>
          <span className="flex items-center gap-1 text-sm text-muted"><MapPin aria-hidden className="size-3.5 shrink-0" /><span className="truncate">{field.distance_km != null ? km(field.distance_km) : field.city}, {label(SPORTS, field.sport).toLowerCase()}</span></span>
        </span>
        <span className="py-3 pr-3 text-right"><span className="score block text-3xl">{money(field.price_per_hour)}</span><span className="text-xs text-muted">por hora</span></span>
      </Link>
      <div className="flex items-center gap-2 overflow-x-auto border-t border-line px-3 py-2.5">
        <span className="shrink-0 text-sm text-muted">{formatDay(field.day)}</span>
        {field.free_times.map((at) => (
          <Link key={at} to={to(at)} onClick={onClose} aria-label={`Reservar ${field.name} a las ${at}`} className={`grid min-h-11 shrink-0 place-items-center rounded-xl px-3.5 font-bold tabular-nums ${at === time ? 'bg-go text-on-go' : 'border border-go/50 text-ok'}`}>{at}</Link>
        ))}
      </div>
    </li>
  )
}

function Report({ report, focus }: { report: BookingReport; focus: 'summary' | 'low_activity' }) {
  const max = Math.max(1, ...report.by_day.map((row) => row.bookings))
  const { totals } = report
  return (
    <div className="space-y-4 rounded-2xl border border-line p-4">
      <p className="text-sm text-muted">{report.from === report.to ? formatDay(report.from) : `${formatDay(report.from)} a ${formatDay(report.to)}`}</p>
      {focus === 'summary' && (
        <>
          <dl className="grid grid-cols-3 gap-3">
            {[['Reservas', totals.bookings], ['Anticipos', money(totals.advances)], ['Canceladas', totals.cancelled]].map(([name, value]) => <div key={name} className="flex flex-col-reverse justify-end"><dt className="text-sm text-muted">{name}</dt><dd className="score text-4xl">{value}</dd></div>)}
          </dl>
          {report.by_day.length > 1 && report.by_day.length <= 31 && (
            <div role="img" aria-label={`Reservas por día: ${report.by_day.map((row) => `${formatDay(row.day)}, ${row.bookings}`).join('; ')}`} className="flex h-20 items-end gap-1">
              {report.by_day.map((row) => <span key={row.day} title={`${formatDay(row.day)}: ${row.bookings}`} className={`min-w-0 flex-1 rounded-t ${row.bookings ? 'bg-go' : 'bg-line'}`} style={{ height: `${Math.max(4, (row.bookings / max) * 100)}%` }} />)}
            </div>
          )}
        </>
      )}
      <div>
        <h3 className="mb-2 text-lg">Las menos ocupadas</h3>
        <ul className="space-y-2">
          {report.by_field.slice(0, focus === 'summary' ? 3 : 8).map((row) => (
            <li key={row.id} className="flex items-baseline justify-between gap-3"><span className="min-w-0"><span className="block truncate">{row.name}</span><span className="text-sm text-muted">{row.last_played ? `Último partido: ${formatDay(row.last_played)}` : 'Sin partidos todavía'}</span></span><span className="score text-2xl">{row.occupancy}%</span></li>
          ))}
        </ul>
        {!report.by_field.length && <p className="text-muted">No hay canchas activas.</p>}
      </div>
    </div>
  )
}

const ACTION: Record<string, string> = { UPDATE_SETTINGS: 'Cambiar ajustes', GRANT_ADMIN: 'Nombrar administrador', REMOVE_ADMIN: 'Quitar administrador', DELETE_USER: 'Eliminar cuenta' }
const SETTING: Record<string, string> = { membership_price_usd: 'Precio de la membresía (USD)', membership_duration_days: 'Duración de la membresía (días)', default_advance_percentage: 'Anticipo por defecto (%)', chatbot_addon_price_usd: 'Precio del chatbot (USD)', booking_hold_minutes: 'Minutos para pagar' }
function DraftView({ draft, onDraft }: { draft: Draft; onDraft?: (draft: Draft) => void }) {
  return (
    <div className="space-y-3 rounded-2xl border border-amber/50 p-4">
      <div className="flex items-start justify-between gap-3"><h3 className="text-xl leading-tight">{ACTION[draft.action]}{draft.target_name && `: ${draft.target_name}`}</h3><Badge tone="warn">Borrador</Badge></div>
      {Object.entries(draft.payload).map(([key, value]) => <p key={key} className="flex justify-between gap-3"><span className="text-muted">{SETTING[key] ?? key}</span><span className="score text-2xl">{value}</span></p>)}
      <p>{draft.reason}</p>
      {onDraft && <Button className="w-full" onClick={() => onDraft(draft)}>Revisar y enviar a votación</Button>}
    </div>
  )
}
