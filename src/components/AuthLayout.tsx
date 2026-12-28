import { motion } from 'framer-motion'
import type { ReactNode } from 'react'
import { APP_NAME } from '../config'
import { PitchLines } from './Pitch'
import { spring } from './ui'

export function AuthLayout({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="turf-stripes flex min-h-dvh flex-col lg:grid lg:grid-cols-[1.2fr_1fr]">
      <header className="relative h-56 shrink-0 overflow-hidden text-chalk lg:h-auto">
        <PitchLines className="absolute inset-0 size-full" />
        <div className="absolute inset-x-6 bottom-12 lg:inset-x-12 lg:bottom-12">
          <p className="font-display text-5xl leading-none font-bold lg:text-8xl">{APP_NAME}</p>
          <p className="mt-2 max-w-40 text-lg leading-snug lg:max-w-sm lg:text-2xl">Reserva la cancha. Arma el equipo.</p>
        </div>
      </header>
      <motion.main
        initial={{ y: 40, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={spring}
        className="safe-bottom relative z-10 -mt-6 flex flex-1 flex-col rounded-t-3xl bg-surface px-6 pt-7 lg:mt-0 lg:justify-center lg:rounded-none lg:px-12"
      >
        <div className="mx-auto w-full max-w-md space-y-5">
          <h1 className="text-4xl leading-none">{title}</h1>
          {children}
        </div>
      </motion.main>
    </div>
  )
}
