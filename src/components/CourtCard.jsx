import { navigate } from '../lib/router.js';
import { formatMoney } from '../utils/format.js';
import Amenities from './Amenities.jsx';
import CourtImage from './CourtImage.jsx';
import Icon from './Icon.jsx';

export function StatusBadge({ status }) {
  if (!status) return <span className="badge badge-muted">Cargando…</span>;
  if (!status.open) return <span className="badge badge-muted"><i className="dot" /> Cerrada ahora</span>;
  return status.now ? (
    <span className="badge badge-free"><i className="dot dot-free pulse" /> Disponible ahora</span>
  ) : (
    <span className="badge badge-busy"><i className="dot dot-booked" /> Ocupada</span>
  );
}

export default function CourtCard({ court, status, distance }) {
  return (
    <article className="court-card" onClick={() => navigate(`/cancha/${court.id}`)} role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && navigate(`/cancha/${court.id}`)}>
      <div className="court-card-media">
        <CourtImage court={court} />
        <span className="chip chip-type">{court.type}</span>
        <div className="court-card-status"><StatusBadge status={status} /></div>
      </div>
      <div className="court-card-body">
        <div className="court-card-row">
          <h3>{court.name}</h3>
          {court.rating > 0 ? (
            <span className="rating"><Icon name="star" size={15} fill="currentColor" /> {court.rating.toFixed(1)}</span>
          ) : <span className="badge badge-new">Nueva</span>}
        </div>
        <p className="court-card-address">
          <Icon name="pin" size={15} /> {court.address}
          {distance != null && <span className="muted"> · {distance.toFixed(1)} km</span>}
        </p>
        <div className="court-card-row">
          <span className="price"><strong>{formatMoney(court.pricePerHour)}</strong><small>/hora</small></span>
          <Amenities ids={court.amenities} compact />
        </div>
        {status?.freeToday != null && (
          <p className="court-card-free">{status.freeToday > 0 ? `${status.freeToday} horarios libres hoy` : 'Sin horarios libres hoy'}</p>
        )}
      </div>
    </article>
  );
}
