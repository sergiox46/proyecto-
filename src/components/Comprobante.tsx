import { FileText } from 'lucide-react'
import { useState } from 'react'
import type { Anticipo } from '../types/app'

/** Miniatura del comprobante; si no es una imagen, un enlace para abrirlo. */
export function Comprobante({ archivo }: { archivo: Anticipo['comprobante'] }) {
  const [sinVista, setSinVista] = useState(false)
  if (!archivo) return <p className="text-sm text-tenue">No adjuntó el comprobante. Revisa tu cuenta antes de confirmar.</p>
  return (
    <a href={archivo.url} target="_blank" rel="noreferrer" className="block">
      {sinVista
        ? <span className="flex min-h-11 items-center gap-2 text-sm font-medium text-acento underline underline-offset-4"><FileText size={18} aria-hidden className="shrink-0" /><span className="truncate">{archivo.nombre}</span></span>
        : <img src={archivo.url} alt={`Comprobante ${archivo.nombre}`} onError={() => setSinVista(true)} className="max-h-52 w-full rounded-xl border border-linea object-cover object-top" />}
    </a>
  )
}
