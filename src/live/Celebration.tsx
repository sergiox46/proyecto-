import { motion, useReducedMotion } from 'framer-motion'
import { Award, CalendarCheck, Flame, Star, Ticket, Trophy } from 'lucide-react'
import { useEffect, useId, useRef } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { Button } from '../components/ui'
import { playCelebration } from '../lib/sound'
import type { Row } from '../lib/supabase'

const ICONS: Record<string, typeof Star> = { level_up: Star, streak: Flame, achievement: Award, coupon: Ticket, tournament: Trophy, booking: CalendarCheck }
const COLORS = ['#34d399', '#f59e0b', '#22d3ee', '#a3e635', '#ffffff']
// Lo más importante manda en el titular aunque llegue junto con otros avisos.
const PRIORITY = ['coupon', 'tournament', 'level_up', 'achievement', 'streak', 'booking', 'match']

function Confetti() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-dvh overflow-hidden">
      {Array.from({ length: 44 }, (_, index) => {
        // Pseudoaleatorio por índice: estable entre renders.
        const spread = (index * 137.5) % 100
        return (
          <motion.span
            key={index}
            className="absolute top-0 h-3 w-2 rounded-[2px]"
            style={{ left: `${spread}%`, background: COLORS[index % COLORS.length] }}
            initial={{ y: -30, rotate: 0, opacity: 1 }}
            animate={{ y: '105dvh', x: ((index * 53) % 120) - 60, rotate: 360 + ((index * 97) % 540), opacity: [1, 1, 0] }}
            transition={{ duration: 2.2 + ((index * 31) % 16) / 10, delay: ((index * 17) % 10) / 14, ease: 'easeIn' }}
          />
        )
      })}
    </div>
  )
}

export function Celebration({ items, onDone }: { items: Row<'notifications'>[]; onDone: () => void }) {
  const { profile } = useAuth()
  const still = useReducedMotion()
  const dialog = useRef<HTMLDialogElement>(null)
  const id = useId()
  useEffect(() => {
    dialog.current?.showModal()
    playCelebration()
    navigator.vibrate?.(40)
  }, [])
  const ranked = [...items].sort((a, b) => PRIORITY.indexOf(a.kind) - PRIORITY.indexOf(b.kind))
  const [main, ...rest] = ranked
  const Icon = ICONS[main.kind] ?? Trophy
  const name = profile?.full_name?.split(/\s+/)[0]

  return (
    <motion.dialog
      ref={dialog}
      aria-labelledby={id}
      onCancel={(event) => {
        event.preventDefault()
        onDone()
      }}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="m-0 h-dvh max-h-none w-full max-w-none bg-transparent backdrop:bg-black/70"
    >
      {!still && <Confetti />}
      <div className="grid min-h-full place-items-center p-5">
        <motion.div
          initial={{ scale: 0.8, y: 30 }}
          animate={{ scale: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 300, damping: 20 }}
          className="turf-stripes w-full max-w-sm space-y-5 rounded-3xl p-6 text-center text-chalk"
        >
          <motion.span
            initial={{ rotate: -25, scale: 0 }}
            animate={{ rotate: 0, scale: 1 }}
            transition={{ type: 'spring', delay: 0.15, stiffness: 260, damping: 12 }}
            className="mx-auto grid size-24 place-items-center rounded-full bg-amber text-on-amber"
          >
            <Icon aria-hidden className="size-12" />
          </motion.span>
          <div className="space-y-2">
            {name && <p className="text-lg">¡Bien ahí, {name}!</p>}
            <h2 id={id} className="text-4xl leading-none">
              {main.title}
            </h2>
            <p>{main.body}</p>
          </div>
          {rest.length > 0 && (
            <ul className="max-h-40 space-y-2 overflow-y-auto rounded-2xl bg-black/20 p-4 text-left">
              {rest.map((item) => (
                <li key={item.id} className="font-medium">
                  {item.title}
                </li>
              ))}
            </ul>
          )}
          <Button className="w-full" onClick={onDone}>
            Seguir jugando
          </Button>
        </motion.div>
      </div>
    </motion.dialog>
  )
}
