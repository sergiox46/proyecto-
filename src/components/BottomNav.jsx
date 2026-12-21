import { navigate } from '../lib/router.js';
import Icon from './Icon.jsx';

const TABS = [
  { path: '/', label: 'Inicio', icon: 'home' },
  { path: '/calendario', label: 'Calendario', icon: 'calendar' },
  { path: '/reservas', label: 'Reservas', icon: 'ticket' },
  { path: '/perfil', label: 'Perfil', icon: 'user' },
];

export default function BottomNav({ path }) {
  const current = TABS.find((t) => t.path !== '/' && path.startsWith(t.path))?.path || (path === '/' ? '/' : null);
  return (
    <nav className="bottom-nav" aria-label="Navegación principal">
      {TABS.map((t) => (
        <button key={t.path} className={`nav-item ${current === t.path ? 'active' : ''}`} onClick={() => navigate(t.path)} aria-current={current === t.path ? 'page' : undefined}>
          <span className="nav-icon"><Icon name={t.icon} size={24} /></span>
          <span className="nav-label">{t.label}</span>
        </button>
      ))}
    </nav>
  );
}
