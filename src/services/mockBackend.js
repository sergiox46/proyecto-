/**
 * Backend de demostración: guarda todo en localStorage.
 * Implementa exactamente la misma interfaz que supabaseBackend.js,
 * así la UI no cambia al conectar la base de datos real.
 */
import { SEED_COURTS, demoBookings, openingHours, seedOccupiedHours } from '../data/seed.js';
import { bookingCode, uid } from '../utils/format.js';
import { storage } from './storage.js';

const delay = (ms = 250) => new Promise((r) => setTimeout(r, ms));
const DEMO_OTP = '123456';

const users = () => storage.get('users', []);
const saveUsers = (list) => storage.set('users', list);
const publicUser = ({ password, ...u }) => u;

function setSession(user) {
  storage.set('session', { userId: user.id });
  return publicUser(user);
}

/* ------------------------------- Autenticación ------------------------------ */
export const auth = {
  async getSession() {
    const s = storage.get('session');
    if (!s) return null;
    const u = users().find((x) => x.id === s.userId);
    return u ? publicUser(u) : null;
  },

  async signUpWithEmail({ name, email, password }) {
    await delay();
    const list = users();
    const normalized = email.trim().toLowerCase();
    if (list.some((u) => u.email === normalized)) throw new Error('Ya existe una cuenta con ese correo. Inicia sesión.');
    const user = { id: uid('u_'), name: name.trim(), email: normalized, phone: '', password, avatar: null, createdAt: new Date().toISOString() };
    saveUsers([...list, user]);
    return setSession(user);
  },

  async signInWithEmail({ email, password }) {
    await delay();
    const u = users().find((x) => x.email === email.trim().toLowerCase());
    if (!u || u.password !== password) throw new Error('Correo o contraseña incorrectos.');
    return setSession(u);
  },

  /** Envía el código OTP. En modo demo el código siempre es 123456. */
  async sendOtp(phone) {
    await delay(500);
    if (!/^\+\d{8,15}$/.test(phone)) throw new Error('Revisa el número de teléfono.');
    storage.set('otp', { phone, code: DEMO_OTP, at: Date.now() });
    return { demoCode: DEMO_OTP };
  },

  async verifyOtp(phone, code, name = '') {
    await delay(400);
    const otp = storage.get('otp');
    if (!otp || otp.phone !== phone || otp.code !== code) throw new Error('El código no es válido. Intenta de nuevo.');
    storage.remove('otp');
    const list = users();
    let u = list.find((x) => x.phone === phone);
    if (!u) {
      u = { id: uid('u_'), name: name.trim() || 'Jugador', email: '', phone, avatar: null, createdAt: new Date().toISOString() };
      saveUsers([...list, u]);
    }
    return setSession(u);
  },

  async signInDemo() {
    await delay(200);
    const list = users();
    let u = list.find((x) => x.id === 'u_demo');
    if (!u) {
      u = { id: 'u_demo', name: 'Andrés Gómez', email: 'demo@canchaya.app', phone: '+57 310 555 0199', password: 'demo1234', avatar: null, createdAt: new Date().toISOString() };
      saveUsers([...list, u]);
      const existing = storage.get('bookings', []);
      storage.set('bookings', [...existing.filter((b) => b.userId !== 'u_demo'), ...demoBookings('u_demo')]);
    }
    return setSession(u);
  },

  async signOut() {
    storage.remove('session');
  },

  async updateProfile(userId, patch) {
    await delay(150);
    const list = users().map((u) => (u.id === userId ? { ...u, ...patch } : u));
    saveUsers(list);
    return publicUser(list.find((u) => u.id === userId));
  },
};

/* ---------------------------------- Canchas --------------------------------- */
export const courts = {
  async list() {
    await delay(150);
    return [...storage.get('courts', []), ...SEED_COURTS];
  },

  async get(id) {
    const all = await courts.list();
    return all.find((c) => c.id === id) || null;
  },

  async create(data, user) {
    await delay(400);
    const court = { ...data, id: uid('court_'), ownerId: user?.id || 'anon', rating: 0, reviews: 0, createdAt: new Date().toISOString() };
    storage.set('courts', [court, ...storage.get('courts', [])]);
    return court;
  },

  /** Horas ocupadas (por cualquier usuario) de una cancha en una fecha. */
  async occupiedHours(court, iso) {
    const booked = storage
      .get('bookings', [])
      .filter((b) => b.courtId === court.id && b.date === iso && b.status === 'confirmed')
      .flatMap((b) => b.hours);
    return [...new Set([...seedOccupiedHours(court, iso), ...booked])];
  },

  openingHours,
};

/* --------------------------------- Reservas --------------------------------- */
export const bookings = {
  async listMine(userId) {
    await delay(120);
    return storage.get('bookings', []).filter((b) => b.userId === userId);
  },

  async create({ user, court, date, hours }) {
    await delay(600);
    const taken = await courts.occupiedHours(court, date);
    const conflict = hours.filter((h) => taken.includes(h));
    if (conflict.length) throw new Error('Alguien acaba de reservar uno de esos horarios. Elige otro.');
    const booking = {
      id: uid('b_'),
      code: bookingCode(),
      userId: user.id,
      courtId: court.id,
      date,
      hours: [...hours].sort((a, b) => a - b),
      total: court.pricePerHour * hours.length,
      status: 'confirmed',
      createdAt: new Date().toISOString(),
    };
    storage.set('bookings', [...storage.get('bookings', []), booking]);
    return booking;
  },

  async cancel(bookingId) {
    await delay(300);
    const list = storage.get('bookings', []).map((b) => (b.id === bookingId ? { ...b, status: 'cancelled' } : b));
    storage.set('bookings', list);
    return list.find((b) => b.id === bookingId);
  },
};
