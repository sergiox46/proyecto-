import { addDays, formatHourRange, formatLongDate, fromISODate, toISODate } from './date.js';
import { formatMoney, mapsLinks } from './format.js';

export function receiptText(booking, court) {
  const title = booking.status === 'pending' ? '⏳ *Reserva apartada (validando pago) · CanchaYa*' : '⚽ *Reserva confirmada · CanchaYa*';
  return [
    title,
    '',
    `🏟️ ${court.name} (${court.type})`,
    `📅 ${formatLongDate(booking.date)}`,
    `⏰ ${formatHourRange(booking.hours)}`,
    `💵 Total: ${formatMoney(booking.total)}`,
    ...paymentLines(booking),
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

function paymentLines(b) {
  const p = b.payment;
  if (!p || p.method === 'none') return ['💰 Pago completo en la cancha'];
  const paid = p.status === 'approved';
  return [
    `✅ Anticipo ${paid ? 'pagado' : 'por validar'}: ${formatMoney(p.deposit)} (${p.method === 'card' ? 'tarjeta' : 'transferencia'})`,
    `💰 Saldo en cancha: ${formatMoney(p.balance)}`,
  ];
}

export function paymentMethodLabel(p) {
  if (!p || p.method === 'none') return 'Sin anticipo';
  if (p.method === 'card') return `Tarjeta${p.brand ? ` ${p.brand}` : ''}${p.last4 ? ` •••• ${p.last4}` : ''}`;
  return `Transferencia${p.reference ? ` · Ref. ${p.reference}` : ''}`;
}
