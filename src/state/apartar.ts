import { anticipoDe, codigoLibre, estadoActual, hayChoque, promoEn, totalTurno } from '../lib/agenda'
import { anticipoPct } from '../lib/config'
import { accesoA } from '../lib/socios'
import { ir, reemplazar } from '../lib/ruta'
import type { Fecha, Hora, Reserva } from '../types/app'
import { useApp } from './app'

/** Aparta un turno con un toque y abre su hoja. Lo usan reservar, promos y repetir turno. */
export function useApartar() {
  const { canchas, socios, reservas, promociones, perfil, config, ahora, hacer, avisar } = useApp()
  const vigente = reservas.find((r) => r.jugadorId === perfil.id && estadoActual(r, ahora) === 'hold_5m')

  const apartar = (canchaId: string, fecha: Fecha, inicio: Hora, desdeHoja = false, membresia?: 'directo' | 'gratis'): boolean => {
    const abrir = desdeHoja ? reemplazar : ir
    if (vigente) {
      avisar('Ya tienes un turno apartado. Termínalo o suéltalo primero.')
      abrir(`reservas/apartado/${vigente.id}`)
      return false
    }
    const cancha = canchas.find((c) => c.id === canchaId && c.activa)
    if (!cancha) {
      avisar('Esa cancha está cerrada por ahora.')
      return false
    }
    const momento = new Date()
    const pct = anticipoPct(config, cancha.anticipoPct)
    const acceso = accesoA(cancha, socios, perfil.id, pct, momento, new Date(`${fecha}T${inicio}:00`))
    if (!acceso.socio && !acceso.apartar) {
      avisar(acceso.vende ? 'Aquí se reserva con membresía.' : 'Tu membresía vence antes de esa fecha.')
      if (acceso.vende) abrir(`reservas/membresia/${canchaId}`)
      return false
    }
    const promo = promoEn(promociones, canchaId, fecha, inicio)
    const total = totalTurno(cancha, fecha, inicio, promo)
    const reserva: Reserva = {
      id: crypto.randomUUID(), canchaId, fecha, inicio, duracionMin: cancha.duracionTurnoMin, jugadorId: perfil.id,
      contacto: { nombre: perfil.nombre, telefono: perfil.telefono }, estado: 'hold_5m', origen: 'app',
      total, anticipo: { monto: acceso.socio ? 0 : anticipoDe(total, pct) }, codigo: codigoLibre(reservas, canchaId, fecha, momento),
      promocionId: promo?.id, fijaSemanal: false,
      venceEn: new Date(+momento + config['reglas.apartado_min'] * 60_000).toISOString(), creadaEn: momento.toISOString(),
    }
    if (hayChoque(reservas, reserva, momento)) {
      avisar('Ese horario se acaba de ocupar. Elige otro.')
      return false
    }
    hacer({ tipo: 'crear_reserva', reserva })
    if (acceso.socio && membresia) {
      hacer({ tipo: 'usar_membresia', id: reserva.id, gratis: membresia === 'gratis' })
      avisar(membresia === 'gratis' ? 'Partido gratis reservado' : 'Reserva confirmada')
    }
    abrir(`reservas/apartado/${reserva.id}`)
    return true
  }
  return { apartar, vigente }
}
