import { useEffect, useState } from 'react'

/** Solo la exponen los navegadores Chromium; en iPhone el modo lite automático depende de estar sin conexión. */
interface Conexion extends EventTarget {
  saveData?: boolean
  effectiveType?: string
}

const conexion = () => (navigator as Navigator & { connection?: Conexion }).connection

function medir() {
  const c = conexion()
  return {
    enLinea: navigator.onLine,
    lenta: Boolean(c?.saveData) || ['slow-2g', '2g', '3g'].includes(c?.effectiveType ?? ''),
  }
}

export function useRed() {
  const [red, setRed] = useState(medir)
  useEffect(() => {
    const actualizar = () => setRed(medir())
    const c = conexion()
    window.addEventListener('online', actualizar)
    window.addEventListener('offline', actualizar)
    c?.addEventListener('change', actualizar)
    return () => {
      window.removeEventListener('online', actualizar)
      window.removeEventListener('offline', actualizar)
      c?.removeEventListener('change', actualizar)
    }
  }, [])
  return red
}
