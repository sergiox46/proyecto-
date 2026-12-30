import { AnimatePresence, motion } from 'framer-motion'
import { Fingerprint, LockKeyhole, ShieldCheck } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { useAuth } from '../../auth/AuthProvider'
import { AuthFailure } from '../../auth/errors'
import { Load, Page } from '../../components/blocks'
import { Button, FailureNotice, Field } from '../../components/ui'
import { must, useAction, useData } from '../../lib/data'
import { hasPasskey, registerPasskey, verifyPasskey } from '../../lib/passkey'
import { db } from '../../lib/supabase'

export interface AdminStatus {
  unlocked: boolean
  has_pin: boolean
  has_passkey_session: boolean
  locked_until: string | null
  simulation_allowed: boolean
}
export const adminStatus = async () => (await must(db.rpc('admin_status'))) as unknown as AdminStatus | null

/**
 * Doble acceso: passkey (biometría) + PIN. Esta pantalla solo recoge los datos: quien decide es
 * admin_unlock() en la base de datos, que abre el panel 30 min para esta sesión. Cambiar el estado
 * de React desde la consola no da acceso a nada, porque todo el RLS de admin exige ese desbloqueo.
 *
 * isDevMode solo muestra el botón de simulación. El servidor lo rechaza salvo que el seed local
 * haya activado security_flags.allow_simulated_biometrics.
 */
export function AdminSecurityGate({ onVerified, isDevMode = false, title = 'Acceso de administración', subtitle = 'Confirma que eres tú con tu biometría y tu PIN personal.' }: {
  onVerified: () => void
  isDevMode?: boolean
  title?: ReactNode & string
  subtitle?: string
}) {
  const { user } = useAuth()
  const gate = useData('admin-gate', async () => {
    let status = await adminStatus()
    // Entrar siempre pide la doble verificación, aunque la app se cerrara sin alcanzar a bloquear.
    if (status?.unlocked) {
      await must(db.rpc('admin_lock'))
      status = await adminStatus()
    }
    return { status, enrolled: await hasPasskey().catch(() => false) }
  })
  const [simulated, setSimulated] = useState(false)
  const [pin, setPin] = useState('')
  const [repeat, setRepeat] = useState('')
  const [now, setNow] = useState(Date.now)
  const { busy, failure, run } = useAction()
  const status = gate.data?.status
  const lockedFor = status?.locked_until ? Math.ceil((new Date(status.locked_until).getTime() - now) / 1000) : 0

  useEffect(() => {
    if (!status?.locked_until) return
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [status?.locked_until])

  const biometrics = (enroll: boolean) =>
    run('passkey', async () => {
      if (enroll) await registerPasskey()
      await verifyPasskey(user!.id)
      await gate.reload()
    })
  const unlock = () =>
    run('pin', async () => {
      if (!status?.has_pin && pin !== repeat) throw new AuthFailure('Los dos PIN no coinciden.', 'pin_mismatch')
      const next = (await must(db.rpc('admin_unlock', { p_pin: pin, p_simulate_biometrics: simulated }))) as unknown as AdminStatus
      setPin('')
      setRepeat('')
      if (next.unlocked) return onVerified()
      setNow(Date.now())
      await gate.reload()
      throw new AuthFailure(next.locked_until ? 'Demasiados intentos. El acceso quedó bloqueado un momento.' : 'PIN incorrecto.', 'wrong_pin')
    })
  const digits = (value: string) => value.replace(/\D/g, '').slice(0, 6)
  const pinProps = { type: 'password', inputMode: 'numeric', autoComplete: 'off', maxLength: 6, required: true } as const

  return (
    <Page title={title} back>
      <Load from={gate}>
        {({ status: current, enrolled }) => {
          if (!current) return <p>Tu cuenta no tiene acceso a esta sección.</p>
          const biometricsDone = current.has_passkey_session || simulated
          return (
            <div className="mx-auto max-w-sm space-y-6">
              <p className="text-muted">{subtitle}</p>
              <ol className="grid grid-cols-2 gap-3">
                {[{ Icon: Fingerprint, text: 'Biometría', done: biometricsDone }, { Icon: LockKeyhole, text: 'PIN', done: false }].map(({ Icon, text, done }) => (
                  <li key={text} className={`flex items-center gap-2.5 rounded-xl border p-3 font-medium ${done ? 'border-ok text-ok' : 'border-line'}`}>
                    {done ? <ShieldCheck aria-hidden className="size-5" /> : <Icon aria-hidden className="size-5" />} {text}{done && <span className="sr-only">, lista</span>}
                  </li>
                ))}
              </ol>
              <AnimatePresence mode="wait" initial={false}>
                {!biometricsDone ? (
                  <motion.div key="bio" initial={{ opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -16 }} className="space-y-3">
                    <Button className="w-full" busy={busy === 'passkey'} onClick={() => biometrics(!enrolled)}>
                      <Fingerprint aria-hidden className="size-5" /> {enrolled ? 'Usar mi huella o rostro' : 'Registrar mi huella o rostro'}
                    </Button>
                    {isDevMode && current.simulation_allowed && <Button variant="secondary" className="w-full" onClick={() => setSimulated(true)}>Simular biometría (solo desarrollo local)</Button>}
                  </motion.div>
                ) : (
                  <motion.form key="pin" initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 16 }} className="space-y-4" onSubmit={(event) => { event.preventDefault(); void unlock() }}>
                    <Field {...pinProps} label={current.has_pin ? 'Tu PIN de 6 dígitos' : 'Crea tu PIN de 6 dígitos'} hint={current.has_pin ? undefined : 'Es personal: no lo compartas con otros administradores.'} value={pin} onChange={(event) => setPin(digits(event.target.value))} />
                    {!current.has_pin && <Field {...pinProps} label="Repite el PIN" value={repeat} onChange={(event) => setRepeat(digits(event.target.value))} />}
                    <Button type="submit" className="w-full" busy={busy === 'pin'} disabled={pin.length !== 6 || lockedFor > 0}>
                      {lockedFor > 0 ? `Espera ${lockedFor} s` : 'Entrar al panel'}
                    </Button>
                  </motion.form>
                )}
              </AnimatePresence>
              <FailureNotice failure={failure} />
            </div>
          )
        }}
      </Load>
    </Page>
  )
}
