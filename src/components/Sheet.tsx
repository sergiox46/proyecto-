import { motion } from 'framer-motion'
import { X } from 'lucide-react'
import { useEffect, useId, useRef, type ReactNode } from 'react'
import { spring } from './ui'

/** Hoja inferior sobre <dialog> nativo: foco atrapado, Escape y fondo inerte. Envolver en <AnimatePresence>. */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const id = useId()
  useEffect(() => dialog.current?.showModal(), [])
  return (
    <motion.dialog
      ref={dialog}
      aria-labelledby={id}
      onCancel={(event) => {
        // Un <input type="file"> también emite "cancel", y sube hasta aquí.
        if (event.target !== event.currentTarget) return
        event.preventDefault()
        onClose()
      }}
      onClick={(event) => event.target === event.currentTarget && onClose()}
      initial={{ y: '100%' }}
      animate={{ y: 0 }}
      exit={{ y: '100%' }}
      transition={spring}
      className="mx-auto mt-auto mb-0 max-h-[92dvh] w-full max-w-md overflow-y-auto overscroll-contain rounded-t-3xl bg-surface text-ink backdrop:bg-black/55"
    >
      <div className="safe-bottom space-y-4 px-5 pt-5">
        <header className="flex items-start justify-between gap-3">
          <h2 id={id} className="text-3xl leading-tight">
            {title}
          </h2>
          <button type="button" aria-label="Cerrar" onClick={onClose} className="grid size-11 shrink-0 place-items-center rounded-full bg-raised">
            <X aria-hidden className="size-5" />
          </button>
        </header>
        {children}
      </div>
    </motion.dialog>
  )
}
