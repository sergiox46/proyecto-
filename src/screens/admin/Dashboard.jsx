import { useEffect, useState } from 'react';
import Icon from '../../components/Icon.jsx';
import { useApp } from '../../context/AppContext.jsx';
import { formatHourRange, todayISO } from '../../utils/date.js';
import { formatMoney } from '../../utils/format.js';
import { bookingStatusInfo, depositLabel } from '../../utils/payments.js';

/** Tarjetas rápidas: reservas del día, anticipos cobrados, transferencias pendientes y ocupación. */
export default function Dashboard({ bookings, onGoTransfers }) {
  const { api, courts, settings } = useApp();
  const [occupancy, setOccupancy] = useState(null);
  const today = todayISO();

  useEffect(() => {
    let alive = true;
    (async () => {
      const rows = await Promise.all(
        courts.map(async (c) => {
          const [open, close] = api.courts.openingHours(c, today);
          const occ = (await api.courts.occupiedHours(c, today)).filter((h) => h >= open && h < close);
          const capacity = Math.max(0, close - open);
          return { court: c, booked: occ.length, capacity, pct: capacity ? occ.length / capacity : 0 };
        })
      );
      if (alive) setOccupancy(rows.sort((a, b) => b.pct - a.pct));
    })();
    return () => {
      alive = false;
    };
  }, [api, courts, today, bookings]);

  if (!bookings) return <div className="admin-grid">{Array.from({ length: 4 }).map((_, i) => <div key={i} className="skeleton kpi-skel" />)}</div>;

  const live = bookings.filter((b) => b.status === 'confirmed' || b.status === 'pending');
  const todays = live.filter((b) => b.date === today).sort((a, b) => a.hours[0] - b.hours[0]);
  const approved = bookings.filter((b) => b.payment?.status === 'approved' && b.payment.deposit > 0);
  const collected = approved.reduce((s, b) => s + b.payment.deposit, 0);
  const collectedToday = approved.filter((b) => (b.payment.paidAt || '').slice(0, 10) === today || b.date === today).reduce((s, b) => s + b.payment.deposit, 0);
  const pending = bookings.filter((b) => b.status === 'pending' && b.payment?.method === 'transfer');
  const pendingAmount = pending.reduce((s, b) => s + b.payment.deposit, 0);
  const totalBooked = occupancy?.reduce((s, r) => s + r.booked, 0) || 0;
  const totalCap = occupancy?.reduce((s, r) => s + r.capacity, 0) || 0;
  const pct = totalCap ? Math.round((totalBooked / totalCap) * 100) : 0;
  const courtName = (id) => courts.find((c) => c.id === id)?.name || 'Cancha';

  return (
    <>
      <div className="admin-grid">
        <article className="kpi">
          <span className="kpi-icon"><Icon name="calendar" size={20} /></span>
          <small>Reservas de hoy</small>
          <strong>{todays.length}</strong>
          <span className="muted small">{todays.reduce((s, b) => s + b.hours.length, 0)} horas</span>
        </article>
        <article className="kpi">
          <span className="kpi-icon"><Icon name="money" size={20} /></span>
          <small>Anticipos cobrados</small>
          <strong className="kpi-money">{formatMoney(collected)}</strong>
          <span className="muted small">Hoy: {formatMoney(collectedToday)}</span>
        </article>
        <button className={`kpi kpi-btn ${pending.length ? 'kpi-warn' : ''}`} onClick={onGoTransfers}>
          <span className="kpi-icon"><Icon name="bank" size={20} /></span>
          <small>Transferencias por validar</small>
          <strong>{pending.length}</strong>
          <span className="muted small">{pending.length ? `${formatMoney(pendingAmount)} · Revisar →` : 'Todo al día'}</span>
        </button>
        <article className="kpi">
          <span className="kpi-icon"><Icon name="chart" size={20} /></span>
          <small>Ocupación hoy</small>
          <strong>{occupancy ? `${pct}%` : '…'}</strong>
          <span className="muted small">{totalBooked}/{totalCap} horas</span>
        </article>
      </div>

      <section className="card">
        <div className="section-head"><h2>Ocupación por cancha</h2><span className="muted small">Hoy</span></div>
        <div className="occ-list">
          {(occupancy || []).map((r) => (
            <div key={r.court.id} className="occ-row">
              <div className="occ-label"><span>{r.court.name}</span><small className="muted">{r.booked}/{r.capacity} h</small></div>
              <div className="progress"><div className={`progress-fill ${r.pct > 0.75 ? 'is-hot' : ''}`} style={{ width: `${Math.round(r.pct * 100)}%` }} /></div>
            </div>
          ))}
        </div>
      </section>

      <section className="card">
        <div className="section-head"><h2>Agenda de hoy</h2><span className="muted small">{todays.length} reservas</span></div>
        {todays.length ? (
          <ul className="agenda">
            {todays.map((b) => {
              const info = bookingStatusInfo(b);
              return (
                <li key={b.id}>
                  <span className="agenda-time">{formatHourRange(b.hours)}</span>
                  <span className="grow"><strong>{courtName(b.courtId)}</strong><small className="muted">{b.userName} · {b.code}</small></span>
                  <span className={`badge badge-${info.tone}`}>{info.label}</span>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="muted small">No hay reservas hechas en la app para hoy.</p>
        )}
      </section>

      <section className="card admin-rule">
        <Icon name="gear" size={18} />
        <span className="grow small">Regla de anticipo actual: <strong>{depositLabel(settings)}</strong>{settings.depositRequired && settings.depositType === 'fixed' ? ` (${formatMoney(settings.depositFixed)})` : ''}</span>
      </section>
    </>
  );
}
