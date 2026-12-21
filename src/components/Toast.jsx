import { useApp } from '../context/AppContext.jsx';
import Icon from './Icon.jsx';

export default function Toast() {
  const { toastMsg } = useApp();
  if (!toastMsg) return null;
  return (
    <div key={toastMsg.id} className={`toast toast-${toastMsg.type}`} role="status">
      <Icon name={toastMsg.type === 'error' ? 'info' : 'check'} size={18} />
      <span>{toastMsg.message}</span>
    </div>
  );
}
