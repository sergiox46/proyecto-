import { useEffect, useMemo, useState } from 'react';
import Amenities from '../components/Amenities.jsx';
import BookingBar from '../components/BookingBar.jsx';
import CourtImage from '../components/CourtImage.jsx';
import { StatusBadge } from '../components/CourtCard.jsx';
import DayPicker from '../components/DayPicker.jsx';
import Icon from '../components/Icon.jsx';
import LocationCard from '../components/LocationCard.jsx';
import SlotGrid from '../components/SlotGrid.jsx';
import TopBar from '../components/TopBar.jsx';
import { useApp } from '../context/AppContext.jsx';
import { useAvailability, useTodayStatus } from '../hooks/useAvailability.js';
import { navigate } from '../lib/router.js';
import { formatHour, todayISO, upcomingDays } from '../utils/date.js';
import { formatMoney } from '../utils/format.js';

export default function CourtDetailScreen({ id, params }) {
  const { courts, api, requireAuth, refreshBookings, toast } = useApp();
  const court = courts.find((c) => c.id === id);
  const validDays = upcomingDays().map((d) => d.iso);
  const [date, setDate] = useState(validDays.includes(params.fecha) ? params.fecha : todayISO());
  const [selected, setSelected] = useState(() => (params.horas ? params.horas.split(',').map(Number) : []));
  const [saving, setSaving] = useState(false);
  const { slots, loading } = useAvailability(court, date);
  const courtList = useMemo(() => (court ? [court] : []), [court]);
  const status = useTodayStatus(courtList)[id];

  // Quita selecciones que ya no estén libres (p. ej. al repetir una reserva).
  useEffect(() => {
    if (loading) return;
    setSelected((sel) => {
      const ok = sel.filter((h) => slots.find((s) => s.hour === h)?.status === 'free');
      if (ok.length < sel.length) toast('Algún horario que elegiste ya no está libre. Elige otro.', 'error');
      return ok;
    });
  }, [slots, loading, toast]);

  if (!court) {
    return (
      <div className="screen">
        <TopBar back title="Cancha" />
        <div className="empty"><p>No encontramos esta cancha.</p></div>
      </div>
    );
  }

  const changeDate = (d) => {
    setDate(d);
    setSelected([]);
  };

  const toggle = (h) => setSelected((s) => (s.includes(h) ? s.filter((x) => x !== h) : [...s, h].sort((a, b) => a - b)));

  const confirm = () =>
    requireAuth(async (user) => {
      setSaving(true);
      try {
        const booking = await api.bookings.create({ user, court, date, hours: selected });
        await refreshBookings();
        setSelected([]);
        navigate(`/reserva/${booking.id}`, { nueva: '1' });
      } catch (err) {
        toast(err.message, 'error');
      } finally {
        setSaving(false);
      }
    }, 'Crea tu cuenta o inicia sesión para confirmar la reserva. ¡Toma menos de un minuto!');

  const free = slots.filter((s) => s.status === 'free').length;
  const [open, close] = api.courts.openingHours(court, date);

  return (
    <div className={`screen screen-detail ${selected.length ? 'has-bar' : ''}`}>
      <div className="detail-hero">
        <CourtImage court={court} rounded={false} />
        <div className="detail-hero-overlay" />
        <TopBar back transparent right={
          <button className="icon-btn icon-btn-glass" aria-label="Compartir" onClick={() => {
            const url = window.location.href;
            if (navigator.share) navigator.share({ title: court.name, url }).catch(() => {});
            else navigator.clipboard?.writeText(url).then(() => toast('Enlace copiado'));
          }}><Icon name="share" size={20} /></button>
        } />
        <div className="detail-hero-info">
          <span className="chip chip-type">{court.type}</span>
          <h1>{court.name}</h1>
          <div className="detail-meta">
            {court.rating > 0 && <span className="rating"><Icon name="star" size={16} fill="currentColor" /> {court.rating.toFixed(1)} <span className="muted">({court.reviews})</span></span>}
            <StatusBadge status={status} />
          </div>
        </div>
      </div>

      <div className="detail-body">
        <div className="quick-facts">
          <div className="fact"><small>Precio</small><strong>{formatMoney(court.pricePerHour)}</strong><small>por hora</small></div>
          <div className="fact"><small>Horario</small><strong>{formatHour(open).replace(':00', '')} – {formatHour(close).replace(':00', '')}</strong><small>este día</small></div>
          <div className="fact"><small>Libres</small><strong className="accent">{loading ? '…' : free}</strong><small>horarios</small></div>
        </div>

        <section>
          <h2 className="section-title"><Icon name="calendar" size={20} /> Elige día y hora</h2>
          <DayPicker value={date} onChange={changeDate} />
          <SlotGrid slots={slots} selected={selected} onToggle={toggle} loading={loading} />
          {!selected.length && free > 0 && <p className="hint"><Icon name="info" size={16} /> Toca uno o varios horarios verdes para reservar.</p>}
        </section>

        {court.description && <p className="description">{court.description}</p>}

        <section>
          <h2 className="section-title">Comodidades</h2>
          <Amenities ids={court.amenities} />
        </section>

        <section>
          <h2 className="section-title"><Icon name="pin" size={20} /> Ubicación</h2>
          <LocationCard court={court} />
        </section>
      </div>

      <BookingBar court={court} date={date} hours={selected} onConfirm={confirm} onClear={() => setSelected([])} loading={saving} />
    </div>
  );
}
