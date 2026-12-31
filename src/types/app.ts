import type { ClaveConfig, ValorConfig } from '../lib/config'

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
  /** El nivel sale de aquí y de `reglas.xp_nivel`. */
  xp: number
  partidosJugados: number
  partidosGanados: number
  /** Victorias seguidas. */
  racha: number
  /** Una falta la puso en cero: solo cuentan las victorias validadas después. */
  rachaDesde?: Instante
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
export type DatosEditables = Pick<PerfilBase, 'nombre' | 'avatarUrl' | 'zona' | 'edad'> & { telefono?: string }

export interface PerfilJugador extends PerfilBase {
  rol: 'jugador'
  posicion: Posicion
  /** Categoría por edad. */
  categoria: CategoriaReta
}

export interface PerfilAnfitrion extends PerfilBase {
  rol: 'anfitrion'
  complejo: string
}

export interface PerfilAdmin extends PerfilBase {
  rol: 'admin'
}

export type Perfil = PerfilJugador | PerfilAnfitrion | PerfilAdmin

// ── Canchas ─────────────────────────────────────────────────────────────────

/** Cuántas canchas abiertas permite: `reglas.tope_canchas`. */
export interface Membresia {
  id: ID
  cancheroId: ID
  canchaIds: ID[]
  estado: 'activa' | 'suspendida'
  venceEn: Instante
}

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
  /** Cómo vende membresías a sus jugadores. */
  membresia: ReglasMembresia
  /** Datos que ve el jugador si paga por transferencia. */
  datosTransferencia: string
  /** Hora de inicio de cada turno del día. */
  turnos: Hora[]
  activa: boolean
}

// ── Membresía del jugador ───────────────────────────────────────────────────

/** Las decide el canchero, o los admins por votación. Mismos campos que `pitches` en supabase/membresias.sql. */
export interface ReglasMembresia {
  /** membership_as_deposit_enabled: quien tiene membresía no paga anticipo. */
  activa: boolean
  /** membership_price */
  precio: number
  /** membership_duration_days */
  dias: number
  /** require_deposit_for_non_members: quien no tiene membresía paga anticipo. */
  pideAnticipo: boolean
  /** allow_deposit_fallback: quien no tiene membresía puede reservar. Si no, la cancha es solo para socios. */
  conAnticipo: boolean
  /** tokens_for_free_match */
  tokens: number
  /** revoke_on_no_show */
  revocaNoShow: boolean
}

/** Un pago de membresía. Sus condiciones quedan fijas aunque la cancha cambie las suyas después. */
export interface CompraMembresia {
  id: ID
  canchaId: ID
  /** Vacío si se vendió en caja: la activa quien escanee el QR. */
  jugadorId?: ID
  nombre?: string
  metodo: MetodoCobro
  monto: number
  dias: number
  tokens: number
  revocaNoShow: boolean
  /** pendiente: falta validar el pago. lista: el QR se puede usar una vez. */
  estado: 'pendiente' | 'lista' | 'canjeada' | 'anulada'
  /** Respaldo del QR. */
  codigo: string
  comprobante?: Anticipo['comprobante']
  creadaEn: Instante
  pagadaEn?: Instante
}

export interface Socio {
  id: ID
  canchaId: ID
  jugadorId: ID
  nombre: string
  compraId: ID
  estado: 'activa' | 'revocada'
  desde: Instante
  venceEn: Instante
  tokens: number
  /** Tokens que cuesta un partido gratis. */
  meta: number
  revocaNoShow: boolean
  /** Lo que tenía al perderla, por si la falta se marcó por error. */
  perdida?: { reservaId: ID; fecha: Fecha; tokens: number; racha: number; rachaDesde?: Instante }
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
export type MetodoCobro = 'efectivo' | 'transferencia' | 'tarjeta'

/** Lo que el canchero cobra en la cancha, aparte del anticipo. */
export interface Cobro {
  monto: number
  metodo: MetodoCobro
  en: Instante
}

/** Lo que pasó un día concreto. Un turno fijo lleva uno por semana. */
export interface DiaTurno {
  cobro?: Cobro
  llegoEn?: Instante
  noLlego?: boolean
  /** Esa semana no se juega y el horario queda libre. */
  libre?: boolean
}
/** "de_palabra": la carga el canchero para quien llamó o llegó en persona. No lleva anticipo. */
export type OrigenReserva = 'app' | 'de_palabra'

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
  origen: OrigenReserva
  total: number
  anticipo: Anticipo
  /** Cuatro dígitos para el check-in. Los horarios cerrados no llevan. */
  codigo?: string
  promocionId?: ID
  /** Reservó sin anticipo con esta membresía. */
  socioId?: ID
  /** La pagó con tokens. */
  gratis?: boolean
  /** Turno fijo: ocupa el mismo día y hora todas las semanas desde `fecha`. */
  fijaSemanal: boolean
  /** Un turno fijo termina este día: desde aquí el horario queda libre. */
  hasta?: Fecha
  dias?: Record<Fecha, DiaTurno>
  /** Un apartado (hold_5m) que pasa de este momento libera el horario. */
  venceEn?: Instante
  nota?: string
  /** Reserva original que la lluvia obligó a mover. */
  reprogramadaDe?: ID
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
  descuentoPct: number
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

// ── Administración ───────────────────────────────────────────────────────────

export interface Personal {
  id: ID
  nombre: string
  cargo: 'creador' | 'admin' | 'canchero' | 'sin_cargo'
}

export type TipoCambioRol = 'suspender_membresia' | 'reactivar_membresia' | 'nombrar_admin' | 'quitar_admin' | 'nombrar_canchero' | 'quitar_canchero'
export type Voto = 'si' | 'no'

/** Un cambio delicado que necesita el voto de varios admins. Al aprobarse se aplica solo. */
interface SolicitudBase {
  id: ID
  motivo: string
  propuestaPor: ID
  votos: Record<ID, Voto>
  estado: 'abierta' | 'aprobada' | 'rechazada' | 'cancelada'
  creadaEn: Instante
  resueltaEn?: Instante
}
export type Solicitud = SolicitudBase & ({ tipo: TipoCambioRol; objetivoId: ID } | { tipo: 'config'; clave: ClaveConfig; antes: ValorConfig; valor: ValorConfig } | { tipo: 'reglas_cancha'; canchaId: ID; antes: ReglasMembresia; valor: ReglasMembresia })

/** Un cambio publicado. Mismo registro que app_config_history: solo se agrega. */
export interface CambioConfig {
  id: ID
  clave: ClaveConfig
  antes: ValorConfig
  despues: ValorConfig
  /** Si pasó por votación. */
  solicitudId?: ID
  porId: ID
  en: Instante
}

// ── Auditoría ───────────────────────────────────────────────────────────────

export type EntidadAuditada = 'perfil' | 'cancha' | 'reserva' | 'reta' | 'fichaje' | 'promocion' | 'cliente' | 'membresia' | 'socio' | 'panel' | 'solicitud' | 'config'

export type AccionAuditada =
  | 'crear'
  | 'actualizar'
  | 'confirmar'
  | 'cancelar'
  | 'registrar_pago'
  | 'aceptar'
  | 'activar'
  | 'pausar'
  | 'acceso'
  | 'acceso_fallido'
  | 'proponer'
  | 'votar'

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
