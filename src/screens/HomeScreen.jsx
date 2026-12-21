import { useMemo, useState } from 'react';
import Avatar from '../components/Avatar.jsx';
import CourtCard from '../components/CourtCard.jsx';
import Icon from '../components/Icon.jsx';
import MapView from '../components/MapView.jsx';
import { useApp } from '../context/AppContext.jsx';
import { useTodayStatus } from '../hooks/useAvailability.js';
import { navigate } from '../lib/router.js';
import { distanceKm } from '../utils/format.js';

const FILTERS = ['Todas', 'Disponible ahora', 'Fútbol 5', 'Fútbol 7', 'Fútbol 11'];

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Buenos días' : h < 19 ? 'Buenas tardes' : 'Buenas noches';
}

export default function HomeScreen() {
  const { courts, user, requireAuth } = useApp();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('Todas');
  const [view, setView] = useState('list');
  const [myPos, setMyPos] = useState(null);
  const [locating, setLocating] = useState(false);
  const status = useTodayStatus(courts);

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    let out = courts.filter((c) => !q || `${c.name} ${c.address} ${c.city}`.toLowerCase().includes(q));
    if (filter === 'Disponible ahora') out = out.filter((c) => status[c.id]?.now);
    else if (filter !== 'Todas') out = out.filter((c) => c.type === filter);
    if (myPos) out = [...out].sort((a, b) => distanceKm(myPos, a) - distanceKm(myPos, b));
    return out;
  }, [courts, query, filter, status, myPos]);

  const availability = useMemo(() => Object.fromEntries(Object.entries(status).map(([id, s]) => [id, s.now])), [status]);
  const availableNow = Object.values(status).filter((s) => s.now).length;

  const locate = () => {
    if (!navigator.geolocation) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setMyPos({ lat: p.coords.latitude, lng: p.coords.longitude });
        setLocating(false);
      },
      () => setLocating(false),
      { timeout: 8000 }
    );
  };

  return (
    <div className="screen">
      <header className="home-head">
        <div>
          <p className="muted">{greeting()}{user ? `, ${user.name.split(' ')[0]}` : ''} 👋</p>
          <h1>¿Dónde jugamos hoy?</h1>
        </div>
        <button className="avatar-btn" onClick={() => navigate('/perfil')} aria-label="Mi perfil">
          <Avatar user={user} size={44} />
        </button>
      </header>

      <div className="search">
        <Icon name="search" size={20} />
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar cancha, barrio o dirección" aria-label="Buscar canchas" />
        {query && <button className="icon-btn" onClick={() => setQuery('')} aria-label="Borrar búsqueda"><Icon name="x" size={18} /></button>}
      </div>

      <div className="chips-scroll">
        {FILTERS.map((f) => (
          <button key={f} className={`chip ${filter === f ? 'chip-active' : ''}`} onClick={() => setFilter(f)}>
            {f === 'Disponible ahora' && <i className="dot dot-free" />} {f}
          </button>
        ))}
      </div>

      <div className="section-head">
        <h2>{list.length} canchas <span className="muted small">· {availableNow} libres ahora</span></h2>
        <div className="toggle">
          <button className={view === 'list' ? 'active' : ''} onClick={() => setView('list')} aria-label="Ver lista"><Icon name="list" size={18} /></button>
          <button className={view === 'map' ? 'active' : ''} onClick={() => setView('map')} aria-label="Ver mapa"><Icon name="map" size={18} /></button>
        </div>
      </div>

      <button className="near-btn" onClick={locate} disabled={locating}>
        <Icon name="nav" size={16} /> {myPos ? 'Ordenadas por cercanía' : locating ? 'Buscando tu ubicación…' : 'Ordenar por cercanía'}
      </button>

      {view === 'map' && (
        <div className="card map-card">
          <MapView courts={list} availability={availability} onSelect={(c) => navigate(`/cancha/${c.id}`)} height={320} />
          <p className="map-hint"><i className="dot dot-free" /> Libre ahora <i className="dot dot-booked" /> Ocupada · Toca un precio para ver la cancha</p>
        </div>
      )}

      <div className="court-list">
        {list.map((c) => (
          <CourtCard key={c.id} court={c} status={status[c.id]} distance={myPos ? distanceKm(myPos, c) : null} />
        ))}
        {!list.length && (
          <div className="empty">
            <Icon name="search" size={36} />
            <p>No encontramos canchas con ese filtro.</p>
            <button className="btn btn-ghost" onClick={() => { setFilter('Todas'); setQuery(''); }}>Ver todas</button>
          </div>
        )}
      </div>

      <section className="owner-cta">
        <div>
          <h3>¿Tienes una cancha?</h3>
          <p className="muted">Publícala gratis y recibe reservas 24/7.</p>
        </div>
        <button className="btn btn-primary" onClick={() => requireAuth(() => navigate('/publicar'), 'Inicia sesión para publicar tu cancha')}>
          <Icon name="plus" size={18} /> Publicar
        </button>
      </section>
    </div>
  );
}
