import { useEffect, useRef } from 'react';
import { upcomingDays } from '../utils/date.js';

/** Selector horizontal de días: Hoy, Mañana y los próximos 7 días. */
export default function DayPicker({ value, onChange, count = 9 }) {
  const days = upcomingDays(count);
  const ref = useRef(null);

  useEffect(() => {
    ref.current?.querySelector('.day.active')?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
  }, [value]);

  return (
    <div className="day-picker" ref={ref} role="tablist" aria-label="Elige el día">
      {days.map((d) => (
        <button key={d.iso} role="tab" aria-selected={value === d.iso} className={`day ${value === d.iso ? 'active' : ''}`} onClick={() => onChange(d.iso)}>
          <span className="day-label">{d.label}</span>
          <span className="day-num">{d.dayNumber}</span>
          <span className="day-month">{d.month}</span>
        </button>
      ))}
    </div>
  );
}
