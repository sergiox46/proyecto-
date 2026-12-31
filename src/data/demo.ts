import { aFecha, sumarDias, yaEmpezo } from '../lib/agenda'
import { CONFIG_INICIAL } from '../lib/config'
import { REGLAS_INICIALES } from '../lib/socios'
import type { Datos } from '../state/reductor'
import type {
  Cancha, CompraMembresia, Conversacion, EventoAuditoria, Fecha, Fichaje, Hora, Membresia, Perfil, Personal, Promocion, Reserva, Reta, Rol, Socio, Solicitud,
} from '../types/app'

/** Datos de demostración. Se reemplazan por el backend sin tocar las pantallas. */

const ahora = new Date()
const hoy = aFecha(ahora)
const hace = (min: number) => new Date(ahora.getTime() - min * 60_000).toISOString()
/** Hoy si el horario todavía no pasó; si no, mañana. */
const proximo = (hora: Hora): Fecha => (yaEmpezo(hoy, hora, ahora) ? sumarDias(hoy, 1) : hoy)

export const MI_EQUIPO = 'Atlético La Esquina'

const perfiles: Record<Rol, Perfil> = {
  jugador: {
    id: 'u-sergio', rol: 'jugador', nombre: 'Sergio', telefono: '5555 0101', zona: 'San Marcos', posicion: 'medio',
    categoria: 'libre', xp: 1340, partidosJugados: 38, partidosGanados: 23, racha: 3, creadoEn: hace(90_000),
    equipos: [{ id: 'e-1', nombre: MI_EQUIPO, capitan: true }, { id: 'e-2', nombre: 'Los del Jueves', capitan: false }],
    titulos: [{ id: 'g-1', nombre: 'Campeón Copa San Marcos', anio: 2025 }, { id: 'g-2', nombre: 'Goleador del torneo nocturno', anio: 2024 }],
  },
  anfitrion: {
    id: 'u-canchero', rol: 'anfitrion', nombre: 'Sergio', telefono: '5555 0101', zona: 'San Marcos',
    complejo: 'Complejo San Marcos', creadoEn: hace(120_000),
    xp: 520, partidosJugados: 12, partidosGanados: 5, racha: 0, equipos: [{ id: 'e-3', nombre: 'Veteranos del Complejo', capitan: false }], titulos: [],
  },
  admin: { id: 'u-admin', rol: 'admin', nombre: 'Sergio', telefono: '5555 0101', zona: 'San Marcos', creadoEn: hace(200_000),
    xp: 250, partidosJugados: 5, partidosGanados: 2, racha: 1, equipos: [], titulos: [] },
}

const turnos: Hora[] = ['16:00', '17:30', '19:00', '20:30', '22:00']
const comun = { zona: 'San Marcos', duracionTurnoMin: 90, turnos, activa: true, datosTransferencia: 'Banco de ejemplo · cuenta 0000 0000' }

const canchas: Cancha[] = [
  { ...comun, id: 'c-1', anfitrionId: 'u-canchero', nombre: 'Cancha Sintética El Campito', formato: 'futbol7', superficie: 'sintetica', techada: false, distanciaKm: 0.8, anticipoPct: 30, membresia: { ...REGLAS_INICIALES, activa: true },
    tarifa: { base: 24, noche: 30, nocheDesde: '18:00', recargoFinDeSemana: 0 } },
  { ...comun, id: 'c-2', anfitrionId: 'u-marta', nombre: 'Cancha 2', formato: 'futbol7', superficie: 'sintetica', techada: false, distanciaKm: 1.2, anticipoPct: 50, membresia: { ...REGLAS_INICIALES, activa: true, precio: 90, conAnticipo: false },
    tarifa: { base: 22, noche: 28, nocheDesde: '18:00', recargoFinDeSemana: 4 } },
  { ...comun, id: 'c-3', anfitrionId: 'u-raul', nombre: 'La Techada', formato: 'futbol5', superficie: 'losa', techada: true, distanciaKm: 2.1, anticipoPct: 0, membresia: REGLAS_INICIALES,
    tarifa: { base: 16, noche: 20, nocheDesde: '18:00', recargoFinDeSemana: 4 } },
]

