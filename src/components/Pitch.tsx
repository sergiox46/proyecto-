import { motion } from 'framer-motion'
import { Check, Mail, Smartphone } from 'lucide-react'

const draw = (delay: number) => ({
  initial: { pathLength: 0 },
  animate: { pathLength: 1 },
  transition: { duration: 1.1, delay, ease: 'easeInOut' as const },
})

/** Líneas de cal que se dibujan al abrir la app. */
export function PitchLines({ className = '' }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" className={className}>
      <g fill="none" stroke="var(--color-chalk)" strokeWidth="2.5" opacity="0.8">
        <motion.path d="M296 -300V600" {...draw(0)} />
        <motion.circle cx="296" cy="150" r="66" {...draw(0.35)} />
      </g>
      <motion.circle
        cx="296"
        cy="150"
        r="9"
        fill="var(--color-bib)"
        initial={{ scale: 0 }}
        animate={{ scale: 1 }}
        transition={{ type: 'spring', delay: 1.1, stiffness: 300, damping: 14 }}
      />
    </svg>
  )
}

/** Cada mitad de la cancha se pinta cuando verificas un contacto. */
export function VerificationPitch({ email, phone }: { email: boolean; phone: boolean }) {
  const halves = [
    { label: 'Correo', done: email, Icon: Mail },
    { label: 'Celular', done: phone, Icon: Smartphone },
  ]
  return (
    <ul className="relative grid h-32 grid-cols-2 overflow-hidden rounded-2xl border-2 border-line bg-surface">
      {halves.map(({ label, done, Icon }, index) => (
        <li key={label} className="relative grid place-items-center">
          <motion.span
            aria-hidden
            className="turf-stripes absolute inset-0"
            style={{ originX: index === 0 ? 0 : 1 }}
            initial={false}
            animate={{ scaleX: done ? 1 : 0 }}
            transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
          />
          <span className={`relative flex flex-col items-center gap-1 font-semibold transition-colors duration-500 ${index === 0 ? 'pr-8' : 'pl-8'} ${done ? 'text-chalk' : 'text-muted'}`}>
            {done ? <Check aria-hidden className="size-6" /> : <Icon aria-hidden className="size-6" />}
            {label}
            <span className="text-sm font-normal">{done ? 'Verificado' : 'Pendiente'}</span>
          </span>
        </li>
      ))}
      <svg aria-hidden viewBox="0 0 320 128" preserveAspectRatio="xMidYMid slice" className="pointer-events-none absolute inset-0 size-full">
        <g fill="none" stroke={email && phone ? 'var(--color-chalk)' : 'var(--color-line)'} strokeWidth="2">
          <path d="M160 0V128" />
          <circle cx="160" cy="64" r="30" />
        </g>
        <circle cx="160" cy="64" r="5" fill="var(--color-bib)" />
      </svg>
    </ul>
  )
}
