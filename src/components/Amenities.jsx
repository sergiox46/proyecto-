import { AMENITIES } from '../config.js';
import Icon from './Icon.jsx';

export default function Amenities({ ids = [], compact = false }) {
  const list = AMENITIES.filter((a) => ids.includes(a.id));
  if (!list.length) return null;
  return (
    <div className={`amenities ${compact ? 'amenities-compact' : ''}`}>
      {list.map((a) => (
        <span key={a.id} className="amenity" title={a.label}>
          <Icon name={a.icon} size={compact ? 15 : 18} />
          {!compact && a.label}
        </span>
      ))}
    </div>
  );
}
