import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useState } from 'react'
import { onDemoMessage, type DemoMessage } from '../auth/demoBackend'
import { setDemo, supabaseConfig } from '../config'
import { formatContact } from '../lib/contact'
import { spring } from './ui'

/** Aviso permanente y "bandeja de entrada" del modo de prueba. Solo se carga si está activo. */
export default function TestMode() {
  const [message, setMessage] = useState<DemoMessage | null>(null)
  useEffect(() => onDemoMessage(setMessage), [])
  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-50 mx-auto max-w-md p-3 pt-[max(0.5rem,env(safe-area-inset-top))]">
      <div className="pointer-events-auto rounded-xl border border-line bg-raised shadow-lg">
        <p className="flex items-center justify-between gap-3 px-4 py-2 text-sm">
          <span>
            <strong>Modo de prueba.</strong> No se envía ni se guarda nada real.
          </span>
          {supabaseConfig && (
            <button type="button" className="min-h-8 shrink-0 font-semibold underline" onClick={() => setDemo(false)}>
              Salir
            </button>
          )}
        </p>
        <AnimatePresence>
          {message && (
            <motion.div
              role="status"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={spring}
              className="overflow-hidden"
            >
              <p className="border-t border-line px-4 py-2.5 text-sm">
                {message.channel === 'email' ? 'Correo' : 'SMS'} para {formatContact(message.channel, message.value)}:{' '}
                <strong data-testid="demo-code" className="font-display text-2xl tracking-widest select-all">
                  {message.code}
                </strong>
              </p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}