const membresias: Membresia[] = [
  { id: 'k-1', cancheroId: 'u-canchero', canchaIds: ['c-1'], estado: 'activa', venceEn: hace(-24 * 60 * 45) },
  { id: 'k-2', cancheroId: 'u-marta', canchaIds: ['c-2'], estado: 'activa', venceEn: hace(-24 * 60 * 5) },
  { id: 'k-3', cancheroId: 'u-raul', canchaIds: ['c-3'], estado: 'activa', venceEn: hace(-24 * 60 * 80) },
]

/** Los tres casos: El Campito vende y acepta anticipo, Cancha 2 es solo con membresía, La Techada no la usa. */
const DIA = 24 * 60
const socios: Socio[] = [
  { id: 'so-1', canchaId: 'c-2', jugadorId: 'u-sergio', nombre: 'Sergio', compraId: 'cm-1', estado: 'activa', desde: hace(DIA * 200), venceEn: hace(-DIA * 165), tokens: 10, meta: 10, revocaNoShow: true },
  { id: 'so-2', canchaId: 'c-1', jugadorId: 'u-21', nombre: 'Marcos Gil', compraId: 'cm-2', estado: 'activa', desde: hace(DIA * 90), venceEn: hace(-DIA * 275), tokens: 6, meta: 10, revocaNoShow: true },
  { id: 'so-3', canchaId: 'c-1', jugadorId: 'u-22', nombre: 'Primos Ortega', compraId: 'cm-3', estado: 'revocada', desde: hace(DIA * 60), venceEn: hace(-DIA * 305), tokens: 0, meta: 10, revocaNoShow: true },
]
const venta = { dias: 365, tokens: 10, revocaNoShow: true }
const compras: CompraMembresia[] = [
  { ...venta, id: 'cm-4', canchaId: 'c-1', jugadorId: 'u-23', nombre: 'Dani Paredes', metodo: 'transferencia', monto: 120, estado: 'pendiente', codigo: 'K7MP3WXA', creadaEn: hace(35) },
  { ...venta, id: 'cm-1', canchaId: 'c-2', jugadorId: 'u-sergio', nombre: 'Sergio', metodo: 'efectivo', monto: 90, estado: 'canjeada', codigo: 'QF4T8HNC', creadaEn: hace(DIA * 200), pagadaEn: hace(DIA * 200) },
  { ...venta, id: 'cm-2', canchaId: 'c-1', jugadorId: 'u-21', nombre: 'Marcos Gil', metodo: 'efectivo', monto: 120, estado: 'canjeada', codigo: 'B9RD6VJE', creadaEn: hace(DIA * 90), pagadaEn: hace(DIA * 90) },
  { ...venta, id: 'cm-3', canchaId: 'c-1', jugadorId: 'u-22', nombre: 'Primos Ortega', metodo: 'transferencia', monto: 120, estado: 'canjeada', codigo: 'Y3GS5UZA', creadaEn: hace(DIA * 60), pagadaEn: hace(DIA * 60) },
]

const personal: Personal[] = [
  { id: 'u-admin', nombre: 'Sergio', cargo: 'creador' },
  { id: 'u-ana', nombre: 'Ana Ríos', cargo: 'admin' },
  { id: 'u-luis', nombre: 'Luis Vega', cargo: 'admin' },
  { id: 'u-canchero', nombre: 'Sergio', cargo: 'canchero' },
  { id: 'u-marta', nombre: 'Marta León', cargo: 'canchero' },
  { id: 'u-raul', nombre: 'Raúl Soto', cargo: 'canchero' },
  { id: 'u-nora', nombre: 'Nora Paz', cargo: 'sin_cargo' },
]

const solicitudes: Solicitud[] = [
  { id: 's-1', tipo: 'suspender_membresia', objetivoId: 'u-raul', motivo: 'Quejas de jugadores', propuestaPor: 'u-ana', votos: { 'u-ana': 'si' }, estado: 'abierta', creadaEn: hace(150) },
]

