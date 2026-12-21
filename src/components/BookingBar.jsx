import { useApp } from '../context/AppContext.jsx';
import { formatHourRange, formatShortDate } from '../utils/date.js';
import { formatMoney } from '../utils/format.js';
import { computeDeposit } from '../utils/payments.js';

/** Barra fija inferior con el resumen de la reserva y el botón de confirmar. */
export default function BookingBar({ court, date, hours, onConfirm, onClear }) {
  const { settings } = useApp();
  if (!hours.length) return null;
  const total = court.pricePerHour * hours.length;
  const calc = computeDeposit(settings, total);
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
        {calc.required && (
          <span className="booking-bar-deposit">Anticipo hoy <strong>{formatMoney(calc.deposit)}</strong> · resto en cancha {formatMoney(calc.balance)}</span>
        )}
      </div>
      <button className="btn btn-primary btn-lg btn-block" onClick={onConfirm}>
        Confirmar Reserva · {formatMoney(total)}
      </button>
    </div>
  );
}
