import { APP } from '../config.js';

const pad = (n) => String(n).padStart(2, '0');

/** Fecha local en formato YYYY-MM-DD (sin problemas de zona horaria). */
export const toISODate = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export const fromISODate = (iso) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
};

export const addDays = (date, n) => {
  const d = new Date(date);
  d.setDate(d.getDate() + n);
  return d;
};

export const todayISO = () => toISODate(new Date());

export const isWeekend = (iso) => {
  const day = fromISODate(iso).getDay();
  return day === 0 || day === 6;
};

/** Próximos `count` días empezando hoy, con etiquetas legibles. */
export function upcomingDays(count = 9) {
  const today = new Date();
  return Array.from({ length: count }, (_, i) => {
    const d = addDays(today, i);
    const iso = toISODate(d);
    const label = i === 0 ? 'Hoy' : i === 1 ? 'Mañana' : capitalize(d.toLocaleDateString(APP.locale, { weekday: 'short' }).replace('.', ''));
    return { iso, label, dayNumber: d.getDate(), month: capitalize(d.toLocaleDateString(APP.locale, { month: 'short' }).replace('.', '')) };
  });
}

export const capitalize = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

/** "sábado 26 de diciembre" */
export const formatLongDate = (iso) => {
  const t = todayISO();
  const tomorrow = toISODate(addDays(new Date(), 1));
  const base = capitalize(fromISODate(iso).toLocaleDateString(APP.locale, { weekday: 'long', day: 'numeric', month: 'long' }));
  if (iso === t) return `Hoy, ${base.toLowerCase()}`;
  if (iso === tomorrow) return `Mañana, ${base.toLowerCase()}`;
  return base;
};

export const formatShortDate = (iso) =>
  capitalize(fromISODate(iso).toLocaleDateString(APP.locale, { weekday: 'short', day: 'numeric', month: 'short' }).replace(/\./g, ''));

/** 19 -> "7:00 PM" */
export const formatHour = (h) => {
  const hour = ((h + 11) % 12) + 1;
  return `${hour}:00 ${h < 12 || h === 24 ? 'AM' : 'PM'}`;
};

/** [18,19] -> "6:00 PM – 8:00 PM"; no contiguas -> "6 PM, 9 PM" */
export function formatHourRange(hours) {
  if (!hours?.length) return '';
  const sorted = [...hours].sort((a, b) => a - b);
  const contiguous = sorted.every((h, i) => i === 0 || h === sorted[i - 1] + 1);
  if (contiguous) return `${formatHour(sorted[0])} – ${formatHour(sorted[sorted.length - 1] + 1)}`;
  return sorted.map((h) => formatHour(h)).join(', ');
}

/** ¿La reserva ya terminó? (fecha + última hora reservada) */
export function isPastBooking(booking, now = new Date()) {
  const end = fromISODate(booking.date);
  end.setHours(Math.max(...booking.hours) + 1, 0, 0, 0);
  return end <= now;
}

export function bookingStart(booking) {
  const d = fromISODate(booking.date);
  d.setHours(Math.min(...booking.hours), 0, 0, 0);
  return d;
}

/** Sábado (ISO) del fin de semana al que pertenece la fecha, o null si es entre semana. */
export function weekendKey(iso) {
  const d = fromISODate(iso);
  const day = d.getDay();
  if (day === 6) return iso;
  if (day === 0) return toISODate(addDays(d, -1));
  return null;
}

/** Lunes (ISO) de la semana de la fecha. */
export function weekKey(iso) {
  const d = fromISODate(iso);
  const diff = (d.getDay() + 6) % 7;
  return toISODate(addDays(d, -diff));
}

export const daysBetween = (aIso, bIso) => Math.round((fromISODate(bIso) - fromISODate(aIso)) / 86400000);
