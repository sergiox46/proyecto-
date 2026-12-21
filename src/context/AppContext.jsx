import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { getApi } from '../services/api.js';
import { ADMIN } from '../config.js';
import { storage } from '../services/storage.js';
import { normalizeSettings } from '../utils/payments.js';

const ADMIN_KEY = 'canchaya:adminSession';
const readAdminSession = () => {
  try {
    const s = JSON.parse(sessionStorage.getItem(ADMIN_KEY));
    return s && s.until > Date.now() ? s : null;
  } catch {
    return null;
  }
};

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
  const [settings, setSettings] = useState(normalizeSettings());
  const [adminSession, setAdminSession] = useState(readAdminSession);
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
      const [session, list, cfg] = await Promise.all([a.auth.getSession(), a.courts.list(), a.settings.get()]);
      setUser(session);
      setCourts(list);
      setSettings(cfg);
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

  /** Ajustes de anticipo: se vuelven a leer al abrir el checkout para usar siempre los vigentes. */
  const refreshSettings = useCallback(async () => {
    if (!apiRef.current) return null;
    const cfg = await apiRef.current.settings.get();
    setSettings(cfg);
    return cfg;
  }, []);

  const updateSettings = useCallback(async (patch) => {
    const cfg = await apiRef.current.settings.update(userRef.current, patch);
    setSettings(cfg);
    return cfg;
  }, []);

  const unlockAdmin = useCallback((userId) => {
    const s = { userId, until: Date.now() + ADMIN.sessionMinutes * 60000 };
    try { sessionStorage.setItem(ADMIN_KEY, JSON.stringify(s)); } catch { /* sin almacenamiento */ }
    setAdminSession(s);
  }, []);

  const lockAdmin = useCallback(() => {
    try { sessionStorage.removeItem(ADMIN_KEY); } catch { /* sin almacenamiento */ }
    setAdminSession(null);
  }, []);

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
    try { sessionStorage.removeItem(ADMIN_KEY); } catch { /* sin almacenamiento */ }
    setAdminSession(null);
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

  const isAdmin = user?.role === 'admin';
  const adminUnlocked = Boolean(isAdmin && adminSession && adminSession.userId === user.id && adminSession.until > Date.now());

  const value = useMemo(
    () => ({
      api, ready, user, guest, courts, bookings, toastMsg, authSheet, settings, isAdmin, adminUnlocked,
      setUser, refreshBookings, refreshCourts, toast, enterAsGuest, signedIn, signOut, requireAuth, setAuthSheet,
      refreshSettings, updateSettings, unlockAdmin, lockAdmin,
    }),
    [api, ready, user, guest, courts, bookings, toastMsg, authSheet, settings, isAdmin, adminUnlocked, refreshBookings, refreshCourts, toast, enterAsGuest, signedIn, signOut, requireAuth, refreshSettings, updateSettings, unlockAdmin, lockAdmin]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export const useApp = () => useContext(AppContext);
