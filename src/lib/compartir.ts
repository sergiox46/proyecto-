/** Abre el menú de compartir del teléfono o copia el texto. Devuelve si salió. */
export async function compartir(texto: string, avisar: (t: string) => void): Promise<boolean> {
  try {
    if (navigator.share) await navigator.share({ text: texto })
    else {
      await navigator.clipboard.writeText(texto)
      avisar('Mensaje copiado. Pégalo en el chat.')
    }
    return true
  } catch (e) {
    // Cerrar el menú de compartir no es un error.
    if ((e as Error).name !== 'AbortError') avisar('No se pudo compartir desde este navegador.')
    return false
  }
}
