/**
 * Modelos de dominio de la app.
 *
 * Convenciones:
 * - Fecha: día local "AAAA-MM-DD". Hora: hora local "HH:mm". Se guardan separadas
 *   porque un turno pertenece al reloj de la cancha, no a un huso horario.
 * - Instante: momento exacto en ISO 8601 con zona, para auditoría y vencimientos.
 * - Los importes van en la moneda de la cancha.
 */

export type ID = string
export type Fecha = string
export type Hora = string
export type Instante = string

// ── Perfiles ────────────────────────────────────────────────────────────────

/** "anfitrion" es el canchero; "admin" es el creador de la app. */
export type Rol = 'jugador' | 'anfitrion' | 'admin'

export type Posicion = 'portero' | 'defensa' | 'medio' | 'delantero'

interface PerfilBase {
  id: ID
  nombre: string
  telefono: string
  zona: string
  avatarUrl?: string
  creadoEn: Instante
}

export interface PerfilJugador extends PerfilBase {
  rol: 'jugador'
  posicion: Posicion
  nivel: number
  equipoIds: ID[]
  partidosJugados: number
}

export interface PerfilAnfitrion extends PerfilBase {
  rol: 'anfitrion'
  complejo: string
  canchaIds: ID[]
}

export interface PerfilAdmin extends PerfilBase {
  rol: 'admin'
}

export type Perfil = PerfilJugador | PerfilAnfitrion | PerfilAdmin

export interface Equipo {
  id: ID
  nombre: string
  capitanId: ID
  jugadorIds: ID[]
}

// ── Canchas ─────────────────────────────────────────────────────────────────

export type Formato = 'futbol5' | 'futbol7' | 'futbol11'
export type Superficie = 'sintetica' | 'natural' | 'losa'

export interface Tarifa {
  /** Precio por hora de día. */
  base: number
  /** Precio por hora desde `nocheDesde`. */
  noche: number
  nocheDesde: Hora
  /** Se suma por hora en sábado y domingo. */
  recargoFinDeSemana: number
}

export interface Cancha {
  id: ID
  anfitrionId: ID
  nombre: string
  zona: string
  formato: Formato
  superficie: Superficie
  techada: boolean
  distanciaKm: number
  tarifa: Tarifa
  duracionTurnoMin: number
  /** Hora de inicio de cada turno del día. */
  turnos: Hora[]
  activa: boolean
}

// ── Reservas ────────────────────────────────────────────────────────────────

/** "bloqueada" es un horario cerrado por el canchero (lluvia, torneo, mantenimiento). */
export type EstadoReserva = 'pendiente' | 'confirmada' | 'cancelada' | 'vencida' | 'bloqueada'
export type EstadoPago = 'sin_pagar' | 'pagada'
export type OrigenReserva = 'app' | 'manual'

export interface Reserva {
  id: ID
  canchaId: ID
  fecha: Fecha
  inicio: Hora
  duracionMin: number
  /** Sin perfil cuando la carga el canchero para alguien que llamó por teléfono. */
  jugadorId?: ID
  contacto: { nombre: string; telefono: string }
  estado: EstadoReserva
  pago: EstadoPago
  origen: OrigenReserva
  total: number
  promocionId?: ID
  /** Turno fijo: ocupa el mismo día y hora todas las semanas desde `fecha`. */
  fijaSemanal: boolean
  /** Una pendiente que pasa de este momento libera el horario. */
  venceEn?: Instante
  nota?: string
  creadaEn: Instante
}

// ── Retas ───────────────────────────────────────────────────────────────────

export type EstadoReta = 'busca_rival' | 'aceptada' | 'jugada' | 'cancelada'
export type NivelReta = 'libre' | 'intermedio' | 'competitivo'

export interface Reta {
  id: ID
  equipoLocal: string
  equipoRival?: string
  creadorId: ID
  formato: Formato
  nivel: NivelReta
  fecha: Fecha
  hora: Hora
  canchaId?: ID
  estado: EstadoReta
}

// ── Fichajes ────────────────────────────────────────────────────────────────

/** Un jugador que busca equipo, un equipo que busca jugador o un refuerzo para un solo partido. */
export type TipoFichaje = 'jugador_busca_equipo' | 'equipo_busca_jugador' | 'refuerzo'
export type EstadoFichaje = 'abierto' | 'en_conversacion' | 'cerrado'

export interface Fichaje {
  id: ID
  tipo: TipoFichaje
  autorId: ID
  /** Nombre del jugador o del equipo que publica. */
  titulo: string
  posicion?: Posicion
  zona: string
  detalle: string
  /** Solo en refuerzos: la reta que se va a jugar. */
  retaId?: ID
  estado: EstadoFichaje
  creadoEn: Instante
}

// ── Promociones ─────────────────────────────────────────────────────────────

export interface Promocion {
  id: ID
  canchaId: ID
  titulo: string
  descuentoPct: number
  fecha: Fecha
  inicio: Hora
  activa: boolean
}

// ── Chat ────────────────────────────────────────────────────────────────────

export interface Mensaje {
  id: ID
  autorId: ID
  texto: string
  enviadoEn: Instante
}

export interface Conversacion {
  id: ID
  titulo: string
  tipo: 'reserva' | 'reta' | 'equipo'
  sinLeer: number
  mensajes: Mensaje[]
}

// ── Auditoría ───────────────────────────────────────────────────────────────

export type EntidadAuditada = 'perfil' | 'cancha' | 'reserva' | 'reta' | 'fichaje' | 'promocion'

export type AccionAuditada =
  | 'crear'
  | 'actualizar'
  | 'confirmar'
  | 'cancelar'
  | 'registrar_pago'
  | 'aceptar'
  | 'activar'
  | 'pausar'

/** Registro de solo agregado: nunca se edita ni se borra. */
export interface EventoAuditoria {
  id: ID
  actorId: ID
  actorRol: Rol
  accion: AccionAuditada
  entidad: EntidadAuditada
  entidadId: ID
  resumen: string
  ocurridoEn: Instante
}