const base = { duracionMin: 90, fijaSemanal: false, anticipo: { monto: 0 }, creadaEn: hace(60) }

const haceUnaSemana = sumarDias(proximo('20:30'), -7)

const reservas: Reserva[] = [
  { ...base, id: 'r-0', canchaId: 'c-2', fecha: sumarDias(hoy, -6), inicio: '19:00', jugadorId: 'u-sergio', contacto: { nombre: 'Sergio', telefono: '5555 0101' },
    estado: 'confirmada', origen: 'app', total: 42, codigo: '7301', dias: { [sumarDias(hoy, -6)]: { llegoEn: hace(8640), cobro: { monto: 42, metodo: 'efectivo', en: hace(8640) } } } },
  { ...base, id: 'r-6', canchaId: 'c-1', fecha: sumarDias(hoy, -1), inicio: '19:00', contacto: { nombre: 'Los Compadres', telefono: '5555 0190' },
    estado: 'confirmada', origen: 'de_palabra', total: 45, codigo: '3316', dias: { [sumarDias(hoy, -1)]: { llegoEn: hace(1440) } } },
  { ...base, id: 'r-7', canchaId: 'c-1', fecha: sumarDias(hoy, -1), inicio: '20:30', contacto: { nombre: 'Taller Medina', telefono: '5555 0147' },
    estado: 'confirmada', origen: 'app', total: 45, codigo: '6402', anticipo: { monto: 13.5, metodo: 'tarjeta' },
    dias: { [sumarDias(hoy, -1)]: { llegoEn: hace(1440), cobro: { monto: 31.5, metodo: 'transferencia', en: hace(1440) } } } },
  { ...base, id: 'r-8', canchaId: 'c-1', fecha: sumarDias(hoy, -3), inicio: '22:00', contacto: { nombre: 'Primos Ortega', telefono: '5555 0129' },
    estado: 'confirmada', origen: 'de_palabra', total: 45, codigo: '7745', dias: { [sumarDias(hoy, -3)]: { noLlego: true } } },
  { ...base, id: 'r-9', canchaId: 'c-1', fecha: sumarDias(hoy, -26), inicio: '19:00', contacto: { nombre: 'Barbería Central', telefono: '5555 0158' },
    estado: 'confirmada', origen: 'app', total: 45, codigo: '1190', promocionId: 'p-0', dias: { [sumarDias(hoy, -26)]: { llegoEn: hace(37_440), cobro: { monto: 45, metodo: 'efectivo', en: hace(37_440) } } } },
  { ...base, id: 'r-1', canchaId: 'c-1', fecha: proximo('17:30'), inicio: '17:30', contacto: { nombre: 'Marta Ruiz', telefono: '5555 0134' },
    estado: 'pendiente_comprobante', origen: 'app', total: 36, codigo: '4182', anticipo: { monto: 10.8, metodo: 'transferencia' } },
  { ...base, id: 'r-2', canchaId: 'c-1', fecha: haceUnaSemana, inicio: '20:30', contacto: { nombre: 'Los de la Oficina', telefono: '5555 0162' },
    estado: 'confirmada', origen: 'de_palabra', total: 45, codigo: '2059', fijaSemanal: true,
    dias: { [haceUnaSemana]: { llegoEn: hace(10_080), cobro: { monto: 45, metodo: 'efectivo', en: hace(10_080) } } } },
  { ...base, id: 'r-3', canchaId: 'c-2', fecha: proximo('20:30'), inicio: '20:30', contacto: { nombre: 'Deportivo San Marcos', telefono: '5555 0178' },
    estado: 'confirmada', origen: 'app', total: 42, codigo: '9637' },
  { ...base, id: 'r-5', canchaId: 'c-1', fecha: sumarDias(hoy, 2), inicio: '20:30', jugadorId: 'u-sergio', contacto: { nombre: 'Sergio', telefono: '5555 0101' },
    estado: 'confirmada', origen: 'app', total: 45, codigo: '5820', anticipo: { monto: 13.5, metodo: 'tarjeta' } },
  { ...base, id: 'r-4', canchaId: 'c-3', fecha: sumarDias(hoy, 1), inicio: '16:00', contacto: { nombre: 'Mantenimiento', telefono: '' },
    estado: 'bloqueada', origen: 'de_palabra', total: 0, nota: 'Cambio de luminarias' },
]

