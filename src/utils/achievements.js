// Reglas de gamificación: niveles, estadísticas y logros.
import { daysBetween, isPastBooking, todayISO, weekKey, weekendKey } from './date.js';

export const LEVELS = [
  { name: 'Novato', min: 0, emoji: '🌱' },
  { name: 'Titular', min: 3, emoji: '⚽' },
  { name: 'Capitán', min: 10, emoji: '🎖️' },
  { name: 'Leyenda', min: 25, emoji: '🏆' },
];

const active = (list) => list.filter((b) => b.status === 'confirmed');

export function computeStats(bookingList, now = new Date()) {
  const confirmed = active(bookingList);
  const played = confirmed.filter((b) => isPastBooking(b, now));
  const hours = played.reduce((s, b) => s + b.hours.length, 0);

  // Racha: semanas consecutivas (hasta esta o la anterior) con al menos un partido jugado.
  const weeks = new Set(played.map((b) => weekKey(b.date)));
  let streak = 0;
  let cursor = weekKey(todayISO());
  if (!weeks.has(cursor)) cursor = shiftWeek(cursor, -1);
  while (weeks.has(cursor)) {
    streak++;
    cursor = shiftWeek(cursor, -1);
  }

  const levelIndex = LEVELS.reduce((idx, l, i) => (played.length >= l.min ? i : idx), 0);
  const level = LEVELS[levelIndex];
  const next = LEVELS[levelIndex + 1] || null;
  const levelProgress = next ? (played.length - level.min) / (next.min - level.min) : 1;

  return { played: played.length, hours, streak, level, next, levelProgress, upcoming: confirmed.length - played.length };
}

function shiftWeek(iso, n) {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d + n * 7);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

function longestWeekendRun(list) {
  const keys = [...new Set(list.map((b) => weekendKey(b.date)).filter(Boolean))].sort();
  let best = 0;
  let run = 0;
  keys.forEach((k, i) => {
    run = i > 0 && daysBetween(keys[i - 1], k) === 7 ? run + 1 : 1;
    best = Math.max(best, run);
  });
  return best;
}

export const ACHIEVEMENTS = [
  {
    id: 'primer-partido',
    title: 'Primer Partido',
    description: 'Completa tu primera reserva.',
    icon: 'ball',
    goal: 1,
    progress: (list) => active(list).length,
  },
  {
    id: 'nocturno',
    title: 'Nocturno',
    description: 'Reserva una cancha después de las 7:00 PM.',
    icon: 'moon',
    goal: 1,
    progress: (list) => (active(list).some((b) => b.hours.some((h) => h >= 19)) ? 1 : 0),
  },
  {
    id: 'fijo-finde',
    title: 'Fijo del Finde',
    description: 'Juega 3 fines de semana seguidos.',
    icon: 'calendar',
    goal: 3,
    progress: (list) => longestWeekendRun(active(list).filter((b) => isPastBooking(b))),
  },
  {
    id: 'capitan-grupo',
    title: 'Capitán del Grupo',
    description: 'Completa 5 reservas en el mes.',
    icon: 'users',
    goal: 5,
    progress: (list) => {
      const month = todayISO().slice(0, 7);
      return active(list).filter((b) => b.date.startsWith(month)).length;
    },
  },
  {
    id: 'explorador',
    title: 'Explorador',
    description: 'Juega en 3 canchas diferentes.',
    icon: 'compass',
    goal: 3,
    progress: (list) => new Set(active(list).filter((b) => isPastBooking(b)).map((b) => b.courtId)).size,
  },
];

export function evaluateAchievements(bookingList) {
  return ACHIEVEMENTS.map((a) => {
    const value = Math.min(a.progress(bookingList), a.goal);
    return { ...a, value, unlocked: value >= a.goal, ratio: value / a.goal };
  });
}
