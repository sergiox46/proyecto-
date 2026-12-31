import { motion } from 'framer-motion'
import { X } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'
import { cerrar } from '../lib/ruta'

/** Panel que sube desde abajo. "alta" fija la altura para que no salte al cambiar de vista. El resto de la app queda inerte mientras está abierto. */
export function Hoja({ titulo, alta = false, children }: { titulo: string; alta?: boolean; children: ReactNode }) {
  const panel = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const previo = document.activeElement as HTMLElement | null
    panel.current?.focus()
    const tecla = (e: KeyboardEvent) => e.key === 'Escape' && cerrar()
    window.addEventListener('keydown', tecla)
    return () => {
      window.removeEventListener('keydown', tecla)
      // Se espera a que la app deje de estar inerte antes de devolver el foco.
      requestAnimationFrame(() => previo?.isConnected && previo.focus())
    }
  }, [])

  return (
    <div className="absolute inset-0 z-20 flex flex-col justify-end">
      <motion.div
        aria-hidden
        onClick={cerrar}
        className="absolute inset-0 bg-black/65"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.18 }}
      />
      <motion.div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={titulo}
        tabIndex={-1}
        className={`relative flex max-h-[92%] flex-col rounded-t-3xl border-t border-linea bg-tarjeta outline-none ${alta ? 'h-[92%]' : ''}`}
        initial={{ y: '100%' }}
        animate={{ y: 0 }}
        exit={{ y: '100%', transition: { duration: 0.2, ease: 'easeIn' } }}
        transition={{ type: 'spring', stiffness: 420, damping: 40 }}
      >
        <div className="flex items-center justify-between gap-3 py-3 pr-2 pl-4">
          <h2 className="titular text-xl">{titulo}</h2>
          <button type="button" onClick={cerrar} aria-label="Cerrar" className="grid size-11 shrink-0 place-items-center rounded-full text-tenue">
            <X size={22} aria-hidden />
          </button>
        </div>
        <div className="space-y-5 overflow-y-auto px-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">{children}</div>
      </motion.div>
    </div>
  )
}
