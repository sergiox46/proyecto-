import { membresiaVigente } from '../lib/agenda'
import { useApp } from './app'

/** La cancha que el canchero está viendo. Cuántas puede tener lo dice `reglas.tope_canchas`. */
export function useMiCancha() {
  const { canchas, membresias, reservas, perfil, ahora, canchaElegida } = useApp()
  const mias = canchas.filter((c) => c.anfitrionId === perfil.id)
  const cancha = mias.find((c) => c.id === canchaElegida) ?? mias[0]
  return {
    mias,
    cancha,
    membresia: membresias.find((m) => m.cancheroId === perfil.id),
    vigente: Boolean(cancha && membresiaVigente(membresias, cancha.id, ahora)),
    reservas: reservas.filter((r) => r.canchaId === cancha?.id),
  }
}
