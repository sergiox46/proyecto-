import { useMemo } from 'react'
import { encode } from 'uqr'

/** Siempre negro sobre blanco y con margen: así lo leen bien todas las cámaras. */
export function Qr({ texto, etiqueta }: { texto: string; etiqueta: string }) {
  const { size, d } = useMemo(() => {
    const { data, size } = encode(texto, { ecc: 'M', border: 3 })
    return { size, d: data.flatMap((fila, y) => fila.map((v, x) => (v ? `M${x} ${y}h1v1h-1z` : ''))).join('') }
  }, [texto])
  return (
    <svg role="img" aria-label={etiqueta} viewBox={`0 0 ${size} ${size}`} shapeRendering="crispEdges" className="mx-auto block aspect-square w-full max-w-72 rounded-2xl bg-white">
      <path d={d} fill="#000" />
    </svg>
  )
}
