/**
 * Backend de demostración: guarda todo en localStorage.
 * Implementa exactamente la misma interfaz que supabaseBackend.js,
 * así la UI no cambia al conectar la base de datos real.
 */
import { ADMIN, PAYMENTS } from '../config.js';
import { SEED_COURTS, demoBookings, openingHours, seedOccupiedHours } from '../data/seed.js';
import { bookingCode, uid } from '../utils/format.js';
import { computeDeposit, normalizeSettings } from '../utils/payments.js';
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
    const user = { id: uid('u_'), name: name.trim(), email: normalized, phone: '', password, avatar: null, role: 'player', createdAt: new Date().toISOString() };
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
      u = { id: uid('u_'), name: name.trim() || 'Jugador', email: '', phone, avatar: null, role: 'player', createdAt: new Date().toISOString() };
      saveUsers([...list, u]);
    }
    return setSession(u);
  },

  async signInDemo() {
    await delay(200);
    const list = users();
    let u = list.find((x) => x.id === 'u_demo');
    if (!u) {
      u = { id: 'u_demo', name: 'Andrés Gómez', email: 'demo@canchaya.app', phone: '+57 310 555 0199', password: 'demo1234', avatar: null, role: 'admin', createdAt: new Date().toISOString() };
      saveUsers([...list, u]);
      const existing = storage.get('bookings', []);
      storage.set('bookings', [...existing.filter((b) => b.userId !== 'u_demo'), ...demoBookings('u_demo')]);
    }
    seedDemoActivity();
    if (u.role !== 'admin') {
      u = { ...u, role: 'admin' };
      saveUsers(users().map((x) => (x.id === u.id ? u : x)));
    }
    return setSession(u);
  },

  async getAccessToken() {
    return null;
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

  /** Horas ocupadas (por cualquier usuario) de una cancha en una fecha. Incluye reservas por validar. */
  async occupiedHours(court, iso) {
    const booked = allBookings()
      .filter((b) => b.courtId === court.id && b.date === iso && holdsSlot(b))
      .flatMap((b) => b.hours);
    return [...new Set([...seedOccupiedHours(court, iso), ...booked])];
  },

  openingHours,
};

/* --------------------------------- Reservas --------------------------------- */
const saveBookings = (list) => storage.set('bookings', list);

/** Libera los horarios apartados para pagar con tarjeta que nunca se pagaron. */
function sweepExpiredHolds() {
  const list = storage.get('bookings', []);
  let changed = false;
  const next = list.map((b) => {
    if (b.status === 'pending' && b.payment?.status === 'processing' && Date.now() - new Date(b.createdAt).getTime() > PAYMENTS.holdMinutes * 60000) {
      changed = true;
      return { ...b, status: 'cancelled', payment: { ...b.payment, status: 'expired' } };
    }
    return b;
  });
  if (changed) saveBookings(next);
  return next;
}

const allBookings = () => sweepExpiredHolds();
const holdsSlot = (b) => b.status === 'confirmed' || b.status === 'pending';

function updateBooking(id, fn) {
  let updated = null;
  const list = allBookings().map((b) => (b.id === id ? (updated = fn(b)) : b));
  if (!updated) throw new Error('No se encontró la reserva.');
  saveBookings(list);
  return updated;
}

export const bookings = {
  async listMine(userId) {
    await delay(120);
    return allBookings().filter((b) => b.userId === userId);
  },

  /**
   * Crea la reserva aplicando la regla de anticipo vigente.
   * - Sin anticipo           → confirmada al instante.
   * - Tarjeta                → "pending/processing": aparta el horario mientras se cobra.
   * - Transferencia          → "pending/pending": espera validación del administrador.
   */
  async create({ user, court, date, hours, method = 'none', transfer = null }) {
    await delay(500);
    const taken = await courts.occupiedHours(court, date);
    if (hours.some((h) => taken.includes(h))) throw new Error('Alguien acaba de reservar uno de esos horarios. Elige otro.');

    const total = court.pricePerHour * hours.length;
    const calc = computeDeposit(await settings.get(), total);
    if (calc.required && !calc.methods.includes(method)) throw new Error('Elige un método de pago habilitado para el anticipo.');
    if (method === 'transfer' && !transfer?.reference?.trim()) throw new Error('Escribe el número de comprobante de la transferencia.');

    const paymentMethod = calc.required ? method : 'none';
    const booking = {
      id: uid('b_'),
      code: bookingCode(),
      userId: user.id,
      userName: user.name,
      userContact: user.phone || user.email,
      courtId: court.id,
      date,
      hours: [...hours].sort((a, b) => a - b),
      total,
      status: paymentMethod === 'none' ? 'confirmed' : 'pending',
      payment: {
        method: paymentMethod,
        deposit: calc.deposit,
        balance: calc.balance,
        rule: calc.rule,
        status: paymentMethod === 'none' ? 'not_required' : paymentMethod === 'card' ? 'processing' : 'pending',
        reference: transfer?.reference?.trim() || null,
        proof: transfer?.proof || null,
        paidAt: null,
        providerId: null,
      },
      createdAt: new Date().toISOString(),
    };
    saveBookings([...allBookings(), booking]);
    return booking;
  },

  /** La pasarela aprobó el cobro del anticipo. */
  async confirmCardPayment(bookingId, { providerId, brand, last4 }) {
    await delay(150);
    return updateBooking(bookingId, (b) => ({
      ...b,
      status: 'confirmed',
      payment: { ...b.payment, status: 'approved', providerId, brand, last4, paidAt: new Date().toISOString() },
    }));
  },

  /** La pasarela rechazó el cobro: se libera el horario. */
  async failCardPayment(bookingId, message) {
    await delay(100);
    return updateBooking(bookingId, (b) => ({ ...b, status: 'cancelled', payment: { ...b.payment, status: 'failed', error: message } }));
  },

  async cancel(bookingId) {
    await delay(300);
    return updateBooking(bookingId, (b) => ({ ...b, status: 'cancelled' }));
  },
};

