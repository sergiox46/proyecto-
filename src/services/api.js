/**
 * Punto único de acceso a datos. La UI solo importa `getApi()`.
 * - Sin variables de Supabase → backend local de demostración (localStorage).
 * - Con VITE_SUPABASE_URL + VITE_SUPABASE_ANON_KEY → Supabase real.
 */
import { isSupabaseEnabled } from '../config.js';
import * as mock from './mockBackend.js';

let apiPromise;

export function getApi() {
  if (!apiPromise) {
    apiPromise = isSupabaseEnabled ? import('./supabaseBackend.js') : Promise.resolve(mock);
  }
  return apiPromise;
}

export const isDemoMode = !isSupabaseEnabled;
