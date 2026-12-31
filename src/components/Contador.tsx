import { useEffect, useState } from 'react'
import { MINUTOS_APARTADO } from '../state/apartar'
import { useApp } from '../state/app'

function useRestante(venceEn: string): number {
  const medir = () => Math.max(0, Math.ceil((+new Date(venceEn) - Date.now()) / 1000))
  const [s, setS] = useState(medir)
  useEffect(() => {
    setS(medir())
    const t = setInterval(() => setS(medir()), 250)
    return () => clearInterval(t)
  }, [venceEn])
  return s
}

export function Reloj({ venceEn, className = '' }: { venceEn: string; className?: string }) {
  const s = useRestante(venceEn)
  const { refrescarHora } = useApp()
  // El turno se libera a la vista de todos en cuanto el reloj marca cero.
  useEffect(() => {
    if (s === 0) refrescarHora()
  }, [s, refrescarHora])
  return (
    <span role="timer" aria-label={`Quedan ${Math.floor(s / 60)} minutos y ${s % 60} segundos`} className={`tabular-nums ${s <= 60 ? 'text-peligro' : 'text-acento'} ${className}`}>
      {Math.floor(s / 60)}:{String(s % 60).padStart(2, '0')}
    </span>
  )
}

export function BarraTiempo({ venceEn }: { venceEn: string }) {
  const s = useRestante(venceEn)
  return (
    <div aria-hidden className="h-1.5 overflow-hidden rounded-full bg-linea">
      <div className={`h-full origin-left rounded-full ${s <= 60 ? 'bg-peligro' : 'bg-acento'}`} style={{ transform: `scaleX(${s / (MINUTOS_APARTADO * 60)})` }} />
    </div>
  )
}
