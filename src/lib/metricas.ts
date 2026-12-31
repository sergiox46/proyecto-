import type { Datos } from '../state/reductor'
import type { Fecha } from '../types/app'
import { estadoActual, reservaEn, sumarDias, vigente, yaEmpezo, yaTermino } from './agenda'
import { diaDe, turnosEntre } from './cobros'

type Lectura = Readonly<Pick<Datos, 'reservas' | 'membresias' | 'canchas' | 'promociones' | 'solicitudes' | 'auditoria' | 'config'>>

export function metricas(d: Lectura, hoy: Fecha, ahora: Date) {
  const periodo = d.config['flash.periodo_dias']
  const jugados = turnosEntre(d.reservas, sumarDias(hoy, -periodo), hoy).filter(({ r, fecha }) => yaTermino({ ...r, fecha }, ahora) || diaDe(r, fecha).noLlego)
  const noShows = jugados.filter(({ r, fecha }) => diaDe(r, fecha).noLlego).length
  const proximos = turnosEntre(d.reservas, hoy, sumarDias(hoy, periodo))
  const clientes = new Set([...jugados.filter(({ r, fecha }) => !diaDe(r, fecha).noLlego), ...proximos].map(({ r }) => r.contacto.telefono || r.contacto.nombre))
  const promosActivas = d.promociones.filter((p) => p.activa && !yaEmpezo(p.fecha, p.inicio, ahora) && !reservaEn(d.reservas, p.canchaId, p.fecha, p.inicio, ahora)).length
  return {
    clientesActivos: clientes.size,
    membresiasActivas: d.membresias.filter((m) => vigente(m, ahora)).length,
    membresias: d.membresias.length,
    canchasActivas: d.canchas.filter((c) => c.activa).length,
    canchas: d.canchas.length,
    cumplidas: jugados.length - noShows,
    noShows,
    pctNoShow: jugados.length ? Math.round((noShows / jugados.length) * 100) : 0,
    promosUsadas: d.reservas.filter((r) => r.promocionId && r.fecha >= sumarDias(hoy, -periodo) && ['confirmada', 'pendiente_comprobante'].includes(r.estado)).length,
    promosActivas,
  }
}

export interface Alerta {
  texto: string
  urgente: boolean
}

/** Flash IA: solo mira datos y devuelve texto. Reglas fijas por ahora, sin modelo de IA. */
export function leerSistema(d: Lectura, hoy: Fecha, ahora: Date): { resumen: string; alertas: Alerta[] } {
  const m = metricas(d, hoy, ahora)
  const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`
  const alertas: Alerta[] = []
  const malos = d.auditoria.filter((e) => e.accion === 'acceso_fallido' && +ahora - +new Date(e.ocurridoEn) < 86_400_000).length
  if (malos) alertas.push({ urgente: malos >= 3, texto: `${plural(malos, 'intento fallido', 'intentos fallidos')} de entrar a este panel en las últimas 24 horas.` })
  for (const x of d.membresias) {
    const nombre = d.canchas.filter((c) => x.canchaIds.includes(c.id)).map((c) => c.nombre).join(' y ') || 'un canchero sin cancha'
    const dias = Math.ceil((+new Date(x.venceEn) - +ahora) / 86_400_000)
    if (x.estado === 'suspendida') alertas.push({ urgente: false, texto: `La membresía de ${nombre} está suspendida.` })
    else if (dias <= 0) alertas.push({ urgente: true, texto: `La membresía de ${nombre} venció.` })
    else if (dias <= d.config['flash.alerta_membresia']) alertas.push({ urgente: true, texto: `La membresía de ${nombre} vence en ${plural(dias, 'día', 'días')}.` })
  }
  if (m.pctNoShow >= d.config['flash.alerta_ausencias']) alertas.push({ urgente: true, texto: `${m.pctNoShow}% de los turnos terminó en ausencia. Conviene pedir más anticipo.` })
  const porRevisar = d.reservas.filter((r) => estadoActual(r, ahora) === 'pendiente_comprobante').length
  if (porRevisar) alertas.push({ urgente: false, texto: `${plural(porRevisar, 'comprobante espera', 'comprobantes esperan')} a su canchero.` })
  const abiertas = d.solicitudes.filter((s) => s.estado === 'abierta').length
  if (abiertas) alertas.push({ urgente: false, texto: `${plural(abiertas, 'solicitud espera', 'solicitudes esperan')} votos.` })
  return {
    resumen: `En los últimos ${d.config['flash.periodo_dias']} días se jugaron ${plural(m.cumplidas, 'turno', 'turnos')} y ${m.noShows === 1 ? 'hubo 1 ausencia' : `hubo ${m.noShows} ausencias`}. Las ofertas trajeron ${plural(m.promosUsadas, 'reserva', 'reservas')}.`,
    alertas: alertas.sort((a, b) => Number(b.urgente) - Number(a.urgente)),
  }
}
