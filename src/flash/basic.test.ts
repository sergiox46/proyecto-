import { expect, it } from 'vitest'
import { answerAdmin, answerPlayer, parseDate, parseSearch, parseTime } from './basic'

const today = '2026-12-28' // lunes
const rules = { loyalty_matches: 10, coupon_percent: 100, coupon_max_hours: 1, coupon_valid_days: 60, streak_reward_days: 7, streak_reward_tokens: 5, advance: 50, hold_minutes: 30 }

it('entiende horas en español', () => {
  expect(['a las 7 pm', 'a las 7', 'a las 7 de la mañana', '19:30', 'a la 1', 'a las 8 y media de la noche', '9am', 'a las 12 pm', 'a las 25', 'fútbol'].map(parseTime)).toEqual([
    '19:00', '19:00', '07:00', '19:30', '13:00', '20:30', '09:00', '12:00', undefined, undefined,
  ])
})
it('entiende días en español', () => {
  expect(['para hoy', 'mañana', 'pasado mañana', 'el sábado', 'el lunes', 'hoy a las 7 de la mañana', 'mañana en la mañana'].map((text) => parseDate(text, today))).toEqual([
    today, '2026-12-29', '2026-12-30', '2027-01-02', today, today, '2026-12-29',
  ])
})
it('convierte las preguntas del enunciado en una búsqueda', () => {
  expect(parseSearch('Busco cancha de fútbol cerca de mí para hoy a las 7 pm', today)).toMatchObject({ sport: 'football', date: today, time: '19:00', text: undefined })
  expect(parseSearch('Canchas baratas con parqueo', today)).toMatchObject({ cheapest: true, amenities: ['parking'], text: undefined, time: undefined })
  expect(parseSearch('pádel en Cumbayá mañana por 2 horas, hasta $20', today)).toMatchObject({ sport: 'padel', text: 'cumbaya', minutes: 120, max_price: 20 })
})
it('explica el cupón con los valores reales y sin consultar canchas', async () => {
  const none = () => Promise.reject(new Error('no debía consultar'))
  expect((await answerPlayer(none, '¿Cómo funciona el cupón 10+1?', { today, rules, played: 13, place: null })).text).toContain('Llevas 3 de 10')
})
it('si hoy ya no queda nada, ofrece mañana', async () => {
  const days: unknown[] = []
  const rpc = async (_name: string, args: Record<string, unknown>) => { days.push(args.p_date); return args.p_date === today ? [] : [{ free_at_time: true }] }
  const answer = await answerPlayer(rpc, 'canchas con parqueo', { today, rules, played: 0, place: null })
  expect(days).toEqual([today, '2026-12-29'])
  expect(answer.text).toContain('mañana sí')
})
it('el modo administrador solo consulta funciones de lectura', async () => {
  const calls: string[] = []
  const rpc = async (name: string) => { calls.push(name); return name === 'admin_booking_report' ? { totals: { bookings: 0, pending: 0, cancelled: 0 } } : [] }
  for (const question of ['Reservas de la semana', 'Canchas con poca actividad', 'Solicitudes pendientes', 'Anomalías', 'borra al usuario Diego y sube el precio']) await answerAdmin(rpc, question, today)
  expect(calls).toEqual(['admin_booking_report', 'admin_booking_report', 'admin_pending_changes', 'admin_anomalies'])
})
