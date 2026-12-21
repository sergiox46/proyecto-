import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { APP } from '../config.js';
import { formatMoney } from '../utils/format.js';

const TILES = 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png';
const ATTR = '&copy; <a href="https://www.openstreetmap.org/copyright">OSM</a> &copy; <a href="https://carto.com/">CARTO</a>';

const pinIcon = (label, available = true, active = false) =>
  L.divIcon({
    className: '',
    html: `<div class="map-pin ${available ? '' : 'map-pin-busy'} ${active ? 'map-pin-active' : ''}"><span>${label}</span></div>`,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });

/**
 * Mapa con marcadores de canchas.
 * - courts: lista de canchas
 * - availability: { [courtId]: boolean } (opcional)
 * - onSelect: callback al tocar un marcador
 * - picker: modo selector, devuelve la posición elegida en onPick
 */
export default function MapView({ courts = [], availability = {}, onSelect, height = 220, zoom = 12, interactive = true, picker = false, value, onPick, activeId }) {
  const el = useRef(null);
  const map = useRef(null);
  const layer = useRef(null);
  const pickMarker = useRef(null);

  useEffect(() => {
    const center = value ? [value.lat, value.lng] : courts.length === 1 ? [courts[0].lat, courts[0].lng] : APP.defaultCenter;
    map.current = L.map(el.current, {
      center,
      zoom,
      zoomControl: false,
      attributionControl: true,
      dragging: interactive,
      scrollWheelZoom: false,
      touchZoom: interactive,
      doubleClickZoom: interactive,
      tap: interactive,
    });
    L.tileLayer(TILES, { attribution: ATTR, subdomains: 'abcd', maxZoom: 19 }).addTo(map.current);
    layer.current = L.layerGroup().addTo(map.current);

    if (picker) {
      map.current.on('click', (e) => onPick?.({ lat: +e.latlng.lat.toFixed(6), lng: +e.latlng.lng.toFixed(6) }));
    }
    return () => map.current.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Marcadores de canchas
  useEffect(() => {
    if (!layer.current) return;
    layer.current.clearLayers();
    courts.forEach((c) => {
      const m = L.marker([c.lat, c.lng], { icon: pinIcon(formatMoney(c.pricePerHour).replace(/\s/g, ''), availability[c.id] !== false, activeId === c.id) });
      if (onSelect) m.on('click', () => onSelect(c));
      m.addTo(layer.current);
    });
    if (courts.length > 1 && !picker) {
      map.current.fitBounds(L.latLngBounds(courts.map((c) => [c.lat, c.lng])), { padding: [36, 36], maxZoom: 14 });
    }
  }, [courts, availability, onSelect, picker, activeId]);

  // Marcador del selector de ubicación
  useEffect(() => {
    if (!picker || !map.current) return;
    if (!value) return;
    const ll = [value.lat, value.lng];
    if (!pickMarker.current) pickMarker.current = L.marker(ll, { icon: pinIcon('📍 Aquí') }).addTo(map.current);
    else pickMarker.current.setLatLng(ll);
    map.current.panTo(ll);
  }, [picker, value]);

  return <div ref={el} className="map" style={{ height }} />;
}