const retas: Reta[] = [
  { id: 't-1', equipoLocal: 'Deportivo San Marcos', creadorId: 'u-2', formato: 'futbol7', categoria: 'libre', fecha: proximo('20:30'), hora: '20:30', canchaId: 'c-2', estado: 'busca_rival' },
  { id: 't-2', equipoLocal: 'Real Barrio Norte', creadorId: 'u-3', formato: 'futbol5', categoria: 'juvenil', fecha: sumarDias(hoy, 2), hora: '19:00', canchaId: 'c-3', estado: 'busca_rival' },
  { id: 't-5', equipoLocal: 'Semillas FC', creadorId: 'u-7', formato: 'futbol7', categoria: 'infantil', fecha: sumarDias(hoy, 3), hora: '16:00', canchaId: 'c-1', estado: 'busca_rival' },
  { id: 't-3', equipoLocal: 'Real Barrio Norte', equipoRival: MI_EQUIPO, creadorId: 'u-3', formato: 'futbol7', categoria: 'libre', fecha: sumarDias(hoy, -1), hora: '19:00', canchaId: 'c-1', estado: 'aceptada',
    acta: { golesLocal: 2, golesRival: 3, propuestoPor: 'local', corregida: false } },
  { id: 't-4', equipoLocal: MI_EQUIPO, equipoRival: 'Los Primos FC', creadorId: 'u-sergio', formato: 'futbol7', categoria: 'libre', fecha: sumarDias(hoy, -2), hora: '20:30', canchaId: 'c-2', estado: 'aceptada' },
]

const fichajes: Fichaje[] = [
  { id: 'f-1', tipo: 'refuerzo', autorId: 'u-2', titulo: 'Deportivo San Marcos', categoria: 'libre', cupos: 1, posicion: 'portero', zona: 'San Marcos', fecha: proximo('20:30'), hora: '20:30', canchaId: 'c-2', postulaciones: [], estado: 'abierto', creadoEn: hace(300) },
  { id: 'f-2', tipo: 'refuerzo', autorId: 'u-3', titulo: 'Real Barrio Norte', categoria: 'juvenil', cupos: 2, posicion: 'defensa', zona: 'Barrio Norte', fecha: sumarDias(hoy, 2), hora: '19:00', canchaId: 'c-3', postulaciones: [], estado: 'abierto', creadoEn: hace(1500) },
  { id: 'f-3', tipo: 'refuerzo', autorId: 'u-8', titulo: 'Los Primos FC', categoria: 'libre', cupos: 2, zona: 'San Marcos', fecha: sumarDias(hoy, 1), hora: '22:00', canchaId: 'c-1', postulaciones: [], estado: 'abierto', creadoEn: hace(400) },
  { id: 'f-4', tipo: 'refuerzo', autorId: 'u-sergio', titulo: MI_EQUIPO, categoria: 'libre', cupos: 1, posicion: 'delantero', zona: 'San Marcos', fecha: sumarDias(hoy, 2), hora: '20:30', canchaId: 'c-1', estado: 'abierto', creadoEn: hace(200), postulaciones: [
    { jugadorId: 'u-4', nombre: 'Dani Paredes', posicion: 'delantero', condicion: 'agente_libre', estado: 'pendiente' },
    { jugadorId: 'u-9', nombre: 'Leo Campos', posicion: 'medio', condicion: 'suplente', estado: 'pendiente' },
  ] },
  { id: 'f-5', tipo: 'disponible', autorId: 'u-4', titulo: 'Dani Paredes', categoria: 'libre', posicion: 'delantero', condicion: 'agente_libre', nivel: 11, invitado: false, zona: 'San Marcos', estado: 'abierto', creadoEn: hace(700) },
  { id: 'f-6', tipo: 'disponible', autorId: 'u-10', titulo: 'Majo Rivas', categoria: 'libre', posicion: 'portero', condicion: 'suplente', nivel: 9, invitado: false, zona: 'Barrio Norte', estado: 'abierto', creadoEn: hace(800) },
]

