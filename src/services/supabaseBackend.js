/**
 * Backend real con Supabase. Se activa automáticamente cuando
 * VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY están definidas.
 * El esquema SQL correspondiente está en supabase/schema.sql.
 */
import { createClient } from '@supabase/supabase-js';
import { SUPABASE } from '../config.js';
import { openingHours } from '../data/seed.js';

const sb = createClient(SUPABASE.url, SUPABASE.anonKey, {
  auth: { persistSession: true, autoRefreshToken: true },
});

const fail = (error, fallback) => {
  if (error) throw new Error(error.message || fallback);
};

/* ------------------------------ Mapeo de filas ------------------------------ */
const toCourt = (r) => ({
  id: r.id,
  ownerId: r.owner_id,
  name: r.name,
  type: r.type,
  pricePerHour: r.price_per_hour,
  rating: Number(r.rating || 0),
  reviews: r.reviews || 0,
  address: r.address,
  city: r.city,
  lat: r.lat,
  lng: r.lng,
  hours: { weekday: [r.open_weekday, r.close_weekday], weekend: [r.open_weekend, r.close_weekend] },
  amenities: r.amenities || [],
  description: r.description || '',
  phone: r.phone || '',
  photos: r.photos || [],
  theme: r.theme || undefined,
});

const toBooking = (r) => ({
  id: r.id,
  code: r.code,
  userId: r.user_id,
  courtId: r.court_id,
  date: r.date,
  hours: r.hours,
  total: r.total,
  status: r.status,
  createdAt: r.created_at,
});

async function profileFor(authUser) {
  if (!authUser) return null;
  const { data } = await sb.from('profiles').select('*').eq('id', authUser.id).maybeSingle();
  return {
    id: authUser.id,
    name: data?.name || authUser.user_metadata?.name || 'Jugador',
    email: authUser.email || '',
    phone: data?.phone || authUser.phone || '',
    avatar: data?.avatar_url || null,
    createdAt: authUser.created_at,
  };
}

/* ------------------------------- Autenticación ------------------------------ */
export const auth = {
  async getSession() {
    const { data } = await sb.auth.getSession();
    return profileFor(data.session?.user);
  },

  async signUpWithEmail({ name, email, password }) {
    const { data, error } = await sb.auth.signUp({ email, password, options: { data: { name } } });
    fail(error, 'No se pudo crear la cuenta.');
    if (!data.session) throw new Error('Revisa tu correo para confirmar la cuenta y luego inicia sesión.');
    return profileFor(data.user);
  },

  async signInWithEmail({ email, password }) {
    const { data, error } = await sb.auth.signInWithPassword({ email, password });
    fail(error, 'Correo o contraseña incorrectos.');
    return profileFor(data.user);
  },

  async sendOtp(phone) {
    const { error } = await sb.auth.signInWithOtp({ phone });
    fail(error, 'No se pudo enviar el código.');
    return { demoCode: null };
  },

  async verifyOtp(phone, code, name = '') {
    const { data, error } = await sb.auth.verifyOtp({ phone, token: code, type: 'sms' });
    fail(error, 'El código no es válido.');
    if (name) await sb.from('profiles').upsert({ id: data.user.id, name, phone });
    return profileFor(data.user);
  },

  async signInDemo() {
    throw new Error('La cuenta demo solo está disponible en modo local.');
  },

  async signOut() {
    await sb.auth.signOut();
  },

  async updateProfile(userId, patch) {
    const row = { id: userId };
    if ('name' in patch) row.name = patch.name;
    if ('phone' in patch) row.phone = patch.phone;
    if ('avatar' in patch) row.avatar_url = patch.avatar;
    const { error } = await sb.from('profiles').upsert(row);
    fail(error, 'No se pudo actualizar el perfil.');
    const { data } = await sb.auth.getUser();
    return profileFor(data.user);
  },
};

/* ---------------------------------- Canchas --------------------------------- */
async function uploadPhotos(photos, ownerId) {
  const urls = [];
  for (const [i, p] of photos.entries()) {
    if (!p.startsWith('data:')) {
      urls.push(p);
      continue;
    }
    const blob = await (await fetch(p)).blob();
    const path = `${ownerId}/${Date.now()}-${i}.jpg`;
    const { error } = await sb.storage.from('court-photos').upload(path, blob, { contentType: blob.type });
    fail(error, 'No se pudo subir la foto.');
    urls.push(sb.storage.from('court-photos').getPublicUrl(path).data.publicUrl);
  }
  return urls;
}

export const courts = {
  async list() {
    const { data, error } = await sb.from('courts').select('*').order('rating', { ascending: false });
    fail(error, 'No se pudieron cargar las canchas.');
    return data.map(toCourt);
  },

  async get(id) {
    const { data, error } = await sb.from('courts').select('*').eq('id', id).maybeSingle();
    fail(error, 'No se pudo cargar la cancha.');
    return data ? toCourt(data) : null;
  },

  async create(c, user) {
    const photos = await uploadPhotos(c.photos || [], user.id);
    const { data, error } = await sb
      .from('courts')
      .insert({
        owner_id: user.id,
        name: c.name,
        type: c.type,
        price_per_hour: c.pricePerHour,
        address: c.address,
        city: c.city,
        lat: c.lat,
        lng: c.lng,
        open_weekday: c.hours.weekday[0],
        close_weekday: c.hours.weekday[1],
        open_weekend: c.hours.weekend[0],
        close_weekend: c.hours.weekend[1],
        amenities: c.amenities,
        description: c.description,
        phone: c.phone,
        photos,
      })
      .select()
      .single();
    fail(error, 'No se pudo publicar la cancha.');
    return toCourt(data);
  },

  async occupiedHours(court, iso) {
    const { data, error } = await sb.from('booking_slots').select('hour').eq('court_id', court.id).eq('date', iso);
    fail(error, 'No se pudo cargar la disponibilidad.');
    return data.map((r) => r.hour);
  },

  openingHours,
};

/* --------------------------------- Reservas --------------------------------- */
export const bookings = {
  async listMine(userId) {
    const { data, error } = await sb.from('bookings').select('*').eq('user_id', userId).order('date', { ascending: false });
    fail(error, 'No se pudieron cargar tus reservas.');
    return data.map(toBooking);
  },

  /** La función SQL create_booking valida choques de horario de forma atómica. */
  async create({ court, date, hours }) {
    const { data, error } = await sb.rpc('create_booking', { p_court_id: court.id, p_date: date, p_hours: hours });
    fail(error, 'Alguien acaba de reservar uno de esos horarios. Elige otro.');
    return toBooking(data);
  },

  async cancel(bookingId) {
    const { data, error } = await sb.rpc('cancel_booking', { p_booking_id: bookingId });
    fail(error, 'No se pudo cancelar la reserva.');
    return toBooking(data);
  },
};
