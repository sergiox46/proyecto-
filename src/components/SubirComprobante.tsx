import type { ChangeEvent } from 'react'
import { problemaDe, TIPOS_COMPROBANTE } from '../lib/archivo'
import { useApartar } from '../state/apartar'
import { useApp } from '../state/app'
import { useEnviar } from '../state/chats'
import type { Conversacion } from '../types/app'
import { ConEmoji } from './Emoji'

/** Comparte el comprobante en el hilo. Si hay un turno apartado esperando anticipo, también lo envía al canchero. */
export function SubirComprobante({ c }: { c: Conversacion }) {
  const { config, hacer, avisar } = useApp()
  const { vigente } = useApartar()
  const enviar = useEnviar(c)
  const elegir = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    const problema = await problemaDe(f)
    if (problema) return avisar(problema)
    const url = URL.createObjectURL(f)
    enviar('Comprobante de pago', { adjunto: { nombre: f.name, url, esImagen: f.type.startsWith('image/') } })
    if (vigente && vigente.anticipo.monto > 0) {
      hacer({ tipo: 'enviar_anticipo', id: vigente.id, metodo: 'transferencia', comprobante: { nombre: f.name, url } })
      avisar('También lo recibió el canchero para tu turno apartado.')
    }
  }
  return (
    <label className="flex min-h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-linea bg-tarjeta px-3.5 text-sm font-medium whitespace-nowrap focus-within:border-acento">
      <span><ConEmoji>{config['marca.rapida_comprobante']}</ConEmoji></span>
      <input type="file" accept={TIPOS_COMPROBANTE} onChange={elegir} className="sr-only" />
    </label>
  )
}
