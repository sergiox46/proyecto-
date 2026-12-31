import { Minus, Plus } from 'lucide-react'
import { LIMITES } from '../lib/socios'
import type { ReglasMembresia } from '../types/app'
import { Interruptor } from './ui'

type Numero = keyof typeof LIMITES
type SiNo = Exclude<keyof ReglasMembresia, Numero>

const NUMEROS: [Numero, string, string][] = [['precio', 'Precio', '$'], ['dias', 'Vigencia', 'días'], ['tokens', 'Tokens para uno gratis', '']]

/** Las mismas reglas para el canchero, que las guarda, y para el admin, que las manda a votación. */
export function FormularioReglas({ valor, alCambiar }: { valor: ReglasMembresia; alCambiar: (r: ReglasMembresia) => void }) {
  const boton = 'grid size-11 shrink-0 place-items-center rounded-full border border-linea disabled:opacity-40'
  const interruptor = (k: SiNo, texto: string, pie: string) => (
    <div key={k} className="flex items-center justify-between gap-3">
      <div><p className="font-semibold">{texto}</p><p className="text-sm text-tenue">{pie}</p></div>
      <Interruptor activo={valor[k]} etiqueta={texto} alCambiar={(v) => alCambiar({ ...valor, [k]: v })} />
    </div>
  )
  return (
    <div className="space-y-5">
      {interruptor('activa', 'Vender membresías', valor.activa ? 'Quien la tiene reserva sin anticipo' : 'Todos reservan como siempre')}
      {valor.activa && (
        <>
          <div className="space-y-2">
            {NUMEROS.map(([k, texto, unidad]) => {
              const { min, max } = LIMITES[k]
              const poner = (n: number) => alCambiar({ ...valor, [k]: Math.min(max, Math.max(min, n)) })
              const n = valor[k]
              return (
                <div key={k} className="flex items-center gap-1.5">
                  <span className="flex-1 leading-tight">{texto}{unidad && <span className="text-tenue"> ({unidad})</span>}</span>
                  <button type="button" aria-label={`Bajar: ${texto}`} disabled={n <= min} onClick={() => poner(n - 1)} className={boton}><Minus size={18} aria-hidden /></button>
                  <input inputMode="numeric" aria-label={texto} value={Number.isNaN(n) ? '' : n} onChange={(e) => { const t = e.target.value.replace(/\D/g, '').slice(0, 4); alCambiar({ ...valor, [k]: t ? Number(t) : NaN }) }} className="titular h-11 w-18 rounded-xl border border-linea bg-fondo text-center text-lg! tabular-nums focus:border-acento focus:outline-none" />
                  <button type="button" aria-label={`Subir: ${texto}`} disabled={n >= max} onClick={() => poner((Number.isNaN(n) ? min - 1 : n) + 1)} className={boton}><Plus size={18} aria-hidden /></button>
                </div>
              )
            })}
          </div>
          {interruptor('conAnticipo', 'Aceptar anticipo', valor.conAnticipo ? 'Sin membresía reservan con anticipo' : 'Solo se reserva con membresía')}
          {interruptor('revocaNoShow', 'Quitarla si no llegan', valor.revocaNoShow ? 'También pierden tokens y racha' : 'Faltar no la cancela')}
        </>
      )}
    </div>
  )
}
