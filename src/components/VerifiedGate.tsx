import { AnimatePresence } from 'framer-motion'
import { createContext, use, useCallback, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { isFullyVerified, useAuth } from '../auth/AuthProvider'
import { Sheet } from './Sheet'
import { Button } from './ui'

type Guard = (actionLabel: string, action: () => void) => void
const GuardContext = createContext<Guard | null>(null)

/**
 * `guard('reservar una cancha', () => ...)` ejecuta la acción solo si correo y celular están
 * verificados. Es una ayuda visual: el bloqueo real lo hace private.require_verified() en SQL.
 */
export function useGuard(): Guard {
  const guard = use(GuardContext)
  if (!guard) throw new Error('useGuard necesita <VerifiedGate>')
  return guard
}

export function VerifiedGate({ children }: { children: ReactNode }) {
  const { profile } = useAuth()
  const navigate = useNavigate()
  const [blocked, setBlocked] = useState<string | null>(null)
  const guard = useCallback<Guard>((label, action) => (isFullyVerified(profile) ? action() : setBlocked(label)), [profile])
  const missing = [!profile?.email_verified && 'tu correo', !profile?.phone_verified && 'tu celular'].filter(Boolean)
  return (
    <GuardContext value={guard}>
      {children}
      <AnimatePresence>
        {blocked && (
          <Sheet title={`Verifica ${missing.join(' y ')} para ${blocked}`} onClose={() => setBlocked(null)}>
            <p className="text-muted">Así cada reserva y cada equipo tienen detrás a una persona real. Toma un minuto.</p>
            <Button
              className="w-full"
              onClick={() => {
                setBlocked(null)
                navigate('/verificar')
              }}
            >
              Verificar ahora
            </Button>
            <Button variant="secondary" className="w-full" onClick={() => setBlocked(null)}>
              Más tarde
            </Button>
          </Sheet>
        )}
      </AnimatePresence>
    </GuardContext>
  )
}
