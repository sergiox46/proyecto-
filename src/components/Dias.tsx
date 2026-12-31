import { diaCorto, diaNumero, diaRelativo } from '../lib/formato'
import { useApp } from '../state/app'
import type { Fecha } from '../types/app'
import { Carril } from './ui'

export function Dias({ dias, valor, alCambiar, pie }: { dias: Fecha[]; valor: Fecha; alCambiar: (f: Fecha) => void; pie?: (f: Fecha) => string }) {
  const { hoy } = useApp()
  return (
    <Carril etiqueta="Día">
      {dias.map((f) => {
        const activo = f === valor
        return (
          <button
            key={f}
            type="button"
            aria-pressed={activo}
            aria-label={`${diaRelativo(f, hoy)}${pie ? `, ${pie(f)}` : ''}`}
            onClick={() => alCambiar(f)}
            className={`flex min-w-14 shrink-0 flex-col items-center rounded-xl border px-2 py-2 transition-colors ${
              activo ? 'border-acento bg-acento/15 text-acento' : 'border-linea bg-tarjeta'
            }`}
          >
            <span className={`text-xs ${activo ? '' : 'text-tenue'}`}>{f === hoy ? 'hoy' : diaCorto(f)}</span>
            <span className="text-lg font-bold tabular-nums">{diaNumero(f)}</span>
            {pie && <span className={`text-xs tabular-nums ${activo ? '' : 'text-tenue'}`}>{pie(f)}</span>}
          </button>
        )
      })}
    </Carril>
  )
}
