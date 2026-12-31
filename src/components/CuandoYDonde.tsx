import { proximosDias, yaEmpezo } from '../lib/agenda'
import { nombreCorto } from '../lib/formato'
import { useApp } from '../state/app'
import type { Cancha, Fecha, Hora } from '../types/app'
import { Dias } from './Dias'
import { Carril, Pastilla } from './ui'

export interface Partido { canchaId: string; fecha: Fecha; hora: Hora }

/** Cancha, día y hora solo con botones. Lo usan retas y fichajes. */
export function CuandoYDonde({ canchas, valor, alCambiar }: { canchas: Cancha[]; valor: Partido; alCambiar: (p: Partido) => void }) {
  const { ahora, hoy } = useApp()
  const cancha = canchas.find((c) => c.id === valor.canchaId)
  return (
    <>
      <Carril etiqueta="Cancha">
        {canchas.map((c) => (
          <Pastilla key={c.id} activa={c.id === valor.canchaId} onClick={() => alCambiar({ ...valor, canchaId: c.id, hora: c.turnos.includes(valor.hora) ? valor.hora : c.turnos[0] })}>
            {nombreCorto(c.nombre)} · {c.distanciaKm} km
          </Pastilla>
        ))}
      </Carril>
      <Dias dias={proximosDias(hoy, 7)} valor={valor.fecha} alCambiar={(fecha) => alCambiar({ ...valor, fecha })} />
      <Carril etiqueta="Hora">
        {cancha?.turnos.map((h) => (
          <Pastilla key={h} activa={h === valor.hora} disabled={yaEmpezo(valor.fecha, h, ahora)} onClick={() => alCambiar({ ...valor, hora: h })}>{h}</Pastilla>
        ))}
      </Carril>
    </>
  )
}
