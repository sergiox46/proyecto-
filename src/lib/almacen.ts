/** Preferencias en el teléfono. Si el navegador bloquea el almacenamiento, la app sigue con los valores por defecto. */
export function leer<T extends string>(clave: string, validos: readonly T[], defecto: T): T {
  try {
    const v = localStorage.getItem(`cancha:${clave}`) as T
    return validos.includes(v) ? v : defecto
  } catch {
    return defecto
  }
}

export function guardar(clave: string, valor: string): void {
  try {
    localStorage.setItem(`cancha:${clave}`, valor)
  } catch {
    /* sin almacenamiento */
  }
}
