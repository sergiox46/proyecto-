import { useMemo } from 'react';
import Icon, { WhatsAppIcon } from '../components/Icon.jsx';
import { useApp } from '../context/AppContext.jsx';
import { navigate } from '../lib/router.js';
import { evaluateAchievements } from '../utils/achievements.js';
import { paymentMethodLabel, receiptText } from '../utils/booking.js';
import { formatHourRange, formatLongDate } from '../utils/date.js';
import { formatMoney, mapsLinks, whatsappLink } from '../utils/format.js';

export default function BookingSuccessScreen({ id, params }) {
  const { bookings, courts, toast } = useApp();
  const booking = bookings.find((b) => b.id === id);
  const court = booking && courts.find((c) => c.id === booking.courtId);

  // Logros que se desbloquearon justo con esta reserva.
  const newAchievements = useMemo(() => {
    if (!booking || params.nueva !== '1') return [];
    const before = evaluateAchievements(bookings.filter((b) => b.id !== id));
    return evaluateAchievements(bookings).filter((a, i) => a.unlocked && !before[i].unlocked);
  }, [booking, bookings, id, params.nueva]);

  if (!booking || !court) {
    return (
      <div className="screen">
        <div className="empty">
          <p>Buscando tu reserva…</p>
          <button className="btn btn-ghost" onClick={() => navigate('/reservas')}>Ir a mis reservas</button>
        </div>
      </div>
    );
  }

  const copy = () => navigator.clipboard?.writeText(booking.code).then(() => toast('Código copiado'));

  const pending = booking.status === 'pending';
  const rejected = booking.status === 'rejected' || booking.status === 'cancelled';
  const p = booking.payment;

  return (
    <div className="screen success">
      {pending || rejected ? (
        <div className={`success-badge ${rejected ? 'is-rejected' : 'is-pending'}`} aria-hidden="true">
          <Icon name={rejected ? 'x' : 'clock'} size={44} stroke={2.5} />
        </div>
      ) : (
        <div className="success-check" aria-hidden="true">
          <svg viewBox="0 0 52 52"><circle cx="26" cy="26" r="24" /><path d="M15 27l7 7 15-16" /></svg>
        </div>
      )}
      <h1>{rejected ? (booking.status === 'rejected' ? 'Pago rechazado' : 'Reserva cancelada') : pending ? '¡Horario apartado!' : '¡Reserva confirmada!'}</h1>
      <p className="muted center">
        {rejected
          ? booking.status === 'rejected'
            ? `No pudimos validar tu transferencia${p?.note ? `: ${p.note}` : ''}. El horario quedó libre.`
            : 'Esta reserva fue cancelada.'
          : pending
            ? 'Estamos validando tu transferencia. Te confirmamos en minutos; el horario ya está apartado a tu nombre.'
            : 'Tu cancha está apartada. Muestra este código al llegar.'}
      </p>

      <button className="booking-code" onClick={copy} aria-label="Copiar código de reserva">
        <small>Código de reserva</small>
        <strong>{booking.code}</strong>
        <span className="muted small"><Icon name="copy" size={14} /> Toca para copiar</span>
      </button>

      <div className="card receipt">
        <div className="receipt-row"><span className="muted">Cancha</span><strong>{court.name}</strong></div>
        <div className="receipt-row"><span className="muted">Tipo</span><span>{court.type}</span></div>
        <div className="receipt-row"><span className="muted">Fecha</span><span>{formatLongDate(booking.date)}</span></div>
        <div className="receipt-row"><span className="muted">Hora</span><span>{formatHourRange(booking.hours)}</span></div>
        <div className="receipt-row"><span className="muted">Dirección</span><span className="right">{court.address}</span></div>
        <div className="receipt-row total"><span>Total del partido</span><strong>{formatMoney(booking.total)}</strong></div>
        {p && p.method !== 'none' ? (
          <>
            <div className="receipt-row">
              <span className="muted">Anticipo {p.status === 'approved' ? 'pagado' : p.status === 'pending' ? 'por validar' : ''}</span>
              <span className={p.status === 'approved' ? 'accent' : 'warn-text'}>{formatMoney(p.deposit)}</span>
            </div>
            <div className="receipt-row"><span className="muted">Medio</span><span className="right">{paymentMethodLabel(p)}</span></div>
            <div className="receipt-row"><span className="muted">Saldo a pagar en cancha</span><strong>{formatMoney(p.balance)}</strong></div>
          </>
        ) : (
          <div className="receipt-row"><span className="muted">Pago</span><span>Todo en la cancha</span></div>
        )}
      </div>

      {newAchievements.map((a) => (
        <div key={a.id} className="achievement-toast">
          <span className="achv-icon unlocked"><Icon name={a.icon} size={24} /></span>
          <div><small className="accent">¡Logro desbloqueado!</small><strong>{a.title}</strong></div>
        </div>
      ))}

      <a className="btn btn-whatsapp btn-lg btn-block" href={whatsappLink(receiptText(booking, court))} target="_blank" rel="noreferrer">
        <WhatsAppIcon /> Enviar comprobante por WhatsApp
      </a>
      <a className="btn btn-ghost btn-block" href={mapsLinks(court).google} target="_blank" rel="noreferrer">
        <Icon name="nav" size={18} /> Cómo llegar
      </a>
      <div className="row-2">
        <button className="btn btn-outline" onClick={() => navigate('/reservas')}>Mis reservas</button>
        <button className="btn btn-outline" onClick={() => navigate('/')}>Inicio</button>
      </div>
    </div>
  );
}
