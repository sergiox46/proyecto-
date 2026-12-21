// Datos de ejemplo realistas para probar el flujo completo sin backend.
import { addDays, fromISODate, isWeekend, toISODate, todayISO } from '../utils/date.js';

export const SEED_COURTS = [
  {
    id: 'c1',
    ownerId: 'owner-demo',
    name: 'La Bombonera 5',
    type: 'Fútbol 5',
    pricePerHour: 90000,
    rating: 4.8,
    reviews: 214,
    address: 'Cra. 15 #93-47, Chicó Norte',
    city: 'Bogotá',
    lat: 4.6767,
    lng: -74.0484,
    hours: { weekday: [6, 23], weekend: [7, 22] },
    amenities: ['parqueo', 'iluminacion', 'duchas', 'tienda', 'camerinos'],
    description: 'Grama sintética de última generación, malla perimetral completa y graderías para tus amigos.',
    phone: '+57 300 000 0001',
    theme: { grass: '#1f9d55', grass2: '#178a49', sky: '#0e3b24' },
    photos: [],
  },
  {
    id: 'c2',
    ownerId: 'owner-demo',
    name: 'Estadio Rincón del Gol',
    type: 'Fútbol 7',
    pricePerHour: 140000,
    rating: 4.6,
    reviews: 158,
    address: 'Av. Suba #116-20, Suba',
    city: 'Bogotá',
    lat: 4.7016,
    lng: -74.0712,
    hours: { weekday: [7, 23], weekend: [7, 23] },
    amenities: ['parqueo', 'iluminacion', 'tienda', 'camerinos'],
    description: 'Cancha amplia de Fútbol 7 con iluminación LED. Ideal para torneos empresariales.',
    phone: '+57 300 000 0002',
    theme: { grass: '#16a34a', grass2: '#15803d', sky: '#12301f' },
    photos: [],
  },
  {
    id: 'c3',
    ownerId: 'owner-demo',
    name: 'Arena Techada Galerías',
    type: 'Fútbol 5',
    pricePerHour: 110000,
    rating: 4.9,
    reviews: 302,
    address: 'Calle 53 #24-18, Galerías',
    city: 'Bogotá',
    lat: 4.6421,
    lng: -74.0763,
    hours: { weekday: [8, 23], weekend: [8, 22] },
    amenities: ['iluminacion', 'duchas', 'tienda', 'camerinos', 'cubierta'],
    description: 'Cancha 100% techada: juega llueva o truene. Balones y petos incluidos.',
    phone: '+57 300 000 0003',
    theme: { grass: '#22c55e', grass2: '#16a34a', sky: '#1b2b22' },
    photos: [],
  },
  {
    id: 'c4',
    ownerId: 'owner-demo',
    name: 'Complejo El Campín 11',
    type: 'Fútbol 11',
    pricePerHour: 320000,
    rating: 4.5,
    reviews: 87,
    address: 'Cra. 30 #57-60, Teusaquillo',
    city: 'Bogotá',
    lat: 4.6468,
    lng: -74.0779,
    hours: { weekday: [6, 22], weekend: [6, 20] },
    amenities: ['parqueo', 'iluminacion', 'duchas', 'camerinos'],
    description: 'Cancha reglamentaria de Fútbol 11 con medidas FIFA y gradería para 300 personas.',
    phone: '+57 300 000 0004',
    theme: { grass: '#15803d', grass2: '#166534', sky: '#0f2a1b' },
    photos: [],
  },
  {
    id: 'c5',
    ownerId: 'owner-demo',
    name: 'Golazo Kennedy',
    type: 'Fútbol 7',
    pricePerHour: 100000,
    rating: 4.3,
    reviews: 64,
    address: 'Av. 1 de Mayo #72-15, Kennedy',
    city: 'Bogotá',
    lat: 4.6232,
    lng: -74.1386,
    hours: { weekday: [8, 22], weekend: [7, 22] },
    amenities: ['parqueo', 'iluminacion', 'tienda'],
    description: 'Precio justo, buena grama y parqueadero gratis para clientes.',
    phone: '+57 300 000 0005',
    theme: { grass: '#1ea85a', grass2: '#168447', sky: '#132a1e' },
    photos: [],
  },
];

/** Hash determinista para generar ocupación estable por cancha/fecha/hora. */
function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  // Mezcla final (murmur3 fmix32) para que horas consecutivas no queden correlacionadas.
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}

/** Horas "ocupadas por otros clientes" en los datos de ejemplo. */
export function seedOccupiedHours(court, iso) {
  if (!court.id.startsWith('c')) return [];
  const [open, close] = openingHours(court, iso);
  const weekend = isWeekend(iso);
  const out = [];
  for (let h = open; h < close; h++) {
    const prime = h >= 18 && h <= 21;
    let p = prime ? 0.55 : h < 9 ? 0.12 : 0.25;
    if (weekend) p += 0.15;
    if (hash(`${court.id}|${iso}|${h}`) < p) out.push(h);
  }
  // Garantiza que "Rincón del Gol" aparezca ocupada ahora mismo para demostrar el estado.
  if (court.id === 'c2' && iso === todayISO()) {
    const now = new Date().getHours();
    if (now >= open && now < close && !out.includes(now)) out.push(now);
  }
  return out;
}

export function openingHours(court, iso) {
  return isWeekend(iso) ? court.hours.weekend : court.hours.weekday;
}

/** Historial del usuario demo, relativo a la fecha actual para que siempre tenga sentido. */
export function demoBookings(userId) {
  const today = new Date();
  const lastSat = addDays(today, -(((today.getDay() + 1) % 7) || 7));
  const iso = (d) => toISODate(d);
  const mk = (id, courtId, date, hours, code) => {
    const court = SEED_COURTS.find((c) => c.id === courtId);
    return {
      id,
      code,
      userId,
      courtId,
      date,
      hours,
      total: court.pricePerHour * hours.length,
      status: 'confirmed',
      payment: {
        method: 'card',
        deposit: Math.round((court.pricePerHour * hours.length * 0.3) / 100) * 100,
        balance: court.pricePerHour * hours.length - Math.round((court.pricePerHour * hours.length * 0.3) / 100) * 100,
        rule: 'porcentaje:30',
        status: 'approved',
        brand: 'Visa',
        last4: '4242',
        providerId: `mock_pi_${id}`,
        paidAt: fromISODate(date).toISOString(),
      },
      createdAt: fromISODate(date).toISOString(),
    };
  };
  return [
    mk('demo-b1', 'c1', iso(addDays(lastSat, -12)), [19], 'CY-D3M01'),
    mk('demo-b2', 'c1', iso(addDays(lastSat, -7)), [9, 10], 'CY-D3M02'),
    mk('demo-b3', 'c2', iso(lastSat), [20], 'CY-D3M03'),
    mk('demo-b4', 'c1', iso(addDays(today, -2)), [18], 'CY-D3M04'),
    mk('demo-b5', 'c3', iso(addDays(today, 2)), [19, 20], 'CY-D3M05'),
  ];
}