const promociones: Promocion[] = [
  { id: 'p-1', canchaId: 'c-1', titulo: 'Oferta relámpago', descuentoPct: 50, fecha: proximo('19:00'), inicio: '19:00', activa: true },
  { id: 'p-2', canchaId: 'c-3', titulo: 'Oferta relámpago', descuentoPct: 75, fecha: proximo('17:30'), inicio: '17:30', activa: true },
  { id: 'p-3', canchaId: 'c-2', titulo: 'Oferta relámpago', descuentoPct: 25, fecha: proximo('22:00'), inicio: '22:00', activa: true },
]

const van = (...nombres: string[]) => nombres.map((nombre, i) => ({ jugadorId: `u-1${i}0`, nombre, estado: 'confirmado' as const }))

const conversaciones: Conversacion[] = [
  { id: 'm-1', titulo: 'Deportivo San Marcos', tipo: 'reta', retaId: 't-1', retoDeclinado: false, sinLeer: { jugador: 2, anfitrion: 0 },
    partido: { fecha: proximo('20:30'), hora: '20:30', canchaId: 'c-2', reservaId: 'r-3', cupo: 10, asistencia: van('Nico', 'Tavo', 'Rulo', 'Checo') },
    mensajes: [
      { id: 'm-1a', autorId: 'u-2', autorNombre: 'Iván', texto: '¿Se animan a la reta de las 20:30?', enviadoEn: hace(42) },
      { id: 'm-1b', autorId: 'u-2', autorNombre: 'Iván', texto: 'Nosotros llevamos el balón y los petos.', enviadoEn: hace(41) },
    ] },
  { id: 'm-2', titulo: 'Complejo San Marcos', tipo: 'canchero', jugadorNombre: 'Sergio', sinLeer: { jugador: 1, anfitrion: 0 }, mensajes: [
    { id: 'm-2a', autorId: 'u-sergio', texto: '¿Hay estacionamiento?', enviadoEn: hace(190) },
    { id: 'm-2b', autorId: 'u-canchero', texto: 'Sí, entrando por la calle de atrás.', enviadoEn: hace(175) },
  ] },
  { id: 'm-3', titulo: MI_EQUIPO, tipo: 'equipo', sinLeer: { jugador: 0, anfitrion: 0 },
    partido: { fecha: sumarDias(hoy, 2), hora: '20:30', canchaId: 'c-1', reservaId: 'r-5', cupo: 10, asistencia: van('Nico', 'Tavo', 'Rulo', 'Checo', 'Fer', 'Memo', 'Pipe') },
    mensajes: [
      { id: 'm-3a', autorId: 'u-110', autorNombre: 'Tavo', texto: 'Yo puedo pasado mañana.', enviadoEn: hace(1300) },
      { id: 'm-3b', autorId: 'u-sergio', texto: 'Listo, ya aparté El Campito.', enviadoEn: hace(1290) },
      { id: 'm-3c', autorId: 'u-100', autorNombre: 'Nico', texto: 'Confirmo', enviadoEn: hace(1200) },
    ] },
]

const auditoria: EventoAuditoria[] = [
  { id: 'a-2', actorId: 'u-canchero', actorRol: 'anfitrion', accion: 'activar', entidad: 'promocion', entidadId: 'p-1', resumen: 'Activó la oferta relámpago de El Campito', ocurridoEn: hace(55) },
  { id: 'a-1', actorId: 'u-canchero', actorRol: 'anfitrion', accion: 'registrar_pago', entidad: 'reserva', entidadId: 'r-2', resumen: 'Registró el pago de Los de la Oficina', ocurridoEn: hace(58) },
]

export const DEMO: Datos = {
  config: CONFIG_INICIAL, historialConfig: [], perfiles, personal, solicitudes, membresias, socios, compras, avisos: {}, canchas, reservas, retas, fichajes, promociones, conversaciones, auditoria,
}
