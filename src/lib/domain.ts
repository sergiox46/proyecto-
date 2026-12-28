import type { Json } from './database.types'

export const SPORTS = {
  football: 'Fútbol', basketball: 'Básquetbol', volleyball: 'Voleibol', padel: 'Pádel', tennis: 'Tenis', other: 'Otro',
} as const
export const SURFACES = {
  synthetic: 'Sintético', natural: 'Césped natural', cement: 'Cemento', wood: 'Madera', clay: 'Arcilla', sand: 'Arena', other: 'Otra',
} as const
export const LINKS = {
  instagram: 'Instagram', facebook: 'Facebook', tiktok: 'TikTok', whatsapp: 'WhatsApp', website: 'Sitio web', maps: 'Google Maps',
} as const
export const BOOKING_STATUS = {
  pending_advance: 'Falta el anticipo', confirmed: 'Confirmada', completed: 'Jugada', cancelled: 'Cancelada',
} as const
export const WEEKDAYS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']
export const ACCENTS = { bib: 'Ámbar', sky: 'Celeste', violet: 'Violeta', rose: 'Rosa', gold: 'Dorado', turf: 'Verde' } as const

export const label = (map: Record<string, string>, key: string) => map[key] ?? key
export const options = (map: Record<string, string>) => Object.entries(map).map(([value, text]) => ({ value, label: text }))

export const photosOf = (json: Json): string[] => (Array.isArray(json) ? json.filter((item) => typeof item === 'string') : [])
export function linksOf(json: Json): [keyof typeof LINKS, string][] {
  if (!json || typeof json !== 'object' || Array.isArray(json)) return []
  return Object.entries(json).filter(([key, url]) => key in LINKS && typeof url === 'string' && url.startsWith('https://')) as [keyof typeof LINKS, string][]
}

const usd = new Intl.NumberFormat('es-EC', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, trailingZeroDisplay: 'stripIfInteger' })
export const money = (value: number) => usd.format(value)
export const km = (value: number) => (value < 1 ? `A ${Math.max(50, Math.round(value * 20) * 50)} m de ti` : `A ${value.toFixed(value < 10 ? 1 : 0)} km de ti`)

// Las fechas "AAAA-MM-DD" son días de calendario: se tratan en UTC para que no salten de día.
const toDate = (iso: string) => new Date(`${iso}T00:00:00Z`)
export const addDays = (iso: string, days: number) => new Date(toDate(iso).getTime() + days * 86_400_000).toISOString().slice(0, 10)
export const weekday = (iso: string) => toDate(iso).getUTCDay()
export const formatDay = (iso: string, style: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' }) =>
  toDate(iso).toLocaleDateString('es', { ...style, timeZone: 'UTC' })
export const hhmm = (time: string) => time.slice(0, 5)
export const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))
export const fromMinutes = (total: number) => `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`

/** Día y minuto actuales en la zona horaria de la plataforma, no en la del teléfono. */
export function platformNow(timezone: string, at = new Date()): { day: string; minute: number } {
  const text = at.toLocaleString('sv-SE', { timeZone: timezone })
  return { day: text.slice(0, 10), minute: minutes(text.slice(11, 16)) }
}

export function timeAgo(iso: string, now = Date.now()): string {
  const mins = Math.round((now - new Date(iso).getTime()) / 60_000)
  if (mins < 1) return 'ahora'
  if (mins < 60) return `hace ${mins} min`
  if (mins < 1440) return `hace ${Math.round(mins / 60)} h`
  return new Date(iso).toLocaleDateString('es', { day: 'numeric', month: 'short' })
}

interface Span {
  start: number
  end: number
}
/** Horas de inicio posibles cada 30 minutos para la duración pedida. */
export function startSlots(open: Span | null, busy: Span[], duration: number, notBefore = 0): { minute: number; free: boolean }[] {
  if (!open) return []
  const slots = []
  for (let minute = Math.ceil(open.start / 30) * 30; minute + duration <= open.end; minute += 30) {
    if (minute <= notBefore) continue
    slots.push({ minute, free: !busy.some((taken) => minute < taken.end && minute + duration > taken.start) })
  }
  return slots
}

export type Tier = 'bronze' | 'silver' | 'gold' | 'legend'
export const TIER_NAMES: Record<Tier, string> = { bronze: 'Bronce', silver: 'Plata', gold: 'Oro', legend: 'Leyenda' }
export const tierOf = (level: number): Tier => (level >= 12 ? 'legend' : level >= 8 ? 'gold' : level >= 4 ? 'silver' : 'bronze')
/** Mismo cálculo que private.level_for() en SQL. */
export function levelProgress(xp: number, level: number): { fraction: number; missing: number } {
  const from = 100 * (level - 1) ** 2
  const to = 100 * level ** 2
  return { fraction: Math.min(1, Math.max(0, (xp - from) / (to - from))), missing: Math.max(0, to - xp) }
}

export interface MatchRow {
  home_team_id: string | null
  away_team_id: string | null
  home_score: number | null
  away_score: number | null
}
export function standings(teamIds: string[], matches: MatchRow[]) {
  const table = new Map(teamIds.map((id) => [id, { id, played: 0, won: 0, drawn: 0, lost: 0, goalsFor: 0, goalsAgainst: 0, points: 0 }]))
  for (const match of matches) {
    if (match.home_score === null || match.away_score === null) continue
    for (const [id, scored, conceded] of [
      [match.home_team_id, match.home_score, match.away_score],
      [match.away_team_id, match.away_score, match.home_score],
    ] as const) {
      const row = id && table.get(id)
      if (!row) continue
      row.played++
      row.goalsFor += scored
      row.goalsAgainst += conceded
      if (scored > conceded) row.won++
      else if (scored === conceded) row.drawn++
      else row.lost++
      row.points = row.won * 3 + row.drawn
    }
  }
  return [...table.values()].sort(
    (a, b) => b.points - a.points || b.goalsFor - b.goalsAgainst - (a.goalsFor - a.goalsAgainst) || b.goalsFor - a.goalsFor || a.id.localeCompare(b.id),
  )
}
