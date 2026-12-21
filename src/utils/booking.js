import { addDays, formatHourRange, formatLongDate, fromISODate, toISODate } from './date.js';
import { formatMoney, mapsLinks } from './format.js';

export function receiptText(booking, court) {
  return [
    '⚽ *Reserva confirmada · CanchaYa*',
    '',
    `🏟️ ${court.name} (${court.type})`,
    `📅 ${formatLongDate(booking.date)}`,
    `⏰ ${formatHourRange(booking.hours)}`,
    `💵 Total: ${formatMoney(booking.total)}`,
    `🔖 Código: *${booking.code}*`,
    '',
    `📍 ${court.address}`,
    mapsLinks(court).google,
  ].join('\n');
}

/** Próxima fecha (mañana en adelante, máx. 7 días) con el mismo día de la semana. */
export function nextSameWeekday(iso) {
  const target = fromISODate(iso).getDay();
  for (let i = 1; i <= 7; i++) {
    const d = addDays(new Date(), i);
    if (d.getDay() === target) return toISODate(d);
  }
  return toISODate(addDays(new Date(), 7));
}
