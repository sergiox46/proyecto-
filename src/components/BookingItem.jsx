import { useApp } from '../context/AppContext.jsx';
import { navigate } from '../lib/router.js';
import { nextSameWeekday, receiptText } from '../utils/booking.js';
import { formatHourRange, formatShortDate, fromISODate } from '../utils/date.js';
import { formatMoney, mapsLinks, whatsappLink } from '../utils/format.js';
import CourtImage from './CourtImage.jsx';
import Icon, { WhatsAppIcon } from './Icon.jsx';

/** Tarjeta de una reserva con acciones (cancelar, repetir, compartir, cómo llegar). */
export default function BookingItem({ booking, past = false, onCancel }) {
  const { courts } = useApp();
  const court = courts.find((c) => c.id === booking.courtId);
  if (!court) return null;
  const cancelled = booking.status === 'cancelled';
  const d = fromISODate(booking.date);

  const repeat = () =>
    navigate(`/cancha/${court.id}`, { fecha: nextSameWeekday(booking.date), horas: booking.hours.join(',') });

  return (
    <article className={`card booking-item ${cancelled ? 'is-cancelled' : ''}`}>
      <div className="booking-item-main" onClick={() => !cancelled && navigate(`/reserva/${booking.id}`)}>
        <div className="date-tile">
          <small>{d.toLocaleDateString('es', { month: 'short' }).replace('.', '')}</small>
          <strong>{d.getDate()}</strong>
        </div>
        <div className="grow">
          <div className="booking-item-top">
            <strong>{court.name}</strong>
            {cancelled ? <span className="badge badge-busy">Cancelada</span> : past ? <span className="badge badge-muted">Jugado</span> : <span className="badge badge-free">Confirmada</span>}
          </div>
          <p className="muted small">{formatShortDate(booking.date)} · {formatHourRange(booking.hours)}</p>
          <p className="small"><span className="muted">{court.type} · </span>{formatMoney(booking.total)} <span className="muted">· {booking.code}</span></p>
        </div>
        <div className="booking-thumb"><CourtImage court={court} /></div>
      </div>
      <div className="booking-item-actions">
        {!past && !cancelled && (
          <>
            <a className="btn btn-sm btn-ghost" href={mapsLinks(court).google} target="_blank" rel="noreferrer"><Icon name="nav" size={16} /> Llegar</a>
            <a className="btn btn-sm btn-ghost" href={whatsappLink(receiptText(booking, court))} target="_blank" rel="noreferrer"><WhatsAppIcon size={16} /> Compartir</a>
            <button className="btn btn-sm btn-danger-ghost" onClick={() => onCancel(booking)}><Icon name="x" size={16} /> Cancelar</button>
          </>
        )}
        {(past || cancelled) && (
          <button className="btn btn-sm btn-primary-ghost" onClick={repeat}><Icon name="repeat" size={16} /> Repetir reserva</button>
        )}
      </div>
    </article>
  );
}
