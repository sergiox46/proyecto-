import { formatHour } from '../utils/date.js';

const LABEL = { free: 'Disponible', booked: 'Reservado', past: 'Pasado', selected: 'Seleccionado' };

/** Cuadrícula de horarios por hora con código de color. */
export default function SlotGrid({ slots, selected = [], onToggle, loading }) {
  if (loading) {
    return (
      <div className="slot-grid">
        {Array.from({ length: 12 }).map((_, i) => <div key={i} className="slot skeleton" />)}
      </div>
    );
  }
  if (!slots.length) return <p className="muted center">La cancha no abre este día.</p>;

  return (
    <>
      <div className="slot-legend">
        <span><i className="dot dot-free" /> Disponible</span>
        <span><i className="dot dot-selected" /> Seleccionado</span>
        <span><i className="dot dot-booked" /> Reservado</span>
      </div>
      <div className="slot-grid">
        {slots.map((s) => {
          const isSel = selected.includes(s.hour);
          const status = isSel ? 'selected' : s.status;
          return (
            <button
              key={s.hour}
              className={`slot slot-${status}`}
              disabled={s.status !== 'free'}
              onClick={() => onToggle(s.hour)}
              aria-pressed={isSel}
              aria-label={`${formatHour(s.hour)} ${LABEL[status]}`}
            >
              <span className="slot-time">{formatHour(s.hour).replace(':00', '')}</span>
              <span className="slot-state">{LABEL[status]}</span>
            </button>
          );
        })}
      </div>
    </>
  );
}
