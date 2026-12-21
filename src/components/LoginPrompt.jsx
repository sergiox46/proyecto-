import { useApp } from '../context/AppContext.jsx';
import Icon from './Icon.jsx';

export default function LoginPrompt({ icon = 'user', title, text }) {
  const { requireAuth } = useApp();
  return (
    <div className="empty login-prompt">
      <span className="empty-icon"><Icon name={icon} size={34} /></span>
      <h2>{title}</h2>
      <p className="muted">{text}</p>
      <button className="btn btn-primary btn-lg" onClick={() => requireAuth(() => {}, 'Crea tu cuenta gratis o inicia sesión')}>
        Iniciar sesión o registrarme
      </button>
    </div>
  );
}
