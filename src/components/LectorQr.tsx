import { useEffect, useRef, useState } from 'react'

const CADA_MS = 180
const LADO = 480

/** Cámara trasera que avisa cada código nuevo que ve. Se apaga al salir o al minimizar. */
export function LectorQr({ alLeer }: { alLeer: (texto: string) => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const leer = useRef(alLeer)
  leer.current = alLeer
  const [problema, setProblema] = useState('')
  const [lista, setLista] = useState(false)

  useEffect(() => {
    let vivo = true
    let reloj = 0
    let camara: MediaStream | undefined
    let ultimo = ''
    const apagar = () => {
      clearTimeout(reloj)
      camara?.getTracks().forEach((t) => t.stop())
      camara = undefined
    }
    const encender = async () => {
      try {
        if (!navigator.mediaDevices) throw new DOMException('', 'NotFoundError')
        const [{ default: jsQR }, nueva] = await Promise.all([import('jsqr'), navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'environment' } })])
        const v = video.current
        if (!vivo || !v || document.hidden) return nueva.getTracks().forEach((t) => t.stop())
        camara = nueva
        v.srcObject = nueva
        await v.play()
        setLista(true)
        const lienzo = document.createElement('canvas')
        const ctx = lienzo.getContext('2d', { willReadFrequently: true })
        const mirar = () => {
          if (!vivo || !camara || !ctx) return
          if (v.videoWidth) {
            const escala = Math.min(1, LADO / Math.min(v.videoWidth, v.videoHeight))
            lienzo.width = Math.round(v.videoWidth * escala)
            lienzo.height = Math.round(v.videoHeight * escala)
            ctx.drawImage(v, 0, 0, lienzo.width, lienzo.height)
            const texto = jsQR(ctx.getImageData(0, 0, lienzo.width, lienzo.height).data, lienzo.width, lienzo.height, { inversionAttempts: 'dontInvert' })?.data
            if (texto && texto !== ultimo) {
              ultimo = texto
              leer.current(texto)
            }
          }
          reloj = window.setTimeout(mirar, CADA_MS)
        }
        mirar()
      } catch (e) {
        if (!vivo) return
        const nombre = e instanceof DOMException ? e.name : ''
        if (nombre === 'AbortError') return
        setProblema(nombre === 'NotAllowedError' ? 'La app no tiene permiso para usar la cámara.' : 'No se pudo abrir la cámara.')
      }
    }
    const alCambiar = () => {
      apagar()
      if (!document.hidden) void encender()
    }
    void encender()
    document.addEventListener('visibilitychange', alCambiar)
    return () => {
      vivo = false
      document.removeEventListener('visibilitychange', alCambiar)
      apagar()
    }
  }, [])

  if (problema) return <p className="rounded-2xl border border-dashed border-linea px-4 py-6 text-center text-sm text-tenue">{problema} Escribe el código corto que está debajo del QR.</p>
  return (
    <div className="relative mx-auto aspect-square w-full max-w-72 overflow-hidden rounded-2xl border border-acento bg-fondo">
      <video ref={video} muted playsInline aria-label="Cámara" className="size-full object-cover" />
      {!lista && <p className="absolute inset-0 grid place-items-center text-sm text-tenue">Abriendo la cámara…</p>}
    </div>
  )
}
