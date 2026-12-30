import { describe, expect, it } from 'vitest'
import { addDays, km, levelProgress, linksOf, platformNow, standings, startSlots, weekday } from './domain'
import { getLevelTheme } from './levels'

describe('startSlots', () => {
  const open = { start: 480, end: 720 } // 8:00 a 12:00
  it('marca ocupados los que se cruzan con otra reserva', () => {
    const slots = startSlots(open, [{ start: 540, end: 600 }], 60)
    expect(slots.filter((slot) => slot.free).map((slot) => slot.minute)).toEqual([480, 600, 630, 660])
  })
  it('no ofrece horas pasadas ni que terminen después del cierre', () => {
    expect(startSlots(open, [], 120, 540).map((slot) => slot.minute)).toEqual([570, 600])
  })
  it('un día cerrado no tiene horarios', () => expect(startSlots(null, [], 60)).toEqual([]))
})

it('las fechas no cambian de día por la zona horaria', () => {
  expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
  expect(weekday('2026-12-28')).toBe(1)
  // 02:30 UTC todavía es el día anterior en Ecuador
  expect(platformNow('America/Guayaquil', new Date('2026-12-28T02:30:00Z'))).toEqual({ day: '2026-12-27', minute: 1290 })
})

it('niveles y alas', () => {
  expect([1, 4, 5, 9, 10, 19, 20].map((level) => getLevelTheme(level).key)).toEqual(['bronze', 'bronze', 'silver', 'silver', 'gold', 'gold', 'legend'])
  expect(levelProgress(250, 2)).toEqual({ fraction: 0.5, missing: 150 })
})

it('tabla de posiciones: puntos y luego diferencia de gol', () => {
  const match = (home: string, away: string, a: number | null, b: number | null) => ({ home_team_id: home, away_team_id: away, home_score: a, away_score: b })
  const table = standings(['x', 'y', 'z'], [match('x', 'y', 1, 0), match('y', 'z', 5, 0), match('z', 'x', 1, 0), match('x', 'y', null, null)])
  expect(table.map((row) => [row.id, row.points])).toEqual([['y', 3], ['x', 3], ['z', 3]])
})

it('distancias legibles y enlaces seguros', () => {
  expect(km(1.23)).toBe('A 1.2 km de ti')
  expect(km(0.31)).toBe('A 300 m de ti')
  expect(linksOf({ instagram: 'https://instagram.com/x', facebook: 'javascript:alert(1)', raro: 'https://x.com' })).toEqual([['instagram', 'https://instagram.com/x']])
})
