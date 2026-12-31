import { membresiaVigente } from '../lib/agenda'
import { useApp } from './app'

/** La única cancha del canchero: el plan permite una activa por membresía. */
export function useMiCancha() {
  const { canchas, membresias, reservas, perfil, ahora } = useApp()
  const cancha = canchas.find((c) => c.anfitrionId === perfil.id)
  return {
    cancha,
    membresia: membresias.find((m) => m.canchaId === cancha?.id),
    vigente: Boolean(cancha && membresiaVigente(membresias, cancha.id, ahora)),
    reservas: reservas.filter((r) => r.canchaId === cancha?.id),
  }
}
