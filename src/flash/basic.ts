import { addDays, weekday, WEEKDAYS } from '../lib/domain'
import { anomalies, bookingReport, pendingChanges, searchFields, type FlashCard, type Place, type Rpc, type SearchInput } from '../../supabase/functions/_shared/flash-data'

/**
 * Flash sin IA: reconoce las preguntas más comunes con reglas y consulta los mismos datos.
 * Se usa cuando la función de IA no está configurada, no responde o en la demo.
 */
const plain = (text: string) => text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')

const SPORTS: [string, RegExp][] = [
  ['football', /futbol|futsal|futbolito|\bfut\b|indor/],
  ['basketball', /basquet|basket|baloncesto/],
  ['volleyball', /voley|volei|ecuavoley/],
  ['padel', /padel/],
  ['tennis', /tenis/],
]
const AMENITIES: [string, RegExp][] = [
  ['parking', /parque(o|adero|ar)|estacionamiento|garaje/],
  ['lights', /\bluz\b|luces|iluminad/],
  ['showers', /camerin|vestidor|ducha/],
  ['covered', /techad|cubiert|bajo techo/],
]

export function parseTime(raw: string): string | undefined {
  const text = plain(raw)
  const match = /\b(?:a|para|tipo|desde)?\s*las?\s+(\d{1,2})(?::(\d{2}))?\s*(am|a\.m|pm|p\.m|de la manana|de la tarde|de la noche)?/.exec(text) ?? /\b(\d{1,2})(?::(\d{2}))?\s*(am|a\.m|pm|p\.m|de la manana|de la tarde|de la noche)/.exec(text) ?? /\b(\d{1,2}):(\d{2})()\b/.exec(text)
  if (!match) return
  let hour = Number(match[1])
  const half = match[2] ? Number(match[2]) : /\by media\b/.test(text) ? 30 : 0
  const part = match[3] ?? ''
  if (hour > 23 || half > 59) return
  if (/^p|tarde|noche/.test(part) && hour < 12) hour += 12
  else if (/^a|manana/.test(part) && hour === 12) hour = 0
  // "A las 7" sin más casi siempre es de la tarde: las canchas se llenan a esa hora.
  else if (!part && hour >= 1 && hour <= 6) hour += 12
  else if (!part && hour >= 7 && hour <= 10 && !/manana temprano|temprano/.test(text)) hour += 12
  return `${String(hour).padStart(2, '0')}:${String(half).padStart(2, '0')}`
}

export function parseDate(raw: string, today: string): string {
  // "7 de la mañana" es una hora, no el día siguiente.
  const text = plain(raw).replace(/(de|por|en) la manana/g, '')
  if (/pasado manana/.test(text)) return addDays(today, 2)
  if (/\bmanana\b/.test(text)) return addDays(today, 1)
  const day = WEEKDAYS.findIndex((name) => new RegExp(`\\b${plain(name)}\\b`).test(text))
  if (day >= 0) return addDays(today, (day - weekday(today) + 7) % 7)
  return today
}

export function parseSearch(raw: string, today: string): SearchInput {
  const text = plain(raw)
  const price = /(?:menos de|hasta|maximo|max|bajo)\s*(?:\$|usd)?\s*(\d+)|\$\s*(\d+)/.exec(text)
  const hours = /(\d)\s*(?:horas|h)\b/.exec(text)
  const place = /\ben (?:el |la )?([a-zñ]{4,}(?: [a-zñ]{4,})?)/.exec(text.replace(/\b(hoy|manana|tarde|noche|para|cerca|con|por|hasta|menos|futbol|padel|tenis|basquet|voley)\b/g, '|'))
  return {
    date: parseDate(raw, today),
    time: parseTime(raw),
    minutes: hours ? Math.min(240, Number(hours[1]) * 60) : 60,
    sport: SPORTS.find(([, pattern]) => pattern.test(text))?.[0],
    amenities: AMENITIES.filter(([, pattern]) => pattern.test(text)).map(([key]) => key),
    max_price: price ? Number(price[1] ?? price[2]) : undefined,
    cheapest: /barat|economic|precio bajo/.test(text),
    text: place?.[1],
  }
}

export interface Rules {
  loyalty_matches: number
  coupon_percent: number
  coupon_max_hours: number
  coupon_valid_days: number
  streak_reward_days: number
  streak_reward_tokens: number
  advance: number
  hold_minutes: number
}
const HELP: [RegExp, (rules: Rules, played: number) => string][] = [
  [/cupon|10\s*\+\s*1|gratis/, (r, played) => `Por cada ${r.loyalty_matches} partidos jugados ganas un cupón de ${r.coupon_percent}% para ${r.coupon_max_hours} ${r.coupon_max_hours === 1 ? 'hora' : 'horas'}. Llevas ${played % r.loyalty_matches} de ${r.loyalty_matches}. Dura ${r.coupon_valid_days} días y lo eliges al confirmar una reserva, en canchas que aceptan cupones.`],
  [/ficha|canje/, () => 'Ganas fichas al completar partidos y al mantener tu racha. Se canjean por premios en la página de cada cancha y ves tu saldo en el perfil.'],
  [/racha|mascota/, (r) => `Entra cada día para mantener la llama. Cada ${r.streak_reward_days} días seguidos ganas ${r.streak_reward_tokens} fichas.`],
  [/anticipo|adelanto|comprobante|como (pago|se paga|reservo)/, (r) => `Al reservar pagas un anticipo, normalmente del ${r.advance}%, y subes el comprobante antes de ${r.hold_minutes} minutos. El resto lo pagas en la cancha.`],
  [/cancelar|cancelo/, () => 'Abre Reservas, elige la reserva y toca Cancelar. Si ya pagaste el anticipo, habla con el anfitrión por el chat.'],
  [/verific/, () => 'Confirma tu correo y tu celular con el código que te enviamos. Lo haces una sola vez y ya puedes reservar.'],
  [/torneo|equipo|amigo/, () => 'En la pestaña Equipos creas tu equipo, invitas con un enlace y entras a torneos.'],
]