/* ------------------------------- Ajustes de pago ------------------------------ */
export const settings = {
  async get() {
    return normalizeSettings(storage.get('paymentSettings', {}));
  },

  async update(user, patch) {
    await delay(150);
    requireAdmin(user);
    const next = normalizeSettings({ ...(await settings.get()), ...patch, updatedAt: new Date().toISOString() });
    storage.set('paymentSettings', next);
    return next;
  },
};

/* ------------------------------------ Admin ----------------------------------- */
function requireAdmin(user) {
  const u = user && users().find((x) => x.id === user.id);
  if (u?.role !== 'admin') throw new Error('Acceso denegado: tu cuenta no tiene permisos de administrador.');
}

export const admin = {
  /**
   * Verifica el PIN con límite de intentos.
   * Devuelve { ok, remaining, lockedUntil }.
   */
  async verifyPin(user, pin) {
    await delay(350);
    requireAdmin(user);
    if (!ADMIN.pin) throw new Error('El panel está deshabilitado: define VITE_ADMIN_PIN en tu archivo .env.');
    const lock = storage.get('adminLock', { fails: 0, until: 0 });
    if (lock.until > Date.now()) return { ok: false, remaining: 0, lockedUntil: lock.until };
    if (pin === ADMIN.pin) {
      storage.set('adminLock', { fails: 0, until: 0 });
      return { ok: true };
    }
    const fails = (lock.until && lock.until <= Date.now() ? 0 : lock.fails) + 1;
    const until = fails >= ADMIN.maxAttempts ? Date.now() + ADMIN.lockSeconds * 1000 : 0;
    storage.set('adminLock', { fails: until ? 0 : fails, until });
    return { ok: false, remaining: until ? 0 : ADMIN.maxAttempts - fails, lockedUntil: until || null };
  },

  async lockStatus() {
    const lock = storage.get('adminLock', { fails: 0, until: 0 });
    return { lockedUntil: lock.until > Date.now() ? lock.until : null, remaining: ADMIN.maxAttempts - lock.fails };
  },

  async listBookings(user) {
    await delay(150);
    requireAdmin(user);
    const names = Object.fromEntries(users().map((u) => [u.id, u.name]));
    return allBookings().map((b) => ({ ...b, userName: b.userName || names[b.userId] || 'Jugador' }));
  },

  /** Aprueba o rechaza una transferencia. Rechazar libera el horario. */
  async reviewTransfer(user, bookingId, approve, note = '') {
    await delay(250);
    requireAdmin(user);
    return updateBooking(bookingId, (b) => {
      if (b.payment?.method !== 'transfer' || b.status !== 'pending') throw new Error('Esta reserva ya fue revisada.');
      return approve
        ? { ...b, status: 'confirmed', payment: { ...b.payment, status: 'approved', paidAt: new Date().toISOString(), reviewedBy: user.id, note } }
        : { ...b, status: 'rejected', payment: { ...b.payment, status: 'rejected', reviewedBy: user.id, note } };
    });
  },
};

/** Actividad de ejemplo para que el panel admin tenga datos desde el inicio. */
function seedDemoActivity() {
  if (storage.get('demoActivity')) return;
  const today = new Date();
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const plusDays = (n) => iso(new Date(today.getFullYear(), today.getMonth(), today.getDate() + n));
  const mk = (id, name, courtId, date, hours, method, status, payStatus, reference) => {
    const court = SEED_COURTS.find((c) => c.id === courtId);
    const total = court.pricePerHour * hours.length;
    const deposit = Math.round((total * 0.3) / 100) * 100;
    return {
      id, code: `CY-${id.slice(-5).toUpperCase()}`, userId: `guest_${id}`, userName: name, userContact: '+57 300 000 0000',
      courtId, date, hours, total, status,
      payment: { method, deposit, balance: total - deposit, rule: 'porcentaje:30', status: payStatus, reference, proof: null, paidAt: payStatus === 'approved' ? new Date().toISOString() : null, providerId: method === 'card' ? 'mock_pi_demo' : null, brand: method === 'card' ? 'Visa' : undefined, last4: method === 'card' ? '4242' : undefined },
      createdAt: new Date().toISOString(),
    };
  };
  const h = Math.min(Math.max(today.getHours() + 2, 8), 21);
  const extra = [
    mk('demo-x1aa1', 'Camila Rojas', 'c1', plusDays(0), [h], 'card', 'confirmed', 'approved', null),
    mk('demo-x2bb2', 'Julián Torres', 'c4', plusDays(0), [Math.min(h + 1, 19)], 'transfer', 'pending', 'pending', 'TRF-884213'),
    mk('demo-x3cc3', 'Sofía Herrera', 'c5', plusDays(1), [20], 'transfer', 'pending', 'pending', 'NEQUI-55120'),
    mk('demo-x4dd4', 'Mateo Vargas', 'c3', plusDays(1), [18, 19], 'card', 'confirmed', 'approved', null),
  ];
  saveBookings([...storage.get('bookings', []), ...extra]);
  storage.set('demoActivity', true);
}
