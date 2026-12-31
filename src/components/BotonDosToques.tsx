import { useState } from 'react'
import { Boton } from './ui'

/** Acción que no se puede deshacer: el primer toque avisa y el segundo la hace. */
export function BotonDosToques({ texto, seguro, alConfirmar }: { texto: string; seguro: string; alConfirmar: () => void }) {
  const [listo, setListo] = useState(false)
  return <Boton estilo="peligro" className="w-full" onClick={() => (listo ? alConfirmar() : setListo(true))}>{listo ? seguro : texto}</Boton>
}
