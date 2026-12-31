/**
 * Limpia lo que escriben las personas. React ya lo muestra como texto y no como HTML; esto evita
 * además que viaje algo raro a otras pantallas, correos o exportaciones. La base aplica las
 * mismas reglas (private.limpiar en supabase/seguridad.sql), así que no depende del teléfono.
 */
// eslint-disable-next-line no-control-regex
const INVISIBLES = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u200B\u200E\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g
const ETIQUETA = /<[a-zA-Z/!?][^<>]*>?/g

export function limpiar(texto: string, largo = 2000): string {
  let t = texto.replace(INVISIBLES, '')
  // Se repite porque al quitar una etiqueta se puede formar otra. "<3" se queda.
  for (let antes = ''; antes !== t; ) {
    antes = t
    t = t.replace(ETIQUETA, '')
  }
  return t.slice(0, largo)
}

/** Limpia todos los textos de un dato, por dentro. Las direcciones de archivos se dejan igual. */
export function limpiarTodo<T>(dato: T): T {
  if (typeof dato === 'string') return (/^(blob:|data:image\/)/.test(dato) ? dato : limpiar(dato)) as T
  if (Array.isArray(dato)) return dato.map(limpiarTodo) as T
  if (dato && Object.getPrototypeOf(dato) === Object.prototype) return Object.fromEntries(Object.entries(dato).map(([k, v]) => [k, limpiarTodo(v)])) as T
  return dato
}
