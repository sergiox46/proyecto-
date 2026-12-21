import { formatHourRange, formatShortDate } from '../utils/date.js';
import { formatMoney } from '../utils/format.js';

/** Barra fija inferior con el resumen de la reserva y el botón de confirmar. */
export default function BookingBar({ court, date, hours, onConfirm, onClear, loading }) {
  if (!hours.length) return null;
  return (
    <div className="booking-bar" role="region" aria-label="Resumen de la reserva">
      <div className="booking-bar-info">
        <div className="booking-bar-top">
          <strong>{court.name}</strong>
          <button className="link-btn" onClick={onClear}>Limpiar</button>
        </div>
        <span className="muted">
          {formatShortDate(date)} · {formatHourRange(hours)} · {hours.length} {hours.length === 1 ? 'hora' : 'horas'}
        </span>
      </div>
      <button className="btn btn-primary btn-lg btn-block" onClick={onConfirm} disabled={loading}>
        {loading ? 'Confirmando…' : <>Confirmar Reserva · {formatMoney(court.pricePerHour * hours.length)}</>}
      </button>
    </div>
  );
}
