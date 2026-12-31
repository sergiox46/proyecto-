import { Banknote, CreditCard, Landmark, type LucideIcon } from 'lucide-react'
import { saldo, type Turno } from '../lib/cobros'
import { dinero } from '../lib/formato'
import { useApp } from '../state/app'
import type { MetodoCobro } from '../types/app'
import { Boton } from './ui'

export const METODO: Record<MetodoCobro, string> = { efectivo: 'Efectivo', transferencia: 'Transferencia', tarjeta: 'Tarjeta' }
const ICONO: Record<MetodoCobro, LucideIcon> = { efectivo: Banknote, transferencia: Landmark, tarjeta: CreditCard }

/** Un toque en el método registra el cobro completo de lo que falta. */
export function Cobrar({ r, fecha }: Turno) {
  const { hacer, avisar } = useApp()
  const monto = saldo(r, fecha)
  return (
    <div className="space-y-2">
      <p className="text-sm text-tenue">Cobrar <b className="text-texto tabular-nums">{dinero(monto)}</b> en:</p>
      <div className="grid grid-cols-3 gap-2">
        {(Object.keys(METODO) as MetodoCobro[]).map((m) => {
          const Icono = ICONO[m]
          return (
            <Boton key={m} estilo="suave" className="min-h-16 flex-col gap-1! px-1! text-xs!" onClick={() => { hacer({ tipo: 'cobrar', id: r.id, fecha, metodo: m }); avisar(`Cobraste ${dinero(monto)} a ${r.contacto.nombre}`) }}>
              <Icono size={20} aria-hidden className="text-acento" />{METODO[m]}
            </Boton>
          )
        })}
      </div>
    </div>
  )
}
