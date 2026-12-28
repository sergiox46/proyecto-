import { AnimatePresence, motion } from 'framer-motion'
import { ShieldCheck } from 'lucide-react'
import { createContext, use, useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { isFullyVerified, useAuth } from '../auth/AuthProvider'
import { Button, spring } from './ui'

type Guard = (actionLabel: string, action: () => void) => void
const GuardContext = createContext<Guard | null>(null)

/**
 * `guard('reservar una cancha', () => ...)` ejecuta la acción solo si correo y celular están
 * verificados. Es una ayuda visual: el bloqueo real lo hace private.is_verified() en RLS.
 */
export function useGuard(): Guard {
  const guard = use(GuardContext)
  if (!guard) throw new Error('useGuard necesita <VerifiedGate>')
  return guard
}

export function VerifiedGate({ children }: { children: ReactNode }) {
  const { profile } = useAuth()
  const [blocked, setBlocked] = useState<string | null>(null)
  const guard = useCallback<Guard>(
    (label, action) => (isFullyVerified(profile) ? action() : setBlocked(label)),
    [profile],
  )
  return (
    <GuardContext value={guard}>
      {children}
      <AnimatePresence>{blocked && <BlockedSheet action={blocked} onClose={() => setBlocked(null)} />}</AnimatePresence>
    </GuardContext>
  )
}

function BlockedSheet({ action, onClose }: { action: string; onClose: () => void }) {
  const { profile } = useAuth()
  const navigate = useNavigate()
  const dialog = useRef<HTMLDialogElement>(null)
  const missing = [!profile?.email_verified && 'tu correo', !profile?.phone_verified && 'tu celular'].filter(Boolean)

  // <dialog> nativo: trae foco atrapado, Escape y fondo inerte.
  useEffect(() => dialog.current?.showModal(), [])

  return (
    <motion.dialog
      ref={dialog}
      aria-labelledby="gate-title"
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onClick={(event) => event.target === event.currentTarget && onClose()}
      initial={{ y: '100%' }}
      animate={{ y: 0 }}
      exit={{ y: '100%' }}
      transition={spring}
      className="mx-auto mt-auto mb-0 w-full max-w-md rounded-t-3xl bg-surface text-ink backdrop:bg-black/55"
    >
      <div className="safe-bottom space-y-4 px-6 pt-7">
        <ShieldCheck aria-hidden className="size-9 text-bib" />
        <h2 id="gate-title" className="text-3xl leading-tight">
          Verifica {missing.join(' y ')} para {action}
        </h2>
        <p className="text-muted">Así cada reserva y cada equipo tienen detrás a una persona real. Toma un minuto.</p>
        <Button
          className="w-full"
          onClick={() => {
            onClose()
            navigate('/verificar')
          }}
        >
          Verificar ahora
        </Button>
        <Button variant="secondary" className="w-full" onClick={onClose}>
          Más tarde
        </Button>
      </div>
    </motion.dialog>
  )
}
