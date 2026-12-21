// Configuración general de la app. Ajusta moneda/locale según tu país.
export const APP = {
  name: 'CanchaYa',
  locale: 'es-CO',
  currency: 'COP',
  defaultCenter: [4.6650, -74.0700], // Bogotá
};

export const SUPABASE = {
  url: import.meta.env?.VITE_SUPABASE_URL || '',
  anonKey: import.meta.env?.VITE_SUPABASE_ANON_KEY || '',
};

export const isSupabaseEnabled = Boolean(SUPABASE.url && SUPABASE.anonKey);

const env = import.meta.env || {};

/**
 * Panel de administración.
 * El PIN se lee de VITE_ADMIN_PIN (ver .env.example). Si no está definido, el panel queda deshabilitado.
 * Con Supabase el PIN NO se usa en el navegador: se valida en el servidor con la función verify_admin_pin.
 */
export const ADMIN = {
  pin: String(env.VITE_ADMIN_PIN || ''),
  maxAttempts: 5,
  lockSeconds: 60,
  sessionMinutes: 30,
};

/**
 * Pasarela de pago con tarjeta.
 * - 'mock'   → pasarela simulada para pruebas (tarjetas de prueba en el README).
 * - 'stripe' → Stripe Elements + un endpoint propio que crea el PaymentIntent.
 */
export const PAYMENTS = {
  provider: env.VITE_PAYMENT_PROVIDER || 'mock',
  stripePublishableKey: env.VITE_STRIPE_PUBLISHABLE_KEY || '',
  apiUrl: env.VITE_PAYMENTS_API_URL || '',
  holdMinutes: 15, // tiempo que se aparta el horario mientras se paga con tarjeta
};

export const COUNTRY_CODES = [
  { code: '+57', flag: '🇨🇴', name: 'Colombia' },
  { code: '+52', flag: '🇲🇽', name: 'México' },
  { code: '+54', flag: '🇦🇷', name: 'Argentina' },
  { code: '+56', flag: '🇨🇱', name: 'Chile' },
  { code: '+51', flag: '🇵🇪', name: 'Perú' },
  { code: '+593', flag: '🇪🇨', name: 'Ecuador' },
  { code: '+58', flag: '🇻🇪', name: 'Venezuela' },
  { code: '+507', flag: '🇵🇦', name: 'Panamá' },
  { code: '+506', flag: '🇨🇷', name: 'Costa Rica' },
  { code: '+502', flag: '🇬🇹', name: 'Guatemala' },
  { code: '+503', flag: '🇸🇻', name: 'El Salvador' },
  { code: '+504', flag: '🇭🇳', name: 'Honduras' },
  { code: '+591', flag: '🇧🇴', name: 'Bolivia' },
  { code: '+595', flag: '🇵🇾', name: 'Paraguay' },
  { code: '+598', flag: '🇺🇾', name: 'Uruguay' },
  { code: '+1', flag: '🇩🇴', name: 'Rep. Dominicana' },
  { code: '+34', flag: '🇪🇸', name: 'España' },
  { code: '+1', flag: '🇺🇸', name: 'Estados Unidos' },
];

export const AMENITIES = [
  { id: 'parqueo', label: 'Parqueo', icon: 'car' },
  { id: 'iluminacion', label: 'Iluminación', icon: 'bulb' },
  { id: 'duchas', label: 'Duchas', icon: 'droplet' },
  { id: 'tienda', label: 'Tienda', icon: 'bag' },
  { id: 'camerinos', label: 'Camerinos', icon: 'shirt' },
  { id: 'cubierta', label: 'Techada', icon: 'umbrella' },
];

export const COURT_TYPES = ['Fútbol 5', 'Fútbol 7', 'Fútbol 11'];
