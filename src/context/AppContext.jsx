import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { getApi } from '../services/api.js';
import { storage } from '../services/storage.js';

const AppContext = createContext(null);

export function AppProvider({ children }) {
  const [api, setApi] = useState(null);
  const [user, setUser] = useState(null);
  const [guest, setGuest] = useState(() => storage.get('guest', false));
  const [ready, setReady] = useState(false);
  const [courts, setCourts] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [toastMsg, setToastMsg] = useState(null);
  const [authSheet, setAuthSheet] = useState(null); // { reason, onSuccess }
  const toastTimer = useRef();
  // Referencias al valor más reciente: las acciones diferidas (p. ej. tras iniciar sesión
  // desde la hoja de acceso) no deben usar un usuario "viejo" capturado en un cierre.
  const userRef = useRef(null);
  const apiRef = useRef(null);
  userRef.current = user;
  apiRef.current = api;

  useEffect(() => {
    (async () => {
      const a = await getApi();
      setApi(a);
      const [session, list] = await Promise.all([a.auth.getSession(), a.courts.list()]);
      setUser(session);
      setCourts(list);
      setReady(true);
    })();
  }, []);

  const refreshBookings = useCallback(async () => {
    const a = apiRef.current;
    const u = userRef.current;
    if (!a || !u) return setBookings([]);
    const list = await a.bookings.listMine(u.id);
    if (userRef.current?.id === u.id) setBookings(list);
  }, []);

  useEffect(() => {
    refreshBookings();
  }, [api, user, refreshBookings]);

  const refreshCourts = useCallback(async () => {
    if (api) setCourts(await api.courts.list());
  }, [api]);

  const toast = useCallback((message, type = 'ok') => {
    clearTimeout(toastTimer.current);
    setToastMsg({ message, type, id: Date.now() });
    toastTimer.current = setTimeout(() => setToastMsg(null), 3200);
  }, []);

  const enterAsGuest = useCallback(() => {
    storage.set('guest', true);
    setGuest(true);
  }, []);

  const signedIn = useCallback((u) => {
    userRef.current = u;
    setUser(u);
    storage.set('guest', false);
    setGuest(false);
  }, []);

  const signOut = useCallback(async () => {
    await api.auth.signOut();
    userRef.current = null;
    setUser(null);
    setBookings([]);
    storage.set('guest', false);
    setGuest(false);
  }, [api]);

  /** Ejecuta `action(user)` si hay sesión; si no, abre el registro y la ejecuta después. */
  const requireAuth = useCallback(
    (action, reason = 'Inicia sesión para continuar') => {
      if (user) return action(user);
      setAuthSheet({ reason, onSuccess: action });
    },
    [user]
  );

  const value = useMemo(
    () => ({
      api, ready, user, guest, courts, bookings, toastMsg, authSheet,
      setUser, refreshBookings, refreshCourts, toast, enterAsGuest, signedIn, signOut, requireAuth, setAuthSheet,
    }),
    [api, ready, user, guest, courts, bookings, toastMsg, authSheet, refreshBookings, refreshCourts, toast, enterAsGuest, signedIn, signOut, requireAuth]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export const useApp = () => useContext(AppContext);
