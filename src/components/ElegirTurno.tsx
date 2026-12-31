import { proximosDias, turnosLibres } from '../lib/agenda'
import { useApp } from '../state/app'
import type { Cancha, Fecha, Hora } from '../types/app'
import { Dias } from './Dias'
import { Carril, Pastilla } from './ui'

/** Día y hora libre de una cancha, solo con botones. */
export function ElegirTurno({ cancha, dias = 7, fecha, hora, alCambiar }: { cancha: Cancha; dias?: number; fecha: Fecha; hora?: Hora; alCambiar: (fecha: Fecha, hora?: Hora) => void }) {
  const { reservas, ahora, hoy } = useApp()
  // El canchero también carga turnos con la cancha cerrada al público.
  const libres = (f: Fecha) => turnosLibres({ ...cancha, activa: true }, reservas, f, ahora)
  const horas = libres(fecha)
  return (
    <>
      <Dias dias={proximosDias(hoy, dias)} valor={fecha} alCambiar={(f) => alCambiar(f, hora && libres(f).includes(hora) ? hora : undefined)} pie={(f) => `${libres(f).length} ${libres(f).length === 1 ? 'libre' : 'libres'}`} />
      {horas.length === 0 ? <p className="text-sm text-tenue">No quedan horarios libres ese día.</p> : (
        <Carril etiqueta="Hora libre">{horas.map((h) => <Pastilla key={h} activa={h === hora} onClick={() => alCambiar(fecha, h)}>{h}</Pastilla>)}</Carril>
      )}
    </>
  )
}
