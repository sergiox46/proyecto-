import { AnimatePresence, motion } from 'framer-motion'
import { CalendarPlus, ChevronRight, ShieldAlert, Users } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { isFullyVerified, useAuth } from '../auth/AuthProvider'
import { PitchLines } from '../components/Pitch'
import { useGuard } from '../components/VerifiedGate'
import { spring } from '../components/ui'

export function Home() {
  const { profile } = useAuth()
  const guard = useGuard()
  const [notice, setNotice] = useState<string | null>(null)
  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(null), 3500)
    return () => clearTimeout(timer)
  }, [notice])
  if (!profile) return null
  const firstName = profile.full_name?.split(/\s+/)[0]

  const actions = [
    { title: 'Reservar cancha', guardLabel: 'reservar una cancha', soon: 'Las reservas llegan en la Fase 2.', Icon: CalendarPlus },
    { title: 'Crear equipo', guardLabel: 'crear un equipo', soon: 'Los equipos llegan en la Fase 2.', Icon: Users },
  ]

  return (
    <main className="mx-auto w-full max-w-md space-y-6 px-5 pb-28">
      <header className="turf-stripes safe-top relative -mx-5 overflow-hidden rounded-b-3xl px-5 pb-6 text-chalk">
        <PitchLines className="absolute inset-0 size-full opacity-40" />
        <div className="relative">
          <h1 className="pt-14 text-5xl leading-none break-words">{firstName ? `Hola, ${firstName}` : 'Hola'}</h1>
          <p className="mt-3 text-lg tabular-nums">
            Nivel {profile.level}, {profile.xp_points} XP
          </p>
        </div>
      </header>

      {!isFullyVerified(profile) && (
        <Link to="/verificar" className="flex items-center gap-3 rounded-2xl border-2 border-bib bg-surface p-4">
          <ShieldAlert aria-hidden className="size-7 shrink-0 text-bib" />
          <span className="flex-1">
            <strong className="block">Termina de verificar tu cuenta</strong>
            <span className="text-sm text-muted">
              Falta{' '}
              {[!profile.email_verified && 'tu correo', !profile.phone_verified && 'tu celular'].filter(Boolean).join(' y ')}.
            </span>
          </span>
          <ChevronRight aria-hidden className="size-5 text-muted" />
        </Link>
      )}

      <section aria-label="Acciones" className="grid grid-cols-2 gap-3">
        {actions.map(({ title, guardLabel, soon, Icon }) => (
          <motion.button
            key={title}
            type="button"
            whileTap={{ scale: 0.97 }}
            transition={spring}
            onClick={() => guard(guardLabel, () => setNotice(soon))}
            className="flex min-h-36 flex-col justify-between rounded-2xl border border-line bg-surface p-4 text-left"
          >
            <Icon aria-hidden className="size-8 text-ok" />
            <span className="font-display text-2xl leading-tight font-semibold">{title}</span>
          </motion.button>
        ))}
      </section>

      <div role="status" className="pointer-events-none fixed inset-x-0 bottom-24 z-20 flex justify-center px-5">
        <AnimatePresence>
          {notice && (
            <motion.p
              initial={{ y: 20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 20, opacity: 0 }}
              className="rounded-xl bg-ink px-4 py-3 font-medium text-bg"
            >
              {notice}
            </motion.p>
          )}
        </AnimatePresence>
      </div>
    </main>
  )
}
