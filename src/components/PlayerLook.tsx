import { Check, Lock } from 'lucide-react'
import { useState } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { must, useAction, useData } from '../lib/data'
import { getLevelTheme, LEVEL_THEMES, type LevelTheme } from '../lib/levels'
import { db } from '../lib/supabase'
import { Load, Section } from './blocks'
import { FailureNotice } from './ui'

const TEASE: Record<string, string> = {
  silver: 'Sube a Plata para sacarle brillo a tu perfil. Nada que unos partidos no arreglen.',
  gold: 'Sube a Oro para desbloquear este brillo. El banco no reparte medallas.',
  legend: 'Solo para leyendas. Sigue jugando: algún día contarás cómo lo lograste.',
}

/** Colores del perfil. Los de un rango superior se ven, pero no se pueden usar: el servidor también lo comprueba. */
export function LevelColors() {
  const { profile, refreshProfile } = useAuth()
  const { busy, failure, run } = useAction()
  const [locked, setLocked] = useState<LevelTheme | null>(null)
  if (!profile) return null
  const pick = (theme: LevelTheme) => {
    if (profile.level < theme.minLevel) return setLocked(theme)
    setLocked(null)
    void run(theme.key, async () => { await must(db.rpc('set_profile_color', { p_color: theme.key })); await refreshProfile() })
  }
  return (
    <Section title="Color de tu perfil">
      <div role="group" aria-label="Color de tu perfil" className="grid grid-cols-2 gap-3">
        {LEVEL_THEMES.map((theme) => {
          const open = profile.level >= theme.minLevel
          const active = profile.accent_color === theme.key
          return (
            <button key={theme.key} type="button" aria-pressed={active} disabled={!!busy} onClick={() => pick(theme)}
              className={`space-y-2 rounded-2xl border-2 bg-surface p-3 text-left ${active ? `${theme.border} shadow-lg ${theme.glow}` : 'border-line'}`}>
              <span aria-hidden className={`grid h-10 place-items-center rounded-lg bg-gradient-to-r ${theme.primary} ${open ? '' : 'opacity-45'}`}>
                {active && <Check className="size-5 text-slate-950" />}
                {!open && <Lock className="size-5 text-white" />}
              </span>
              <span className="block">
                <strong className="block">{theme.tier}</strong>
                <span className="text-sm text-muted">{open ? theme.description : `Bloqueado hasta el nivel ${theme.minLevel}`}</span>
              </span>
            </button>
          )
        })}
      </div>
      <p role="status" className="font-medium text-amber-ink empty:hidden">{locked && `${TEASE[locked.key]} Te faltan ${locked.minLevel - profile.level} ${locked.minLevel - profile.level === 1 ? 'nivel' : 'niveles'}.`}</p>
      <FailureNotice failure={failure} />
    </Section>
  )
}

const useGear = () => {
  const { profile } = useAuth()
  return useData(`gear:${profile?.sports}:${profile?.matches_played}:${profile?.level}`, () => must(db.rpc('my_gear')))
}
export type GearItem = NonNullable<ReturnType<typeof useGear>['data']>[number]

/** Inventario del avatar: se equipan hasta 3 accesorios ganados. */
export function PlayerGear() {
  const { profile, refreshProfile } = useAuth()
  const gear = useGear()
  const { busy, failure, run } = useAction()
  if (!profile) return null
  const equipped = profile.equipped_gear
  const toggle = (id: string) =>
    run(id, async () => {
      await must(db.rpc('equip_gear', { p_ids: equipped.includes(id) ? equipped.filter((item) => item !== id) : [...equipped, id] }))
      await refreshProfile()
    })
  return (
    <Section title="Accesorios de tu avatar" action={<span className="text-muted">{equipped.length} de 3</span>}>
      <Load from={gear}>
        {(items) => (
          <ul className="grid grid-cols-2 gap-2">
            {items.map((item) => {
              const on = equipped.includes(item.id)
              const full = !on && equipped.length >= 3
              return (
                <li key={item.id}>
                  <button type="button" aria-pressed={on} disabled={!item.unlocked || full || !!busy} onClick={() => void toggle(item.id)}
                    className={`flex size-full min-h-14 items-center gap-2.5 rounded-xl border px-3 py-2 text-left ${on ? 'border-amber bg-amber/15' : item.unlocked ? 'border-line bg-surface' : 'border-dashed border-line'} ${full && item.unlocked ? 'opacity-60' : ''}`}>
                    <span aria-hidden className={`text-2xl ${item.unlocked ? '' : 'opacity-40 grayscale'}`}>{item.badge}</span>
                    <span className="min-w-0 flex-1 leading-tight">
                      <span className="block font-semibold">{item.label}</span>
                      <span className="text-sm text-muted">{!item.unlocked ? <><span className="sr-only">Bloqueado. </span>{item.hint}</> : on ? 'Puesto' : full ? 'Quita uno primero' : 'Equipar'}</span>
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </Load>
      <FailureNotice failure={failure} />
    </Section>
  )
}

/** Accesorios puestos y nivel, bajo el avatar. */
export function EquippedGear() {
  const { profile } = useAuth()
  const gear = useGear()
  if (!profile) return null
  const items = gear.data?.filter((item) => profile.equipped_gear.includes(item.id)) ?? []
  return (
    <p className="mb-2 flex items-center justify-center gap-2">
      <span className={`rounded-full px-2.5 py-0.5 text-sm font-bold ${getLevelTheme(profile.level).badgeBg}`}>Nivel {profile.level}</span>
      {items.map((item) => <span key={item.id} role="img" aria-label={item.label} className="grid size-9 place-items-center rounded-full bg-black/30 text-xl">{item.badge}</span>)}
    </p>
  )
}
