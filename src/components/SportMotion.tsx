import { AnimatePresence, motion, useReducedMotion, type HTMLMotionProps } from 'framer-motion'
import { useState, type ReactNode } from 'react'

// Solo se animan transform y opacity: las resuelve la GPU y no obligan a recalcular la página.
const SPARKS = [
  { x: -46, y: -30, color: '#34d399' },
  { x: 48, y: -32, color: '#f59e0b' },
  { x: -58, y: 8, color: '#22d3ee' },
  { x: 58, y: 10, color: '#a3e635' },
  { x: -18, y: -42, color: '#ffffff' },
  { x: 22, y: -40, color: '#34d399' },
  { x: -30, y: 32, color: '#f59e0b' },
  { x: 32, y: 32, color: '#a3e635' },
]
const LOOK = {
  primary: 'from-emerald-500 via-emerald-400 to-lime-400 text-on-go shadow-emerald-500/25',
  amber: 'from-amber-500 via-amber-400 to-yellow-300 text-on-amber shadow-amber-500/25',
}

/** Botón de acción: al tocarlo salta un golpe de chispas y una onda de luz. */
export function SportButton({ variant = 'primary', className = '', children, onClick, ...props }: Omit<HTMLMotionProps<'button'>, 'children'> & { variant?: keyof typeof LOOK; children: ReactNode }) {
  const reduced = useReducedMotion()
  const [burst, setBurst] = useState(0)
  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.96 }}
      transition={{ type: 'spring', stiffness: 520, damping: 26 }}
      className={`relative flex min-h-12 items-center justify-center gap-2.5 rounded-xl bg-gradient-to-r px-5 font-bold tracking-tight shadow-lg disabled:opacity-55 disabled:shadow-none ${LOOK[variant]} ${className}`}
      onClick={(event) => {
        if (!reduced) setBurst((count) => count + 1)
        onClick?.(event)
      }}
      {...props}
    >
      {children}
      {burst > 0 && (
        <span key={burst} aria-hidden className="pointer-events-none absolute inset-0">
          <span className="absolute inset-0 overflow-hidden rounded-[inherit]">
            <motion.span
              className="absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/70 to-transparent"
              initial={{ x: '-100%' }}
              animate={{ x: '400%' }}
              transition={{ duration: 0.45, ease: 'easeOut' }}
              onAnimationComplete={() => setBurst(0)}
            />
          </span>
          {SPARKS.map((spark) => (
            <motion.span
              key={`${spark.x}${spark.y}`}
              className="absolute top-1/2 left-1/2 -mt-1 -ml-1 size-2 rounded-full"
              style={{ backgroundColor: spark.color }}
              initial={{ x: 0, y: 0, opacity: 1, scale: 0.3 }}
              animate={{ x: spark.x, y: spark.y, opacity: 0, scale: 1.2 }}
              transition={{ duration: 0.44, ease: 'easeOut' }}
            />
          ))}
        </span>
      )}
    </motion.button>
  )
}

/** Balón de la marca. */
export const Ball = ({ className = '' }: { className?: string }) => (
  <svg aria-hidden viewBox="0 0 32 32" className={className}>
    <circle cx="16" cy="16" r="15" fill="#f8fafc" />
    <path d="M16 9.5l6 4.4-2.3 7h-7.4l-2.3-7z M16 1v5 M30.3 11.4l-4.8 1.5 M24.8 28.1l-3-4.1 M7.2 28.1l3-4.1 M1.7 11.4l4.8 1.5" fill="#070b10" stroke="#070b10" strokeWidth="2.2" strokeLinejoin="round" />
  </svg>
)

function RollingBall() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-x-0 top-[calc(env(safe-area-inset-top)+var(--top,0px)+3.25rem)] z-20 h-12 overflow-hidden">
      <motion.div className="absolute inset-x-0 top-2" initial={{ x: '-25%' }} animate={{ x: '104%' }} transition={{ duration: 0.36, ease: [0.3, 0.7, 0.5, 1] }}>
        <motion.div className="flex w-fit items-center" animate={{ y: [0, 9, 0, 5, 0] }} transition={{ duration: 0.36, ease: 'easeInOut' }}>
          <span className="-mr-1 h-1.5 w-16 rounded-full bg-gradient-to-l from-lime-300/80 to-transparent" />
          <motion.span className="size-7" animate={{ rotate: 540 }} transition={{ duration: 0.36, ease: 'linear' }}>
            <Ball className="size-full" />
          </motion.span>
        </motion.div>
      </motion.div>
    </div>
  )
}

/** Cambio de pantalla. `ball` hace cruzar el balón: solo entre pestañas, sin bloquear los toques. */
export function SportTabTransition({ tabKey, ball, children }: { tabKey: string; ball?: boolean; children: ReactNode }) {
  const reduced = useReducedMotion()
  const [first] = useState(tabKey)
  const [moved, setMoved] = useState(false)
  if (!moved && tabKey !== first) setMoved(true)
  const away = (y: number) => (reduced ? { opacity: 0 } : { opacity: 0, y, scale: 0.99 })
  return (
    <>
      {ball && moved && !reduced && <RollingBall key={tabKey} />}
      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={tabKey} initial={away(12)} animate={reduced ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }} exit={{ ...away(-8), transition: { duration: 0.1 } }} transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}>
          {children}
        </motion.div>
      </AnimatePresence>
    </>
  )
}
