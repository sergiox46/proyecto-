import { CreditCard } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { AuthFailure } from '../auth/errors'
import { Badge, Card, Empty, FilePick, Load, Page, Section } from '../components/blocks'
import { Button, FailureNotice, Segmented } from '../components/ui'
import { must, useAction, useData } from '../lib/data'
import { BOOKING_STATUS, formatDay, hhmm, label, money } from '../lib/domain'
import { upload } from '../lib/media'
import { db } from '../lib/supabase'
import { useLive } from '../live/LiveProvider'

const load = (userId: string) =>
  must(
    db.from('bookings').select('*, fields(id, name, location, field_payment_info(instructions))').eq('player_id', userId)
      .order('booking_date', { ascending: false }).order('start_time', { ascending: false }).limit(100),
  )
type Booking = Awaited<ReturnType<typeof load>>[number]
const TONE = { pending_advance: 'warn', confirmed: 'ok', completed: 'muted', cancelled: 'danger' } as const

export function Bookings() {
  const { user } = useAuth()
  const [params] = useSearchParams()
  const [view, setView] = useState<'next' | 'past'>('next')
  const { notifications } = useLive()
  // Se recarga sola cuando llega un aviso (por ejemplo, el anfitrión confirmó).
  const bookings = useData(`bookings:${notifications[0]?.id}`, () => load(user!.id))
  return (
    <Page title="Tus reservas">
      {params.get('pago') === 'ok' && <Card>Recibimos tu pago. La reserva se confirmará en unos segundos.</Card>}
      <Segmented label="Mostrar" value={view} onChange={setView} options={[{ value: 'next', label: 'Próximas' }, { value: 'past', label: 'Historial' }]} />
      <Load from={bookings}>
        {(all) => {
          const list = all.filter((row) => (view === 'next') === ['pending_advance', 'confirmed'].includes(row.status))
          if (!list.length) return <Empty action={<Link to="/" className="inline-block py-2 font-semibold text-ink underline underline-offset-4">Buscar canchas</Link>}>{view === 'next' ? 'No tienes partidos agendados.' : 'Aquí verás los partidos que juegues.'}</Empty>
          return <div className="space-y-4">{(view === 'next' ? [...list].reverse() : list).map((row) => <BookingCard key={row.id} booking={row} reload={bookings.reload} />)}</div>
        }}
      </Load>
    </Page>
  )
}

function BookingCard({ booking: b, reload }: { booking: Booking; reload: () => Promise<void> }) {
  const { user } = useAuth()
  const { settings } = useLive()
  const { busy, failure, run } = useAction()
  const [confirming, setConfirming] = useState(false)
  const waiting = b.status === 'pending_advance'
  const deadline = b.hold_expires_at && new Date(b.hold_expires_at).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' })
  return (
    <Card className="space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-2xl leading-none">
            <Link to={`/cancha/${b.field_id}`}>{b.fields?.name}</Link>
          </h2>
          <p className="mt-1.5 text-muted">
            {formatDay(b.booking_date)}, {hhmm(b.start_time)} a {hhmm(b.end_time)}
          </p>
        </div>
        <Badge tone={TONE[b.status as keyof typeof TONE]}>{waiting && b.payment_proof_url ? 'En revisión' : label(BOOKING_STATUS, b.status)}</Badge>
      </div>
      <p className="tabular-nums">
        Total {money(b.total_price)}. {b.advance_paid > 0 ? `Anticipo pagado: ${money(b.advance_paid)}.` : waiting && `Anticipo: ${money(b.advance_due)}.`}
      </p>
      {b.status === 'cancelled' && b.cancel_reason && <p className="text-sm text-muted">{b.cancel_reason}</p>}
      {waiting && (
        <Section title={b.payment_proof_url ? 'Comprobante enviado' : 'Paga tu anticipo'}>
          {b.proof_rejection && <p className="font-medium text-danger">El anfitrión no aceptó el comprobante: {b.proof_rejection}</p>}
          {b.payment_proof_url ? (
            <p className="text-muted">El anfitrión lo está revisando. Te avisaremos aquí.</p>
          ) : (
            <>
              <div className="rounded-xl bg-raised p-3">
                <p className="text-sm text-muted">Transfiere {money(b.advance_due)} a:</p>
                <p className="font-medium break-words whitespace-pre-line select-all">{b.fields?.field_payment_info?.instructions}</p>
              </div>
              <p className="text-sm text-muted">Guardamos tu horario hasta las {deadline}.</p>
            </>
          )}
          <FilePick
            label={b.payment_proof_url ? 'Cambiar comprobante' : 'Subir comprobante'}
            busy={busy === 'proof'}
            onFiles={([file]) =>
              run('proof', async () => {
                await must(db.rpc('submit_payment_proof', { p_booking: b.id, p_path: await upload('payment-proofs', `${b.id}/${user!.id}`, file) }))
                await reload()
              })
            }
          />
          {settings?.card_payments_enabled && !b.payment_proof_url && (
            <Button
              variant="secondary"
              className="w-full"
              busy={busy === 'card'}
              onClick={() =>
                run('card', async () => {
                  const { data, error } = await db.functions.invoke<{ url: string }>('card-checkout', { body: { booking_id: b.id } })
                  if (error || !data?.url.startsWith('https://')) throw new AuthFailure('No pudimos abrir el pago con tarjeta. Usa transferencia o inténtalo más tarde.', 'card', { raw: String(error) })
                  location.assign(data.url)
                })
              }
            >
              <CreditCard aria-hidden className="size-5" /> Pagar con tarjeta
            </Button>
          )}
          <details className="text-sm text-muted">
            <summary className="cursor-pointer py-1 font-medium text-ink">Paga con seguridad</summary>
            {settings?.safety_policy}
          </details>
        </Section>
      )}
      <FailureNotice failure={failure} />
      {(waiting || b.status === 'confirmed') &&
        (confirming ? (
          <div className="space-y-2">
            <p>{b.advance_paid > 0 ? 'La devolución del anticipo la decide el anfitrión.' : 'Se liberará el horario.'} ¿Cancelar la reserva?</p>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="secondary" onClick={() => setConfirming(false)}>Conservar</Button>
              <Button
                busy={busy === 'cancel'}
                onClick={() =>
                  run('cancel', async () => {
                    await must(db.rpc('cancel_booking', { p_booking: b.id }))
                    await reload()
                  })
                }
              >
                Cancelar reserva
              </Button>
            </div>
          </div>
        ) : (
          <Button variant="quiet" onClick={() => setConfirming(true)}>Cancelar reserva</Button>
        ))}
    </Card>
  )
}
