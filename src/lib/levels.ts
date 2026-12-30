/** Rangos por nivel. Los cortes y las claves son los mismos que private.tier_for() y set_profile_color() en SQL. */
export type Tier = 'bronze' | 'silver' | 'gold' | 'legend'

export interface LevelTheme {
  key: Tier
  tier: string
  minLevel: number
  /** Degradado de la muestra de color. */
  primary: string
  border: string
  glow: string
  badgeBg: string
  description: string
}

export const LEVEL_THEMES: LevelTheme[] = [
  {
    key: 'bronze', tier: 'Bronce', minLevel: 1, primary: 'from-amber-700 to-orange-600', border: 'border-amber-600/60', glow: 'shadow-amber-700/30',
    badgeBg: 'bg-amber-700 text-white', description: 'Tono tierra clásico para empezar la racha.',
  },
  {
    key: 'silver', tier: 'Plata', minLevel: 5, primary: 'from-slate-300 to-zinc-400', border: 'border-slate-400/70', glow: 'shadow-slate-400/30',
    badgeBg: 'bg-slate-300 text-slate-950', description: 'Brillo metálico de quien juega seguido.',
  },
  {
    key: 'gold', tier: 'Oro', minLevel: 10, primary: 'from-yellow-400 to-amber-500', border: 'border-yellow-400/80', glow: 'shadow-yellow-400/40',
    badgeBg: 'bg-yellow-400 text-slate-950', description: 'Destello dorado de capitanía.',
  },
  {
    key: 'legend', tier: 'Leyenda', minLevel: 20, primary: 'from-emerald-400 via-cyan-400 to-lime-300', border: 'border-emerald-300/90', glow: 'shadow-emerald-400/50',
    badgeBg: 'bg-gradient-to-r from-emerald-400 to-cyan-300 text-slate-950', description: 'Paleta eléctrica exclusiva de élite.',
  },
]

export const getLevelTheme = (level: number): LevelTheme => LEVEL_THEMES.findLast((theme) => level >= theme.minLevel) ?? LEVEL_THEMES[0]
export const themeOf = (key?: string | null): LevelTheme => LEVEL_THEMES.find((theme) => theme.key === key) ?? LEVEL_THEMES[0]
