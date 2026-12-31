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
  avatarUrl?: string
  zona?: string
  /** Solo la ve su dueño. */
  edad?: number
  nivel: number
  partidosJugados: number
  partidosGanados: number
  /** Victorias seguidas. */
  racha: number
  /** Partidos hacia el 10+1, de 0 a 10. */
  cupon: number
  equipos: EquipoPerfil[]
  titulos: Titulo[]
  creadoEn: Instante
}

export interface EquipoPerfil {
  id: ID
  nombre: string
  capitan: boolean
}

export interface Titulo {
  id: ID
  nombre: string
  anio: number
}

/** Lo único que cada quien puede cambiar de su perfil. El rol lo asigna el creador. */
export type DatosEditables = Pick<PerfilBase, 'nombre' | 'avatarUrl' | 'zona' | 'edad'>

export interface PerfilJugador extends PerfilBase {
  rol: 'jugador'
  posicion: Posicion
  /** Categoría por edad. */
  categoria: CategoriaReta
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
  /** Parte del total que se paga para confirmar. 0 = sin anticipo. */
  anticipoPct: number
  /** Datos que ve el jugador si paga por transferencia. */
  datosTransferencia: string
  /** Hora de inicio de cada turno del día. */
  turnos: Hora[]
  activa: boolean
}

// ── Reservas ────────────────────────────────────────────────────────────────

/**
 * Mismos estados que reservation_status en supabase/schema.sql, más dos de la app:
 * "vencida" (apartado de 5 minutos que se agotó) y "bloqueada" (horario cerrado por el canchero).
 */
export type EstadoReserva =
  | 'hold_5m'
  | 'pendiente_comprobante'
  | 'confirmada'
  | 'reprogramada_lluvia'
  | 'no_llego'
  | 'cancelada'
  | 'vencida'
  | 'bloqueada'
export type MetodoAnticipo = 'tarjeta' | 'transferencia'

export interface Anticipo {
  monto: number
  metodo?: MetodoAnticipo
  comprobante?: { nombre: string; url: string }
}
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
  anticipo: Anticipo
  /** Cuatro dígitos para el check-in. Los horarios cerrados no llevan. */
  codigo?: string
  promocionId?: ID
  /** Turno fijo: ocupa el mismo día y hora todas las semanas desde `fecha`. */
  fijaSemanal: boolean
  /** Un apartado (hold_5m) que pasa de este momento libera el horario. */
  venceEn?: Instante
  nota?: string
  creadaEn: Instante
}

// ── Retas ───────────────────────────────────────────────────────────────────

export type EstadoReta = 'busca_rival' | 'aceptada' | 'jugada' | 'cancelada'
export type CategoriaReta = 'infantil' | 'juvenil' | 'libre'

export interface Reta {
  id: ID
  equipoLocal: string
  equipoRival?: string
  creadorId: ID
  formato: Formato
  categoria: CategoriaReta
  fecha: Fecha
  hora: Hora
  canchaId: ID
  estado: EstadoReta
  acta?: Acta
}

export type Lado = 'local' | 'rival'

/** Un equipo propone el marcador y el otro lo confirma. Corregirlo devuelve el turno al primero. */
export interface Acta {
  golesLocal: number
  golesRival: number
  propuestoPor: Lado
  /** Hubo al menos una corrección. */
  corregida: boolean
  validadaEn?: Instante
}

// ── Fichajes ────────────────────────────────────────────────────────────────

/** "refuerzo": un equipo pide gente para un partido. "disponible": un jugador se ofrece. */
export type TipoFichaje = 'refuerzo' | 'disponible'
export type EstadoFichaje = 'abierto' | 'cerrado'
/** Suplente: entra si falta alguien. Agente libre: juega con quien lo necesite. */
export type Condicion = 'suplente' | 'agente_libre'

export interface Postulacion {
  jugadorId: ID
  nombre: string
  posicion: Posicion
  condicion: Condicion
  estado: 'pendiente' | 'aceptada' | 'rechazada'
}

interface FichajeBase {
  id: ID
  autorId: ID
  /** Nombre del equipo o del jugador que publica. */
  titulo: string
  categoria: CategoriaReta
  zona?: string
  estado: EstadoFichaje
  creadoEn: Instante
}

export interface Refuerzo extends FichajeBase {
  tipo: 'refuerzo'
  cupos: 1 | 2
  /** Sin posición: sirve cualquiera. */
  posicion?: Posicion
  fecha: Fecha
  hora: Hora
  canchaId: ID
  postulaciones: Postulacion[]
}

export interface Disponible extends FichajeBase {
  tipo: 'disponible'
  posicion: Posicion
  condicion: Condicion
  nivel: number
  invitado: boolean
}

export type Fichaje = Refuerzo | Disponible

// ── Promociones ─────────────────────────────────────────────────────────────

export interface Promocion {
  id: ID
  canchaId: ID
  titulo: string
  descuentoPct: 25 | 50 | 75
  fecha: Fecha
  inicio: Hora
  activa: boolean
}

// ── Chat ────────────────────────────────────────────────────────────────────

export interface Adjunto {
  nombre: string
  url: string
  esImagen: boolean
}

export interface Mensaje {
  id: ID
  autorId: ID
  /** Para mostrar quién habla en los hilos de grupo. */
  autorNombre?: string
  texto: string
  adjunto?: Adjunto
  enviadoEn: Instante
}

/** "tarde" también cuenta como confirmado. */
export type EstadoAsistencia = 'confirmado' | 'tarde'

export interface Asistencia {
  jugadorId: ID
  nombre: string
  estado: EstadoAsistencia
}

/** El partido del que habla un hilo de equipo o de reta. */
export interface PartidoChat {
  fecha: Fecha
  hora: Hora
  canchaId: ID
  /** De aquí sale el código de check-in, cuando está confirmada. */
  reservaId?: ID
  /** Jugadores que se necesitan. */
  cupo: number
  asistencia: Asistencia[]
}

interface ConversacionBase {
  id: ID
  titulo: string
  /** Cada lado lleva su cuenta. */
  sinLeer: { jugador: number; anfitrion: number }
  mensajes: Mensaje[]
}

export type Conversacion =
  | (ConversacionBase & { tipo: 'equipo'; partido?: PartidoChat })
  | (ConversacionBase & { tipo: 'reta'; retaId: ID; retoDeclinado: boolean; partido: PartidoChat })
  | (ConversacionBase & { tipo: 'canchero'; jugadorNombre: string })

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
