import { goBack } from '../lib/router.js';
import Icon from './Icon.jsx';

export default function TopBar({ title, back, right, transparent = false }) {
  return (
    <header className={`topbar ${transparent ? 'topbar-transparent' : ''}`}>
      {back ? (
        <button className="icon-btn" onClick={() => goBack(typeof back === 'string' ? back : '/')} aria-label="Volver">
          <Icon name="back" />
        </button>
      ) : <span className="topbar-spacer" />}
      {title && <h1 className="topbar-title">{title}</h1>}
      <div className="topbar-right">{right}</div>
    </header>
  );
}
