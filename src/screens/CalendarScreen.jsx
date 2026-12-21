import { useEffect, useState } from 'react';
import CourtImage from '../components/CourtImage.jsx';
import DayPicker from '../components/DayPicker.jsx';
import Icon from '../components/Icon.jsx';
import { useApp } from '../context/AppContext.jsx';
import { buildSlots } from '../hooks/useAvailability.js';
import { navigate } from '../lib/router.js';
import { formatHour, todayISO } from '../utils/date.js';
import { formatMoney } from '../utils/format.js';

const MOMENTS = [
  { id: 'all', label: 'Todo el día', range: [0, 24] },
  { id: 'morning', label: '☀️ Mañana', range: [5, 12] },
  { id: 'afternoon', label: '🌤️ Tarde', range: [12, 18] },
  { id: 'night', label: '🌙 Noche', range: [18, 24] },
];
const TYPES = ['Todas', 'Fútbol 5', 'Fútbol 7', 'Fútbol 11'];

/** Disponibilidad rápida: todas las canchas para un día, en una sola vista. */
export default function CalendarScreen() {
  const { api, courts, bookings } = useApp();
  const [date, setDate] = useState(todayISO());
  const [moment, setMoment] = useState('all');
  const [type, setType] = useState('Todas');
  const [data, setData] = useState(null);

  useEffect(() => {
    let alive = true;
    setData(null);
    (async () => {
      const rows = await Promise.all(
        courts.map(async (c) => ({ court: c, slots: buildSlots(api.courts.openingHours(c, date), await api.courts.occupiedHours(c, date), date) }))
      );
      if (alive) setData(rows);
    })();
    return () => {
      alive = false;
    };
  }, [api, courts, date, bookings]);

  const [from, to] = MOMENTS.find((m) => m.id === moment).range;
  const rows = (data || [])
    .filter((r) => type === 'Todas' || r.court.type === type)
    .map((r) => ({ ...r, free: r.slots.filter((s) => s.status === 'free' && s.hour >= from && s.hour < to) }))
    .sort((a, b) => b.free.length - a.free.length);
  const total = rows.reduce((s, r) => s + r.free.length, 0);

  return (
    <div className="screen">
      <header className="page-head">
        <h1>Disponibilidad</h1>
        <p className="muted">Todos los horarios libres de un vistazo. Toca una hora para reservar.</p>
      </header>

      <DayPicker value={date} onChange={setDate} />

      <div className="chips-scroll">
        {MOMENTS.map((m) => (
          <button key={m.id} className={`chip ${moment === m.id ? 'chip-active' : ''}`} onClick={() => setMoment(m.id)}>{m.label}</button>
        ))}
      </div>
      <div className="chips-scroll">
        {TYPES.map((t) => (
          <button key={t} className={`chip chip-sm ${type === t ? 'chip-active' : ''}`} onClick={() => setType(t)}>{t}</button>
        ))}
      </div>

      <p className="section-sub">{data ? <><strong className="accent">{total}</strong> horarios libres en {rows.length} canchas</> : 'Buscando horarios…'}</p>

      <div className="avail-list">
        {!data && Array.from({ length: 3 }).map((_, i) => <div key={i} className="card skeleton" style={{ height: 120 }} />)}
        {rows.map(({ court, free }) => (
          <article key={court.id} className="card avail-card">
            <button className="avail-head" onClick={() => navigate(`/cancha/${court.id}`, { fecha: date })}>
              <div className="avail-thumb"><CourtImage court={court} /></div>
              <div className="grow">
                <strong>{court.name}</strong>
                <small className="muted">{court.type} · {formatMoney(court.pricePerHour)}/h</small>
              </div>
              <Icon name="right" size={18} />
            </button>
            {free.length ? (
              <div className="avail-slots">
                {free.map((s) => (
                  <button key={s.hour} className="mini-slot" onClick={() => navigate(`/cancha/${court.id}`, { fecha: date, horas: s.hour })}>
                    {formatHour(s.hour).replace(':00', '')}
                  </button>
                ))}
              </div>
            ) : (
              <p className="muted small avail-none">Sin horarios libres en este rango.</p>
            )}
          </article>
        ))}
      </div>
    </div>
  );
}
