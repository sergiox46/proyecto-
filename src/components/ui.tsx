import { motion, type HTMLMotionProps } from 'framer-motion'
import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { ConEmoji } from './Emoji'

const ESTILO = {
  solido: 'bg-acento text-fondo disabled:bg-relieve disabled:text-tenue',
  suave: 'bg-relieve text-texto border border-linea disabled:text-tenue',
  peligro: 'bg-transparent text-peligro border border-peligro/40',
}

interface BotonProps extends Omit<HTMLMotionProps<'button'>, 'children'> {
  estilo?: keyof typeof ESTILO
  icono?: LucideIcon
  children: ReactNode
}

export function Boton({ estilo = 'solido', icono: Icono, className = '', children, ...resto }: BotonProps) {
  return (
    <motion.button
      type="button"
      whileTap={resto.disabled ? undefined : { scale: 0.96 }}
      transition={{ type: 'spring', stiffness: 600, damping: 28 }}
      className={`flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold ${ESTILO[estilo]} ${className}`}
      {...resto}
    >
      {Icono && <Icono size={17} strokeWidth={2.2} aria-hidden className="shrink-0" />}
      {typeof children === 'string' ? <span><ConEmoji>{children}</ConEmoji></span> : children}
    </motion.button>
  )
}

export function Pastilla({ activa, icono: Icono, children, ...resto }: { activa?: boolean; icono?: LucideIcon; children: ReactNode } & Omit<HTMLMotionProps<'button'>, 'children'>) {
  return (
    <motion.button
      type="button"
      aria-pressed={activa}
      whileTap={{ scale: 0.95 }}
      className={`flex min-h-10 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium whitespace-nowrap ${
        activa ? 'border-acento bg-acento/15 text-acento' : 'border-linea bg-tarjeta text-texto'
      } disabled:opacity-40`}
      {...resto}
    >
      {Icono && <Icono size={15} aria-hidden className={activa ? '' : 'text-tenue'} />}
      {typeof children === 'string' ? <span><ConEmoji>{children}</ConEmoji></span> : children}
    </motion.button>
  )
}

export function Tarjeta({ className = '', destacada = false, children }: { className?: string; destacada?: boolean; children: ReactNode }) {
  return <div className={`rounded-2xl border p-4 ${destacada ? 'destacada' : 'border-linea bg-tarjeta'} ${className}`}>{children}</div>
}

export function Seccion({ titulo, extra, children }: { titulo: string; extra?: ReactNode; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <div className="flex min-h-6 items-center justify-between gap-3">
        <h2 className="titular text-lg"><ConEmoji>{titulo}</ConEmoji></h2>
        {extra}
      </div>
      {children}
    </section>
  )
}

export function Vacio({ children }: { children: ReactNode }) {
  return <p className="rounded-2xl border border-dashed border-linea px-4 py-6 text-center text-sm text-tenue">{children}</p>
}

/** Fila que se desplaza de lado y llega hasta el borde de la pantalla. */
export function Carril({ children, etiqueta }: { children: ReactNode; etiqueta: string }) {
  return (
    <div role="group" aria-label={etiqueta} className="sin-barra relative -mx-4 flex gap-2 overflow-x-auto px-4 py-0.5">
      {children}
    </div>
  )
}

export function Campo({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-sm text-tenue">{etiqueta}</span>
      {children}
    </label>
  )
}
export const ENTRADA = 'h-12 w-full rounded-xl border border-linea bg-fondo px-3.5 text-texto placeholder:text-tenue/70 focus:border-acento focus:outline-none'

export function Interruptor({ activo, alCambiar, etiqueta }: { activo: boolean; alCambiar: (v: boolean) => void; etiqueta: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={activo}
      aria-label={etiqueta}
      onClick={() => alCambiar(!activo)}
      className="grid h-11 w-13 shrink-0 place-items-center"
    >
      <span className={`flex h-7 w-12 items-center rounded-full p-1 transition-colors ${activo ? 'justify-end bg-acento' : 'justify-start bg-linea'}`}>
        <motion.span layout transition={{ duration: 0.15 }} className={`size-5 rounded-full ${activo ? 'bg-fondo' : 'bg-tenue'}`} />
      </span>
    </button>
  )
}

export function Opciones<T extends string>({ valor, opciones, alCambiar, etiqueta }: { valor: T; opciones: readonly (readonly [T, string])[]; alCambiar: (v: T) => void; etiqueta: string }) {
  return (
    <div role="group" aria-label={etiqueta} className="flex rounded-xl border border-linea bg-fondo p-1">
      {opciones.map(([v, texto]) => (
        <button
          key={v}
          type="button"
          aria-pressed={v === valor}
          onClick={() => alCambiar(v)}
          className={`min-h-10 flex-1 rounded-lg px-2 text-sm font-medium transition-colors ${v === valor ? 'bg-acento/15 text-acento' : 'text-tenue'}`}
        >
          {texto}
        </button>
      ))}
    </div>
  )
}
