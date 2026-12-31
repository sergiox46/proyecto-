import { Minus, Plus, X } from 'lucide-react'
import { useState } from 'react'
import { definicion, type ClaveConfig, type Plantilla, type ValorConfig } from '../lib/config'
import { Boton, Campo, ENTRADA, Interruptor, Pastilla } from './ui'

interface Props<T> {
  clave: ClaveConfig
  valor: T
  alCambiar: (v: ValorConfig) => void
}

const AREA = 'min-h-24 w-full resize-none rounded-xl border border-linea bg-fondo px-3.5 py-3 text-base text-texto focus:border-acento focus:outline-none'
const REDONDO = 'grid size-12 shrink-0 place-items-center rounded-full border border-linea disabled:opacity-40'

/** El control que corresponde a cada tipo de valor. */
export function EditorConfig({ clave, valor, alCambiar }: Props<ValorConfig>) {
  const d = definicion(clave)
  switch (d.tipo) {
    case 'texto': {
      const comun = { 'aria-label': d.etiqueta, value: valor as string, maxLength: d.max, onChange: (e: { target: { value: string } }) => alCambiar(e.target.value) }
      return (
        <>
          {d.largo ? <textarea {...comun} className={AREA} /> : <input {...comun} className={ENTRADA} />}
          {d.variables && <Variables lista={d.variables} />}
        </>
      )
    }
    case 'color':
      return (
        <label className="flex min-h-12 items-center gap-3">
          <input type="color" aria-label={d.etiqueta} value={valor as string} onChange={(e) => alCambiar(e.target.value.toLowerCase())} className="h-12 w-20 shrink-0 cursor-pointer rounded-xl border border-linea bg-fondo p-1" />
          <span className="text-tenue">{valor as string}</span>
        </label>
      )
    case 'si_no':
      return <div className="flex items-center gap-2"><Interruptor activo={valor as boolean} etiqueta={d.etiqueta} alCambiar={alCambiar} /><span className="text-tenue">{valor ? 'Sí' : 'No'}</span></div>
    case 'numero':
      return <Numero clave={clave} valor={valor as number} alCambiar={alCambiar} />
    case 'numeros':
      return <Numeros clave={clave} valor={valor as number[]} alCambiar={alCambiar} />
    case 'plantillas':
      return <Plantillas clave={clave} valor={valor as Plantilla[]} alCambiar={alCambiar} />
  }
}

const Variables = ({ lista }: { lista: readonly string[] }) => <p className="text-xs text-tenue">Se reemplazan solos: {lista.map((v) => `{${v}}`).join(', ')}</p>

function Numero({ clave, valor, alCambiar }: Props<number>) {
  const d = definicion(clave)
  if (d.tipo !== 'numero') return null
  const poner = (n: number) => alCambiar(Math.min(d.max, Math.max(d.min, n)))
  return (
    <div className="flex items-center gap-2">
      <button type="button" aria-label={`Bajar: ${d.etiqueta}`} disabled={valor <= d.min} onClick={() => poner(valor - 1)} className={REDONDO}><Minus size={18} aria-hidden /></button>
      <input
        inputMode="numeric" aria-label={d.etiqueta} value={Number.isNaN(valor) ? '' : valor}
        onChange={(e) => { const t = e.target.value.replace(/\D/g, '').slice(0, 4); alCambiar(t ? Number(t) : NaN) }}
        className="titular h-12 w-20 rounded-xl border border-linea bg-fondo text-center text-xl! tabular-nums focus:border-acento focus:outline-none"
      />
      <button type="button" aria-label={`Subir: ${d.etiqueta}`} disabled={valor >= d.max} onClick={() => poner((Number.isNaN(valor) ? d.min - 1 : valor) + 1)} className={REDONDO}><Plus size={18} aria-hidden /></button>
      {d.unidad && <span className="text-sm text-tenue">{d.unidad === '$' ? 'por hora ($)' : d.unidad}</span>}
    </div>
  )
}

function Numeros({ clave, valor, alCambiar }: Props<number[]>) {
  const d = definicion(clave)
  const [nuevo, setNuevo] = useState('')
  if (d.tipo !== 'numeros') return null
  const agregar = () => {
    alCambiar([...valor, Number(nuevo)].sort((a, b) => a - b))
    setNuevo('')
  }
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {valor.map((n) => <Pastilla key={n} icono={X} aria-label={`Quitar ${n}${d.unidad ?? ''}`} onClick={() => alCambiar(valor.filter((x) => x !== n))}>{n}{d.unidad}</Pastilla>)}
      </div>
      <div className="flex gap-2">
        <input inputMode="numeric" aria-label={`Nueva opción: ${d.etiqueta}`} placeholder={`${d.min} a ${d.max}`} value={nuevo} onChange={(e) => setNuevo(e.target.value.replace(/\D/g, '').slice(0, 3))} className={ENTRADA} />
        <Boton estilo="suave" icono={Plus} disabled={!nuevo || valor.includes(Number(nuevo))} onClick={agregar}>Agregar</Boton>
      </div>
    </div>
  )
}

function Plantillas({ clave, valor, alCambiar }: Props<Plantilla[]>) {
  const d = definicion(clave)
  if (d.tipo !== 'plantillas') return null
  const editar = (i: number, cambio: Partial<Plantilla>) => alCambiar(valor.map((p, j) => (j === i ? { ...p, ...cambio } : p)))
  return (
    <div className="space-y-4">
      {valor.map((p, i) => (
        <div key={i} className="space-y-2 border-l-2 border-linea pl-3">
          <Campo etiqueta={`Título ${i + 1}`}><input value={p.titulo} maxLength={24} onChange={(e) => editar(i, { titulo: e.target.value })} className={ENTRADA} /></Campo>
          <Campo etiqueta={`Mensaje ${i + 1}`}><textarea value={p.texto} maxLength={300} onChange={(e) => editar(i, { texto: e.target.value })} className={AREA} /></Campo>
          {valor.length > 1 && <Pastilla icono={X} aria-label={`Quitar mensaje ${i + 1}`} onClick={() => alCambiar(valor.filter((_, j) => j !== i))}>Quitar</Pastilla>}
        </div>
      ))}
      <Variables lista={d.variables} />
      {valor.length < 4 && <Boton estilo="suave" icono={Plus} className="w-full" onClick={() => alCambiar([...valor, { titulo: '', texto: '' }])}>Agregar mensaje</Boton>}
    </div>
  )
}
