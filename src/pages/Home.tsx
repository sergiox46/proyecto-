import { AnimatePresence } from 'framer-motion'
import { ChevronRight, LocateFixed, Map as MapIcon, ShieldAlert } from 'lucide-react'
import { lazy, Suspense, useDeferredValue, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { isFullyVerified, useAuth } from '../auth/AuthProvider'
import { Banners } from '../components/Banners'
import { Empty, Load } from '../components/blocks'
import { FlashOnboarding } from '../components/FlashOnboarding'
import { FieldCard, type Discovered } from '../components/FieldCard'
import { Mascot } from '../components/Mascot'
import { Sheet } from '../components/Sheet'
import { Button, FailureNotice, inputClass } from '../components/ui'
import { must, useAction, useData } from '../lib/data'
import { sportsFor } from '../lib/domain'
import { locate, savedPlace, type Place } from '../lib/place'
import { db } from '../lib/supabase'
import { useLive } from '../live/LiveProvider'

const FieldMap = lazy(() => import('../components/FieldMap'))

function StreakHeader() {
  const { profile } = useAuth()
  const { streak } = useLive()
  const [open, setOpen] = useState(false)
  const name = profile?.full_name?.split(/\s+/)[0]
  return (
    <header className="flex items-center gap-4 pt-5">
      <div className="min-w-0 flex-1">
        <h1 className="text-4xl leading-none break-words">{name ? `Hola, ${name}` : 'Hola'}</h1>
        <p className="mt-1.5 text-muted">{streak?.enabled && streak.rescued ? `${streak.name} casi se apaga ayer` : '¿Dónde jugamos hoy?'}</p>
      </div>
      {streak?.enabled && (
        <button type="button" onClick={() => setOpen(true)} className="flex items-center gap-1.5 rounded-2xl" aria-label={`${streak.name}: racha de ${streak.current} días`}>
          <strong className="score text-6xl text-amber-ink">{streak.current}</strong>
          <Mascot size={46} streak={streak.current} rescued={streak.rescued} />
        </button>
      )}
      <AnimatePresence>
        {open && streak && (
          <Sheet title={`${streak.name} lleva ${streak.current} ${streak.current === 1 ? 'día' : 'días'} contigo`} onClose={() => setOpen(false)}>
            <div className="flex justify-center py-2">
              <Mascot size={130} streak={streak.current} rescued={streak.rescued} />
            </div>
            <p className="text-center">
              {streak.rescued ? 'Faltaste un día y casi se apaga. Vuelve mañana para que recupere fuerza.' : 'Entra cada día para mantener la llama.'}
            </p>
            {streak.reward_tokens > 0 && (
              <p className="text-center text-muted">
                En {streak.days_to_reward} {streak.days_to_reward === 1 ? 'día' : 'días'} ganas {streak.reward_tokens} fichas. Tu mejor racha: {streak.best}.
              </p>
            )}
          </Sheet>
        )}
      </AnimatePresence>
    </header>
  )
}

export function Home() {
  const { profile } = useAuth()
  const { settings } = useLive()
  const navigate = useNavigate()
  const [place, setPlace] = useState<Place | null>(savedPlace)
  const [sport, setSport] = useState<string | null>(null)
  const [favorites, setFavorites] = useState(false)
  const [text, setText] = useState('')
  const query = useDeferredValue(text.trim())
  const [map, setMap] = useState(true)
  const { busy, failure, run } = useAction()

  const fields = useData(JSON.stringify(['fields', place, sport, query, favorites]), () =>
    must(db.rpc('discover_fields', { p_lat: place?.lat, p_lng: place?.lng, p_sport: sport ?? undefined, p_query: query || undefined, p_favorites: favorites })),
  )
  const toggleFavorite = (field: Discovered) =>
    run('favorite', async () => {
      if (field.is_favorite) await must(db.from('favorite_fields').delete().eq('field_id', field.id))
      else await must(db.from('favorite_fields').insert({ field_id: field.id }))
      await fields.reload()
    })
  const chip = (active: boolean) => `min-h-11 shrink-0 rounded-xl border px-4 font-medium ${active ? 'border-go bg-go/15 text-ok' : 'border-line bg-surface'}`

  return (
    <main className="mx-auto w-full max-w-md space-y-5 px-5 pb-28 lg:max-w-4xl">
      <StreakHeader />
      {!isFullyVerified(profile) && (
        <Link to="/verificar" className="flex items-center gap-3 rounded-2xl border border-amber/60 bg-surface p-4">
          <ShieldAlert aria-hidden className="size-7 shrink-0 text-amber-ink" />
          <strong className="flex-1">Termina de verificar tu cuenta para reservar</strong>
          <ChevronRight aria-hidden className="size-5 text-muted" />
        </Link>
      )}
      {profile && !profile.onboarding_completed && <FlashOnboarding />}
      <div className="flex gap-2">
        <input type="search" aria-label="Buscar por ciudad, zona o cancha" placeholder="Ciudad, zona o cancha" value={text} onChange={(event) => setText(event.target.value)} className={inputClass} />
        <Button
          variant="secondary"
          aria-label={place ? 'Actualizar mi ubicación' : 'Usar mi ubicación'}
          busy={busy === 'geo'}
          onClick={() =>
            run('geo', async () => setPlace(await locate()))
          }
        >
          {busy !== 'geo' && <LocateFixed aria-hidden className={`size-5 ${place ? 'text-ok' : ''}`} />}
        </Button>
        <Button variant="secondary" aria-label="Ver mapa" aria-pressed={map} onClick={() => setMap(!map)} className={map ? 'text-ok!' : ''}>
          <MapIcon aria-hidden className="size-5" />
        </Button>
      </div>
      <div role="group" aria-label="Filtrar" className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1">
        <button type="button" aria-pressed={favorites} onClick={() => setFavorites(!favorites)} className={chip(favorites)}>
          Favoritas
        </button>
        {profile?.location && (
          <button type="button" aria-pressed={text === profile.location} onClick={() => setText(text === profile.location ? '' : profile.location!)} className={chip(text === profile.location)}>
            En {profile.location}
          </button>
        )}
        {sportsFor(profile?.sports ?? []).map(([key, name]) => (
          <button key={key} type="button" aria-pressed={sport === key} onClick={() => setSport(sport === key ? null : key)} className={chip(sport === key)}>
            {name}
          </button>
        ))}
      </div>
      <FailureNotice failure={failure} />
      {map && (
        <Suspense fallback={<div className="h-52 rounded-2xl bg-raised" />}>
          <FieldMap points={fields.data ?? []} me={place} onSelect={(id) => navigate(`/cancha/${id}`)} className="h-52 lg:h-72" />
        </Suspense>
      )}
      <Banners placement="feed" />
      <Load from={fields}>
        {(list) =>
          list.length ? (
            <div className="grid gap-4 lg:grid-cols-2">
              {list.map((field) => (
                <FieldCard key={field.id} field={field} showSocial={!field.featured && !!settings?.global_banners_enabled} onFavorite={() => void toggleFavorite(field)} />
              ))}
            </div>
          ) : (
            <Empty>{favorites ? 'Aún no guardas canchas. Toca el corazón de una para recibir alertas cuando libere horarios.' : 'No encontramos canchas con esos filtros. Prueba otra zona u otro deporte.'}</Empty>
          )
        }
      </Load>
    </main>
  )
}
