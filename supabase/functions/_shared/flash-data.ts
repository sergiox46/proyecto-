// Lo que Flash puede consultar. Lo comparten la Edge Function (con IA) y el modo básico de la app (sin IA).
// Todo son lecturas con la sesión de quien pregunta: la base de datos decide qué puede ver cada rol.

export const SPORT_KEYS = ['football', 'basketball', 'volleyball', 'padel', 'tennis', 'other'] as const
export const AMENITY_KEYS = ['parking', 'lights', 'showers', 'covered'] as const
export const DRAFT_ACTIONS = ['UPDATE_SETTINGS', 'GRANT_ADMIN', 'REMOVE_ADMIN', 'DELETE_USER'] as const
/** Ajustes que se pueden proponer, con su rango. */
export const SETTING_RANGES = {
  membership_price_usd: [0, 100_000],
  membership_duration_days: [1, 3650],
  default_advance_percentage: [0, 100],
  chatbot_addon_price_usd: [0, 100_000],
  booking_hold_minutes: [1, 10_080],
} as const satisfies Record<string, readonly [number, number]>
export type SettingKey = keyof typeof SETTING_RANGES

export interface FlashField {
  id: string
  name: string
  location: string
  city: string
  sport: string
  surface_type: string
  price_per_hour: number
  photo: string | null
  distance_km: number | null
  day: string
  minutes: number
  free_at_time: boolean
  free_times: string[]
}
export interface BookingReport {
  from: string
  to: string
  totals: { bookings: number; confirmed: number; completed: number; pending: number; cancelled: number; advances: number; value: number }
  by_day: { day: string; bookings: number }[]
  by_field: { id: string; name: string; city: string; bookings: number; advances: number; occupancy: number; last_played: string | null }[]
}
export interface Anomaly {
  kind: string
  severity: string
  title: string
  detail: string
  events: number
  last_at: string
}
export interface PendingChange {
  id: string
  action_type: string
  target_name: string | null
  payload: Record<string, unknown>
  reason: string
  requested_by_name: string
  approvals: number
  required: number
  i_voted: boolean
  expires_at: string
}
export interface Draft {
  action: (typeof DRAFT_ACTIONS)[number]
  target?: string
  target_name?: string
  payload: Record<string, number>
  reason: string
}
export type FlashCard =
  | { type: 'fields'; time: string | null; items: FlashField[] }
  | { type: 'report'; report: BookingReport; focus: 'summary' | 'low_activity' }
  | { type: 'anomalies'; days: number; items: Anomaly[] }
  | { type: 'changes'; items: PendingChange[] }
  | { type: 'draft'; draft: Draft }

export type Rpc = (name: string, args: Record<string, unknown>) => Promise<unknown>
export type Place = { lat: number; lng: number }

export interface SearchInput {
  date?: string
  time?: string
  minutes?: number
  sport?: string
  text?: string
  max_price?: number
  amenities?: readonly string[]
  cheapest?: boolean
}

const isDate = (value?: string): value is string => /^\d{4}-\d{2}-\d{2}$/.test(value ?? '') && !Number.isNaN(Date.parse(value!))
const known = <T extends string>(list: readonly T[], value?: string) => list.find((item) => item === value)

export async function searchFields(rpc: Rpc, input: SearchInput, place?: Place | null) {
  const time = /^([01]\d|2[0-3]):[0-5]\d$/.test(input.time ?? '') ? input.time! : null
  const items = (await rpc('flash_search', {
    p_date: isDate(input.date) ? input.date : null,
    p_time: time,
    p_minutes: input.minutes ?? 60,
    p_sport: known(SPORT_KEYS, input.sport) ?? null,
    p_text: input.text?.slice(0, 60) || null,
    p_max_price: input.max_price ?? null,
    p_amenities: (input.amenities ?? []).filter((item) => known(AMENITY_KEYS, item)),
    p_cheapest: !!input.cheapest,
    p_lat: place?.lat ?? null,
    p_lng: place?.lng ?? null,
  })) as FlashField[]
  return { type: 'fields', time, items } satisfies FlashCard
}

export async function bookingReport(rpc: Rpc, from?: string, to?: string, focus: 'summary' | 'low_activity' = 'summary') {
  const report = (await rpc('admin_booking_report', { p_from: isDate(from) ? from : null, p_to: isDate(to) ? to : null })) as BookingReport
  return { type: 'report', report, focus } satisfies FlashCard
}
export async function anomalies(rpc: Rpc, days = 7) {
  return { type: 'anomalies', days, items: (await rpc('admin_anomalies', { p_days: days })) as Anomaly[] } satisfies FlashCard
}
export async function pendingChanges(rpc: Rpc) {
  return { type: 'changes', items: (await rpc('admin_pending_changes', {})) as PendingChange[] } satisfies FlashCard
}

/** Sin correo ni teléfono: esta lista puede llegar a la IA. */
export async function findUsers(rpc: Rpc, query: string) {
  const rows = (await rpc('admin_search_users', { p_query: query.slice(0, 80) })) as { id: string; full_name: string | null; username: string | null; role: string }[]
  return rows.slice(0, 8).map(({ id, full_name, username, role }) => ({ id, full_name, username, role }))
}

/**
 * Prepara un borrador. NO guarda nada: la persona lo revisa, escribe su PIN y entonces la app llama a
 * admin_request_change(). El nombre de la cuenta sale de la base de datos, nunca de lo que diga la IA.
 */
export async function draftChange(rpc: Rpc, input: { action: string; username?: string; settings?: readonly { key: string; value: number }[]; reason: string }) {
  const action = known(DRAFT_ACTIONS, input.action)
  if (!action) throw new Error('Acción no válida')
  const reason = input.reason.trim().slice(0, 500)
  if (reason.length < 5) throw new Error('Falta el motivo (mínimo 5 letras)')
  if (action === 'UPDATE_SETTINGS') {
    const payload: Record<string, number> = {}
    for (const { key, value } of input.settings ?? []) {
      if (!Object.hasOwn(SETTING_RANGES, key)) throw new Error(`El ajuste ${key} no se puede proponer`)
      const [min, max] = SETTING_RANGES[key as SettingKey]
      if (!(value >= min && value <= max)) throw new Error(`${key} debe estar entre ${min} y ${max}`)
      payload[key] = value
    }
    if (!Object.keys(payload).length) throw new Error('Indica qué ajuste cambiar y su nuevo valor')
    return { type: 'draft', draft: { action, payload, reason } } satisfies FlashCard
  }
  const username = input.username?.replace(/^@/, '').toLowerCase()
  const user = username ? (await findUsers(rpc, username)).find((row) => row.username?.toLowerCase() === username) : undefined
  if (!user) throw new Error('No encontré esa cuenta. Busca primero su @usuario exacto.')
  return { type: 'draft', draft: { action, target: user.id, target_name: user.full_name ?? `@${user.username}`, payload: {}, reason } } satisfies FlashCard
}
