import { Minus, Plus, Share2 } from 'lucide-react'
import { useState } from 'react'
import { coperacha } from '../lib/agenda'
import { dinero } from '../lib/formato'
import { useApp } from '../state/app'
import type { Formato } from '../types/app'
import { Boton, Opciones } from './ui'

const JUGADORES: Record<Formato, number> = { futbol5: 10, futbol7: 14, futbol11: 22 }
const MAXIMO = 30

export function Coperacha({ total, anticipo, formato, resumen }: { total: number; anticipo: number; formato: Formato; resumen: string }) {
  const { avisar } = useApp()
  const [n, setN] = useState(JUGADORES[formato])
  const [que, setQue] = useState<'total' | 'anticipo'>('total')
  const monto = que === 'total' ? total : anticipo
  const cada = coperacha(monto, n)
  const boton = 'grid size-12 place-items-center rounded-full border border-linea disabled:opacity-40'

  const compartir = async () => {
    const texto = `${resumen}. Coperacha: ${dinero(cada)} cada uno (${n} jugadores).`
    try {
      if (navigator.share) await navigator.share({ text: texto })
      else {
        await navigator.clipboard.writeText(texto)
        avisar('Mensaje copiado. Pégalo en el grupo.')
      }
    } catch (e) {
      // Cerrar el menú de compartir no es un error.
      if ((e as Error).name !== 'AbortError') avisar('No se pudo compartir desde este navegador.')
    }
  }

  return (
    <section aria-label="Coperacha" className="space-y-3 rounded-2xl border border-linea bg-fondo p-4">
      <h3 className="titular">Coperacha</h3>
      {anticipo > 0 && <Opciones etiqueta="Qué dividir" valor={que} opciones={[['total', `Total ${dinero(total)}`], ['anticipo', `Anticipo ${dinero(anticipo)}`]]} alCambiar={setQue} />}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <button type="button" aria-label="Un jugador menos" disabled={n <= 1} onClick={() => setN(n - 1)} className={boton}><Minus size={18} aria-hidden /></button>
          <span className="w-18 text-center leading-tight"><b className="block text-xl tabular-nums">{n}</b><span className="text-xs text-tenue">{n === 1 ? 'jugador' : 'jugadores'}</span></span>
          <button type="button" aria-label="Un jugador más" disabled={n >= MAXIMO} onClick={() => setN(n + 1)} className={boton}><Plus size={18} aria-hidden /></button>
        </div>
        <output aria-live="polite" className="text-right leading-tight"><b className="titular block text-2xl text-acento tabular-nums">{dinero(cada)}</b><span className="text-xs text-tenue">cada uno</span></output>
      </div>
      <Boton estilo="suave" icono={Share2} className="w-full" onClick={compartir}>Compartir con el grupo</Boton>
    </section>
  )
}