export async function answerPlayer(rpc: Rpc, question: string, ctx: { today: string; rules: Rules; played: number; place: Place | null }): Promise<{ text: string; cards: FlashCard[] }> {
  const text = plain(question)
  const help = HELP.find(([pattern]) => pattern.test(text))
  if (help) return { text: help[1](ctx.rules, ctx.played), cards: [] }
  const input = parseSearch(question, ctx.today)
  if (!input.sport && !input.time && !/cancha|busco|jugar|reserv|cerca|barat|libre|hoy|manana|donde/.test(text)) {
    return { text: 'Dime qué deporte, qué día y a qué hora quieres jugar. Por ejemplo: fútbol mañana a las 7 pm.', cards: [] }
  }
  // Si no hay nada: mañana (de noche ya no quedan horas para hoy) y, después, otras zonas.
  const later = { date: addDays(ctx.today, 1) }
  const attempts: Partial<SearchInput>[] = [{}, ...(input.date === ctx.today ? [later] : [])]
  if (input.text) attempts.push(...attempts.map((change) => ({ ...change, text: undefined })))
  let card = await searchFields(rpc, input, ctx.place)
  let used: Partial<SearchInput> = {}
  for (const change of attempts.slice(1)) {
    if (card.items.length) break
    used = change
    card = await searchFields(rpc, { ...input, ...change }, ctx.place)
  }
  if (!card.items.length) return { text: 'No encontré canchas libres con eso. Prueba otro día, otra hora o quita algún filtro.', cards: [] }
  const free = card.items.filter((item) => item.free_at_time).length
  const lead = ('text' in used ? `No encontré canchas en «${input.text}», pero sí en otras zonas. ` : '') + (/cerca/.test(text) && !ctx.place ? 'Sin tu ubicación no puedo ordenar por cercanía. ' : '')
  if (used.date) return { text: `${lead}Para hoy ya no queda nada con eso, pero mañana sí. Toca una hora para reservar.`, cards: [card] }
  if (!card.time) return { text: `${lead}Estas canchas tienen horas libres. Toca una hora para reservar.`, cards: [card] }
  return { text: lead + (free ? `Hay ${free} ${free === 1 ? 'cancha libre' : 'canchas libres'} a las ${card.time}. Toca la hora para reservar.` : `A las ${card.time} no queda nada libre. Estas son las horas más próximas.`), cards: [card] }
}

export async function answerAdmin(rpc: Rpc, question: string, today: string): Promise<{ text: string; cards: FlashCard[] }> {
  const text = plain(question)
  if (/anomal|auditor|rar[oa]s?|sospech|seguridad/.test(text)) {
    const card = await anomalies(rpc, /mes/.test(text) ? 30 : 7)
    return { text: card.items.length ? `Encontré ${card.items.length} ${card.items.length === 1 ? 'señal' : 'señales'} para revisar en los últimos ${card.days} días.` : `Nada raro en los últimos ${card.days} días.`, cards: card.items.length ? [card] : [] }
  }
  if (/pendient|solicitud|consenso|vota/.test(text)) {
    const card = await pendingChanges(rpc)
    return { text: card.items.length ? `Hay ${card.items.length} ${card.items.length === 1 ? 'votación abierta' : 'votaciones abiertas'}. Se vota en la sección Consenso.` : 'No hay votaciones abiertas.', cards: card.items.length ? [card] : [] }
  }
  if (/actividad|vacia|baja|menos/.test(text)) {
    const card = await bookingReport(rpc, addDays(today, -29), today, 'low_activity')
    return { text: 'Ocupación de los últimos 30 días, de la menos a la más usada.', cards: [card] }
  }
  if (/hoy|semana|mes|reserva|resumen|reporte/.test(text)) {
    const past = /pasad|ultim/.test(text)
    const [from, to] = /\bhoy\b/.test(text) ? [today, today] : past ? [addDays(today, /mes/.test(text) ? -29 : -6), today] : [today, addDays(today, /mes/.test(text) ? 29 : 6)]
    const card = await bookingReport(rpc, from, to)
    const { bookings, pending, cancelled } = card.report.totals
    return { text: `${bookings} ${bookings === 1 ? 'reserva' : 'reservas'} en el periodo, ${pending} sin anticipo y ${cancelled} ${cancelled === 1 ? 'cancelada' : 'canceladas'}.`, cards: [card] }
  }
  return { text: 'Puedo darte el reporte de hoy o de la semana, las canchas con poca actividad, las votaciones pendientes y las señales raras de la auditoría.', cards: [] }
}
