import { AnimatePresence } from 'framer-motion'
import { Bell, ChevronRight, LocateFixed, Map as MapIcon, ShieldAlert } from 'lucide-react'
import { lazy, Suspense, useDeferredValue, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { isFullyVerified, useAuth } from '../auth/AuthProvider'
import { AuthFailure } from '../auth/errors'
import { Banners } from '../components/Banners'
import { Empty, Load } from '../components/blocks'
import { FieldCard, type Discovered } from '../components/FieldCard'
import { Mascot } from '../components/Mascot'
import { Sheet } from '../components/Sheet'
import { Button, FailureNotice, inputClass } from '../components/ui'
import { must, useAction, useData } from '../lib/data'
import { SPORTS } from '../lib/domain'
import { db } from '../lib/supabase'
import { useLive } from '../live/LiveProvider'

const FieldMap = lazy(() => import('../components/FieldMap'))
const PLACE_KEY = 'canchaya:place'
type Place = { lat: number; lng: number }

const locate = () =>
  new Promise<Place>((resolve, reject) => {
    if (!navigator.geolocation) return reject(new AuthFailure('Este dispositivo no comparte su ubicación. Busca por ciudad o zona.', 'geo'))
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({ lat: coords.latitude, lng: coords.longitude }),
      (error) =>
        reject(
          new AuthFailure(
            error.code === error.PERMISSION_DENIED
              ? 'No diste permiso de ubicación. Actívalo en el navegador o busca por ciudad o zona.'
              : 'No pudimos ubicarte. Inténtalo otra vez o busca por ciudad o zona.',
            'geo',
          ),
        ),
      { timeout: 10_000, maximumAge: 300_000 },
    )
  })

function StreakHeader() {
  const { profile } = useAuth()
  const { streak, notifications } = useLive()
  const [open, setOpen] = useState(false)
  const unread = notifications.filter((item) => !item.read_at).length
  const name = profile?.full_name?.split(/\s+/)[0]
  return (
    <header className="turf-stripes safe-top -mx-5 flex items-end gap-4 rounded-b-3xl px-5 pb-5 text-chalk">
      <div className="min-w-0 flex-1">
        <h1 className="text-4xl leading-none break-words">{name ? `Hola, ${name}` : 'Hola'}</h1>
        <p className="mt-2">{streak?.enabled && streak.rescued ? `${streak.name} casi se apaga ayer` : '¿Dónde jugamos hoy?'}</p>
      </div>
      {streak?.enabled && (
        <button type="button" onClick={() => setOpen(true)} className="flex flex-col items-center" aria-label={`${streak.name}: racha de ${streak.current} días`}>
          <Mascot size={58} streak={streak.current} rescued={streak.rescued} />
          <strong className="font-display text-xl leading-none tabular-nums">{streak.current}</strong>
        </button>
      )}
      <Link to="/avisos" aria-label={unread ? `Avisos, ${unread} sin leer` : 'Avisos'} className="relative grid size-11 place-items-center self-start rounded-full bg-black/20">
        <Bell aria-hidden className="size-5" />
        {unread > 0 && <span className="absolute -top-1 -right-1 grid h-5 min-w-5 place-items-center rounded-full bg-bib px-1 text-xs font-bold text-on-bib">{Math.min(unread, 99)}</span>}
      </Link>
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
  const [place, setPlace] = useState<Place | null>(() => JSON.parse(sessionStorage.getItem(PLACE_KEY) ?? 'null'))
  const [sport, setSport] = useState<string | null>(null)
  const [favorites, setFavorites] = useState(false)
  const [text, setText] = useState('')
  const query = useDeferredValue(text.trim())
  const [map, setMap] = useState(false)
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
  const chip = (active: boolean) => `min-h-11 shrink-0 rounded-xl border px-4 font-medium ${active ? 'border-ink bg-ink text-bg' : 'border-line bg-surface'}`

  return (
    <main className="mx-auto w-full max-w-md space-y-5 px-5 pb-28 lg:max-w-4xl">
      <StreakHeader />
      {!isFullyVerified(profile) && (
        <Link to="/verificar" className="flex items-center gap-3 rounded-2xl border-2 border-bib bg-surface p-4">
          <ShieldAlert aria-hidden className="size-7 shrink-0 text-bib" />
          <strong className="flex-1">Termina de verificar tu cuenta para reservar</strong>
          <ChevronRight aria-hidden className="size-5 text-muted" />
        </Link>
      )}
      <div className="flex gap-2">
        <input type="search" aria-label="Buscar por ciudad, zona o cancha" placeholder="Ciudad, zona o cancha" value={text} onChange={(event) => setText(event.target.value)} className={inputClass} />
        <Button
          variant="secondary"
          aria-label={place ? 'Actualizar mi ubicación' : 'Usar mi ubicación'}
          busy={busy === 'geo'}
          onClick={() =>
            run('geo', async () => {
              const next = await locate()
              sessionStorage.setItem(PLACE_KEY, JSON.stringify(next))
              setPlace(next)
            })
          }
        >
          {busy !== 'geo' && <LocateFixed aria-hidden className={`size-5 ${place ? 'text-ok' : ''}`} />}
        </Button>
        <Button variant="secondary" aria-label="Ver mapa" aria-pressed={map} onClick={() => setMap(!map)} className={map ? 'border-ink' : ''}>
          <MapIcon aria-hidden className="size-5" />
        </Button>
      </div>
      <div role="group" aria-label="Filtrar" className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1">
        <button type="button" aria-pressed={favorites} onClick={() => setFavorites(!favorites)} className={chip(favorites)}>
          Favoritas
        </button>
        {Object.entries(SPORTS).map(([key, name]) => (
          <button key={key} type="button" aria-pressed={sport === key} onClick={() => setSport(sport === key ? null : key)} className={chip(sport === key)}>
            {name}
          </button>
        ))}
      </div>
      <FailureNotice failure={failure} />
      {map && (
        <Suspense fallback={<div className="h-80 rounded-2xl bg-raised" />}>
          <FieldMap points={fields.data ?? []} me={place} onSelect={(id) => navigate(`/cancha/${id}`)} />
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
