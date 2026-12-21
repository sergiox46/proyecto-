import { mapsLinks } from '../utils/format.js';
import Icon from './Icon.jsx';
import MapView from './MapView.jsx';

/** Bloque de ubicación: dirección, botones a Google Maps / Waze y vista previa del mapa. */
export default function LocationCard({ court }) {
  const links = mapsLinks(court);
  return (
    <section className="card location-card">
      <div className="location-head">
        <span className="location-icon"><Icon name="pin" /></span>
        <div>
          <strong>{court.address}</strong>
          <small>{court.city}</small>
        </div>
      </div>
      <a href={links.google} target="_blank" rel="noreferrer" className="map-preview" aria-label="Abrir mapa">
        <MapView courts={[court]} height={160} zoom={15} interactive={false} />
      </a>
      <div className="location-actions">
        <a className="btn btn-ghost" href={links.google} target="_blank" rel="noreferrer">
          <Icon name="map" size={18} /> Google Maps
        </a>
        <a className="btn btn-ghost" href={links.waze} target="_blank" rel="noreferrer">
          <Icon name="nav" size={18} /> Waze
        </a>
      </div>
    </section>
  );
}
