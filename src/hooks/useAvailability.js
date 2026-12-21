import { useCallback, useEffect, useState } from 'react';
import { useApp } from '../context/AppContext.jsx';
import { todayISO } from '../utils/date.js';

/** Estado de cada hora de una cancha en una fecha: 'free' | 'booked' | 'past' */
export function useAvailability(court, date) {
  const { api, bookings } = useApp();
  const [state, setState] = useState({ loading: true, slots: [] });

  const load = useCallback(async () => {
    if (!api || !court) return;
    setState((s) => ({ ...s, loading: true }));
    const occupied = await api.courts.occupiedHours(court, date);
    setState({ loading: false, slots: buildSlots(api.courts.openingHours(court, date), occupied, date) });
  }, [api, court, date]);

  // También se recarga cuando cambian mis reservas (crear/cancelar).
  useEffect(() => {
    load();
  }, [load, bookings]);

  return { ...state, reload: load };
}

export function buildSlots([open, close], occupied, date) {
  const isToday = date === todayISO();
  const nowHour = new Date().getHours();
  const slots = [];
  for (let h = open; h < close; h++) {
    const status = isToday && h <= nowHour ? (occupied.includes(h) && h === nowHour ? 'booked' : 'past') : occupied.includes(h) ? 'booked' : 'free';
    slots.push({ hour: h, status });
  }
  return slots;
}

/** Disponibilidad "ahora mismo" de todas las canchas → { [id]: { now: bool, freeToday: n } } */
export function useTodayStatus(courts) {
  const { api, bookings } = useApp();
  const [status, setStatus] = useState({});
  useEffect(() => {
    if (!api || !courts.length) return;
    let alive = true;
    (async () => {
      const date = todayISO();
      const h = new Date().getHours();
      const entries = await Promise.all(
        courts.map(async (c) => {
          const [open, close] = api.courts.openingHours(c, date);
          const occ = await api.courts.occupiedHours(c, date);
          const isOpen = h >= open && h < close;
          const freeToday = buildSlots([open, close], occ, date).filter((s) => s.status === 'free').length;
          return [c.id, { open: isOpen, now: isOpen && !occ.includes(h), freeToday }];
        })
      );
      if (alive) setStatus(Object.fromEntries(entries));
    })();
    return () => {
      alive = false;
    };
  }, [api, courts, bookings]);
  return status;
}
