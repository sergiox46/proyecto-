import { motion } from 'framer-motion'
import { Sparkles } from 'lucide-react'
import { useState } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { must, useAction } from '../lib/data'
import { db } from '../lib/supabase'
import { SportsPicker } from './SportsPicker'
import { Button, FailureNotice, Field } from './ui'

const TITLES = ['¿Qué deportes juegas?', '¿Dónde juegas?', '¿Qué edad tienes?']

/** Tres preguntas de Flash para quien empieza. No bloquea la app: se puede dejar para después. */
export function FlashOnboarding() {
  const { user, profile, refreshProfile } = useAuth()
  const [step, setStep] = useState(0)
  const [sports, setSports] = useState<string[]>(profile?.sports ?? [])
  const [location, setLocation] = useState('')
  const [age, setAge] = useState('')
  const { busy, failure, run } = useAction()
  const last = step === TITLES.length - 1
  const skip = () => run('skip', async () => { await must(db.from('profiles').update({ onboarding_completed: true }).eq('id', user!.id)); await refreshProfile() })
  return (
    <section aria-label="Configuración inicial con Flash" className="rounded-3xl border border-amber/30 bg-surface p-5">
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault()
          if (!last) return setStep(step + 1)
          void run('save', async () => {
            await must(db.rpc('save_player_setup', { p_sports: sports, p_location: location, p_age: age ? Number(age) : undefined }))
            await refreshProfile()
          })
        }}
      >
        <div className="flex items-center gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-amber/15 text-amber-ink"><Sparkles aria-hidden className="size-5" /></span>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-amber-ink">Flash, paso {step + 1} de {TITLES.length}</p>
            <h2 className="text-2xl leading-tight">{TITLES[step]}</h2>
          </div>
        </div>
        <motion.div key={step} initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.2 }} className="space-y-4">
          {step === 0 && <>
            <p className="text-muted">Elige uno o varios. Salen primero en Inicio y desbloquean accesorios para tu avatar.</p>
            <SportsPicker value={sports} onChange={setSports} />
          </>}
          {step === 1 && <Field label="Ciudad, municipio o zona" maxLength={80} autoComplete="address-level2" placeholder="Ej. San Marcos, Ciudad de Guatemala" hint="Opcional. La tendrás a mano para buscar canchas." value={location} onChange={(event) => setLocation(event.target.value)} />}
          {step === 2 && <Field label="Tu edad" type="number" inputMode="numeric" min={10} max={99} placeholder="Ej. 18" hint="Opcional. Otros jugadores no la ven." value={age} onChange={(event) => setAge(event.target.value)} />}
        </motion.div>
        <FailureNotice failure={failure} />
        <div className="flex gap-3">
          <Button variant="secondary" className="flex-1" busy={busy === 'skip'} disabled={!!busy} onClick={() => (step ? setStep(step - 1) : void skip())}>{step ? 'Atrás' : 'Ahora no'}</Button>
          <Button type="submit" variant={last ? 'amber' : 'primary'} className="flex-1" busy={busy === 'save'} disabled={!!busy || !sports.length}>{last ? 'Guardar' : 'Siguiente'}</Button>
        </div>
      </form>
    </section>
  )
}
