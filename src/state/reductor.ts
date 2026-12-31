import { estadoActual, hayChoque } from '../lib/agenda'
import type {
  AccionAuditada, Cancha, Conversacion, EntidadAuditada, EventoAuditoria, Fichaje, ID, Mensaje, MetodoAnticipo, Promocion, Reserva, Reta, Tarifa,
} from '../types/app'

export interface Datos {
  canchas: Cancha[]
  reservas: Reserva[]
  retas: Reta[]
  fichajes: Fichaje[]
  promociones: Promocion[]
  conversaciones: Conversacion[]
  auditoria: EventoAuditoria[]
}

export type Cambio =
  | { tipo: 'crear_reserva'; reserva: Reserva }
  | { tipo: 'estado_reserva'; id: ID; estado: 'confirmada' | 'cancelada' }
  | { tipo: 'enviar_anticipo'; id: ID; metodo?: MetodoAnticipo; comprobante?: { nombre: string; url: string } }
  | { tipo: 'pago_reserva'; id: ID; pagada: boolean }
  | { tipo: 'crear_reta'; reta: Reta }
  | { tipo: 'aceptar_reta'; id: ID; rival: string }
  | { tipo: 'soltar_reta'; id: ID }
  | { tipo: 'crear_fichaje'; fichaje: Fichaje }
  | { tipo: 'contactar_fichaje'; id: ID }
  | { tipo: 'promo_activa'; id: ID; activa: boolean }
  | { tipo: 'tarifa'; canchaId: ID; tarifa: Tarifa }
  | { tipo: 'cancha_activa'; canchaId: ID; activa: boolean }
  | { tipo: 'mensaje'; conversacionId: ID; mensaje: Mensaje }
  | { tipo: 'leer_chat'; conversacionId: ID }

export type Actor = Pick<EventoAuditoria, 'actorId' | 'actorRol'>
export type Accion = Cambio & { actor: Actor; ahora: Date }

const editar = <T extends { id: ID }>(lista: T[], id: ID, cambio: Partial<T>) =>
  lista.map((x) => (x.id === id ? { ...x, ...cambio } : x))

export function reductor(d: Datos, a: Accion): Datos {
  const auditar = (siguiente: Datos, accion: AccionAuditada, entidad: EntidadAuditada, entidadId: ID, resumen: string): Datos => ({
    ...siguiente,
    auditoria: [
      { id: `a-${d.auditoria.length + 1}`, ...a.actor, accion, entidad, entidadId, resumen, ocurridoEn: a.ahora.toISOString() },
      ...d.auditoria,
    ],
  })
  const quien = (id: ID) => d.reservas.find((r) => r.id === id)?.contacto.nombre ?? ''
  const cancha = (id: ID) => d.canchas.find((c) => c.id === id)?.nombre ?? ''

  switch (a.tipo) {
    case 'crear_reserva': {
      // Última barrera local contra la doble reserva. La garantía real va en el servidor.
      if (hayChoque(d.reservas, a.reserva, a.ahora)) return d
      const r = a.reserva
      const verbo = r.estado === 'bloqueada' ? 'Bloqueó' : r.estado === 'hold_5m' ? 'Apartó' : 'Reservó'
      return auditar({ ...d, reservas: [...d.reservas, r] }, 'crear', 'reserva', r.id, `${verbo} ${cancha(r.canchaId)} a las ${r.inicio}`)
    }
    case 'estado_reserva':
      return auditar(
        { ...d, reservas: editar(d.reservas, a.id, { estado: a.estado, venceEn: undefined }) },
        a.estado === 'confirmada' ? 'confirmar' : 'cancelar', 'reserva', a.id,
        `${a.estado === 'confirmada' ? 'Confirmó' : 'Canceló'} la reserva de ${quien(a.id)}`,
      )
    case 'enviar_anticipo': {
      const r = d.reservas.find((x) => x.id === a.id)
      if (!r || estadoActual(r, a.ahora) !== 'hold_5m') return d
      // La tarjeta confirma al instante; la transferencia espera a que el canchero revise.
      const estado = a.metodo === 'tarjeta' ? 'confirmada' : 'pendiente_comprobante'
      return auditar(
        { ...d, reservas: editar(d.reservas, a.id, { estado, venceEn: undefined, anticipo: { ...r.anticipo, metodo: a.metodo, comprobante: a.comprobante } }) },
        a.metodo ? 'registrar_pago' : 'actualizar', 'reserva', a.id,
        a.metodo ? `${quien(a.id)} envió el anticipo por ${a.metodo}` : `${quien(a.id)} pidió confirmar su reserva`,
      )
    }
    case 'pago_reserva':
      return auditar(
        { ...d, reservas: editar(d.reservas, a.id, { pago: a.pagada ? 'pagada' : 'sin_pagar' }) },
        'registrar_pago', 'reserva', a.id, `${a.pagada ? 'Registró' : 'Quitó'} el pago de ${quien(a.id)}`,
      )
    case 'crear_reta':
      return auditar({ ...d, retas: [a.reta, ...d.retas] }, 'crear', 'reta', a.reta.id, `${a.reta.equipoLocal} publicó una reta`)
    case 'aceptar_reta':
      return auditar({ ...d, retas: editar(d.retas, a.id, { estado: 'aceptada', equipoRival: a.rival }) }, 'aceptar', 'reta', a.id, `${a.rival} aceptó una reta`)
    case 'soltar_reta':
      return auditar({ ...d, retas: editar(d.retas, a.id, { estado: 'busca_rival', equipoRival: undefined }) }, 'cancelar', 'reta', a.id, 'La reta volvió a buscar rival')
    case 'crear_fichaje':
      return auditar({ ...d, fichajes: [a.fichaje, ...d.fichajes] }, 'crear', 'fichaje', a.fichaje.id, `${a.fichaje.titulo} publicó un fichaje`)
    case 'contactar_fichaje':
      return auditar({ ...d, fichajes: editar(d.fichajes, a.id, { estado: 'en_conversacion' }) }, 'actualizar', 'fichaje', a.id, 'Mostró interés en un fichaje')
    case 'promo_activa':
      return auditar({ ...d, promociones: editar(d.promociones, a.id, { activa: a.activa }) }, a.activa ? 'activar' : 'pausar', 'promocion', a.id, `${a.activa ? 'Activó' : 'Pausó'} una promoción`)
    case 'tarifa':
      return auditar({ ...d, canchas: editar(d.canchas, a.canchaId, { tarifa: a.tarifa }) }, 'actualizar', 'cancha', a.canchaId, `Cambió los precios de ${cancha(a.canchaId)}`)
    case 'cancha_activa':
      return auditar({ ...d, canchas: editar(d.canchas, a.canchaId, { activa: a.activa }) }, a.activa ? 'activar' : 'pausar', 'cancha', a.canchaId, `${a.activa ? 'Abrió' : 'Cerró'} ${cancha(a.canchaId)}`)
    case 'mensaje':
      return { ...d, conversaciones: d.conversaciones.map((c) => (c.id === a.conversacionId ? { ...c, mensajes: [...c.mensajes, a.mensaje] } : c)) }
    case 'leer_chat':
      return { ...d, conversaciones: editar(d.conversaciones, a.conversacionId, { sinLeer: 0 }) }
  }
}
