import { useState } from 'react';
import BookingItem from '../components/BookingItem.jsx';
import Icon from '../components/Icon.jsx';
import LoginPrompt from '../components/LoginPrompt.jsx';
import Sheet from '../components/Sheet.jsx';
import { useApp } from '../context/AppContext.jsx';
import { navigate } from '../lib/router.js';
import { bookingStart, formatHourRange, formatLongDate, isPastBooking } from '../utils/date.js';

/** Hook reutilizable: separa reservas en próximas e historial. */
export function useSplitBookings() {
  const { bookings } = useApp();
  const upcoming = bookings
    .filter((b) => (b.status === 'confirmed' || b.status === 'pending') && !isPastBooking(b))
    .sort((a, b) => bookingStart(a) - bookingStart(b));
  const history = bookings
    .filter((b) => b.status === 'cancelled' || b.status === 'rejected' || isPastBooking(b))
    .sort((a, b) => bookingStart(b) - bookingStart(a));
  return { upcoming, history };
}

export function CancelSheet({ booking, onClose }) {
  const { api, courts, refreshBookings, toast } = useApp();
  const [loading, setLoading] = useState(false);
  const court = booking && courts.find((c) => c.id === booking.courtId);

  const confirm = async () => {
    setLoading(true);
    try {
      await api.bookings.cancel(booking.id);
      await refreshBookings();
      toast('Reserva cancelada. El horario quedó libre.');
      onClose();
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Sheet open={Boolean(booking)} onClose={onClose} title="¿Cancelar reserva?">
      {booking && court && (
        <>
          <p className="muted">
            Vas a cancelar <strong className="text">{court.name}</strong> el {formatLongDate(booking.date).toLowerCase()} de {formatHourRange(booking.hours)}.
          </p>
          <div className="row-2">
            <button className="btn btn-outline btn-lg" onClick={onClose}>Mantener</button>
            <button className="btn btn-danger btn-lg" onClick={confirm} disabled={loading}>{loading ? 'Cancelando…' : 'Sí, cancelar'}</button>
          </div>
        </>
      )}
    </Sheet>
  );
}

export default function ReservationsScreen() {
  const { user } = useApp();
  const [tab, setTab] = useState('upcoming');
  const [toCancel, setToCancel] = useState(null);
  const { upcoming, history } = useSplitBookings();

  if (!user) {
    return (
      <div className="screen">
        <header className="page-head"><h1>Mis reservas</h1></header>
        <LoginPrompt icon="ticket" title="Tus partidos aparecerán aquí" text="Inicia sesión para reservar y ver tus próximos partidos e historial." />
      </div>
    );
  }

  const list = tab === 'upcoming' ? upcoming : history;

  return (
    <div className="screen">
      <header className="page-head"><h1>Mis reservas</h1></header>
      <div className="segmented">
        <button className={tab === 'upcoming' ? 'active' : ''} onClick={() => setTab('upcoming')}>Próximas <span className="count">{upcoming.length}</span></button>
        <button className={tab === 'history' ? 'active' : ''} onClick={() => setTab('history')}>Historial <span className="count">{history.length}</span></button>
      </div>

      <div className="booking-list">
        {list.map((b) => (
          <BookingItem key={b.id} booking={b} past={tab === 'history'} onCancel={setToCancel} />
        ))}
        {!list.length && (
          <div className="empty">
            <span className="empty-icon"><Icon name={tab === 'upcoming' ? 'ball' : 'clock'} size={34} /></span>
            <p>{tab === 'upcoming' ? 'No tienes partidos próximos.' : 'Aún no tienes historial.'}</p>
            <button className="btn btn-primary" onClick={() => navigate('/')}>Buscar cancha</button>
          </div>
        )}
      </div>
      <CancelSheet booking={toCancel} onClose={() => setToCancel(null)} />
    </div>
  );
}
