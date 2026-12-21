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
