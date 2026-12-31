/**
 * Catálogo de lo que se edita desde el panel del creador.
 * Es la única fuente: de aquí salen el editor, la validación, el valor inicial y el alta en supabase/config.sql
 * (config.test.ts comprueba que ambos coincidan). El valor en uso siempre se lee de `config` en useApp().
 */

import { METODOS, type Metodo } from './sesion'

export type SeccionConfig = 'marca' | 'canchas' | 'promos' | 'flash' | 'acceso' | 'seguridad'

export const SECCIONES: Record<SeccionConfig, { titulo: string; pie: string }> = {
  marca: { titulo: 'Marca y botones', pie: 'Saludo, textos, banners y colores' },
  canchas: { titulo: 'Membresías y canchas', pie: 'Precio, tope, anticipo y lluvia' },
  promos: { titulo: 'Promos y fidelidad', pie: 'Descuentos, apartado, 10+1 y XP' },
  flash: { titulo: 'Flash y retención', pie: 'Atajos, inactividad y plantillas' },
  acceso: { titulo: 'Formas de entrar', pie: 'Google, Facebook, correo y teléfono' },
  seguridad: { titulo: 'Roles y seguridad', pie: 'Accesos, sesión y votos' },
}

export interface Plantilla {
  titulo: string
  texto: string
}

type Forma =
  | { tipo: 'texto'; inicial: string; max: number; opcional?: boolean; largo?: boolean; variables?: readonly string[] }
  | { tipo: 'numero'; inicial: number; min: number; max: number; unidad?: string }
  | { tipo: 'si_no'; inicial: boolean }
  | { tipo: 'color'; inicial: string }
  | { tipo: 'numeros'; inicial: number[]; min: number; max: number; unidad?: string }
  | { tipo: 'plantillas'; inicial: Plantilla[]; variables: readonly string[] }

type Definicion = Forma & {
  seccion: SeccionConfig
  etiqueta: string
  ayuda?: string
  /** Exige el voto de varios admins. */
  critica?: boolean
}

const texto = (seccion: SeccionConfig, etiqueta: string, inicial: string, extra: { max?: number; opcional?: boolean; largo?: boolean; variables?: readonly string[]; ayuda?: string } = {}) =>
  ({ tipo: 'texto', seccion, etiqueta, inicial, max: 40, ...extra }) as const
const color = (etiqueta: string, inicial: string) => ({ tipo: 'color', seccion: 'marca', etiqueta, inicial }) as const

export const CATALOGO = {
  'marca.saludo_manana': texto('marca', 'Saludo de la mañana', 'Buenos días'),
  'marca.saludo_tarde': texto('marca', 'Saludo de la tarde', 'Buenas tardes'),
  'marca.saludo_noche': texto('marca', 'Saludo de la noche', 'Buenas noches'),
  'marca.saludo_emoji': texto('marca', 'Emoji después del saludo', '⚽', { max: 8, opcional: true }),
  'marca.banner_jugador': texto('marca', 'Banner para jugadores', '', { max: 140, opcional: true, largo: true, ayuda: 'Sale arriba en Reservas. Vacío, no se muestra.' }),
  'marca.banner_canchero': texto('marca', 'Banner para cancheros', '', { max: 140, opcional: true, largo: true, ayuda: 'Sale arriba en su panel. Vacío, no se muestra.' }),
  'marca.boton_reservar': texto('marca', 'Botón de reservar', '⚡ RESERVAR CANCHA 🏟️'),
  'marca.boton_repetir': texto('marca', 'Botón de repetir turno', '🔄 REPETIR MI TURNO 📅'),
  'marca.boton_retas': texto('marca', 'Botón de retas', '🔥 PUBLICAR RETA ⚔️'),
  'marca.boton_fichajes': texto('marca', 'Botón de fichajes', '👥 FICHAR / BUSCAR EQUIPO 👟'),
  'marca.boton_promo': texto('marca', 'Botón de las ofertas', '⚡ TOMAR PROMO ⚽'),
  'marca.filtro_cerca': texto('marca', 'Filtro: cercanía', '📍 Cerca de mí'),
  'marca.filtro_dia': texto('marca', 'Filtro: ofertas de hoy', '🔥 Ofertas del día'),
  'marca.filtro_equipos': texto('marca', 'Filtro: mis equipos', '🏆 Mis Equipos'),
  'marca.rapida_confirmo': texto('marca', 'Respuesta: confirma', '✅ Confirmo asistencia'),
  'marca.rapida_no_puedo': texto('marca', 'Respuesta: ya no va', '❌ Ya no puedo'),
  'marca.rapida_manana': texto('marca', 'Respuesta: mañana', '⚽ Mañana a esta hora'),
  'marca.rapida_tarde': texto('marca', 'Respuesta: llega tarde', '⏰ Llego 10 min tarde'),
  'marca.rapida_falta': texto('marca', 'Respuesta: falta gente', '🚨 Falta 1 jugador'),
  'marca.rapida_comprobante': texto('marca', 'Respuesta: comprobante', '🧾 Subir comprobante 💸'),
  'marca.color_jugador': color('Color del jugador', '#00ff66'),
  'marca.color_jugador_2': color('Segundo color del jugador', '#5ce0a0'),
  'marca.color_canchero': color('Color del canchero', '#ffb224'),
  'marca.color_canchero_2': color('Segundo color del canchero', '#ffd976'),
  'marca.color_creador': color('Color del creador', '#b18cff'),
  'marca.color_creador_2': color('Segundo color del creador', '#3fd8f0'),

  'precios.hora_minima': { tipo: 'numero', seccion: 'canchas', etiqueta: 'Precio base por hora', inicial: 0, min: 0, max: 500, unidad: '$', critica: true, ayuda: 'Ningún canchero puede guardar un precio menor. Con 0 no hay mínimo.' },
  'reglas.tope_canchas': { tipo: 'numero', seccion: 'canchas', etiqueta: 'Canchas por membresía', inicial: 1, min: 1, max: 10, critica: true, ayuda: 'Si lo bajas, las canchas ya abiertas siguen así hasta que se cierren.' },
  'precios.anticipo_minimo': { tipo: 'numero', seccion: 'canchas', etiqueta: 'Anticipo mínimo', inicial: 0, min: 0, max: 100, unidad: '%', critica: true, ayuda: 'Se aplica a las reservas nuevas de la app, aunque la cancha pida menos.' },
  'precios.anticipos': { tipo: 'numeros', seccion: 'canchas', etiqueta: 'Anticipos que elige el canchero', inicial: [0, 30, 50, 100], min: 0, max: 100, unidad: '%' },
  'reglas.cerca_km': { tipo: 'numero', seccion: 'canchas', etiqueta: 'Qué tan lejos es "cerca de mí"', inicial: 2, min: 1, max: 50, unidad: 'km' },
  'reglas.membresia_dias': { tipo: 'numero', seccion: 'canchas', etiqueta: 'Duración del plan de un canchero nuevo', inicial: 30, min: 1, max: 366, unidad: 'días' },
  'reglas.lluvia_activa': { tipo: 'si_no', seccion: 'canchas', etiqueta: 'Permitir mover por lluvia', inicial: true },
  'reglas.lluvia_dias': { tipo: 'numero', seccion: 'canchas', etiqueta: 'Días para la nueva fecha', inicial: 14, min: 1, max: 60, unidad: 'días', ayuda: 'Hasta cuándo se puede pasar un turno movido por lluvia.' },
  'reglas.lluvia_mensaje': texto('canchas', 'Aviso de lluvia al jugador', 'Por la lluvia movimos tu turno: {cuando}. Tu nuevo código es {codigo}.', { max: 200, largo: true, variables: ['cuando', 'codigo'] }),

  'precios.descuentos': { tipo: 'numeros', seccion: 'promos', etiqueta: 'Descuentos permitidos', inicial: [25, 50, 75], min: 5, max: 90, unidad: '%', critica: true, ayuda: 'Las ofertas ya lanzadas siguen hasta su hora.' },
  'reglas.apartado_min': { tipo: 'numero', seccion: 'promos', etiqueta: 'Tiempo del turno apartado', inicial: 5, min: 2, max: 30, unidad: 'min', ayuda: 'Lo que se bloquea el horario mientras el jugador paga.' },
  'reglas.cupon_meta': { tipo: 'numero', seccion: 'promos', etiqueta: 'Tokens para un partido gratis', inicial: 10, min: 2, max: 20, critica: true, ayuda: 'El 10 del 10+1. Con este número empiezan las canchas nuevas; el de cada una se cambia en Membresías.' },
  'reglas.xp_partido': { tipo: 'numero', seccion: 'promos', etiqueta: 'XP por partido jugado', inicial: 10, min: 0, max: 100, unidad: 'XP' },
  'reglas.xp_nivel': { tipo: 'numero', seccion: 'promos', etiqueta: 'XP para subir de nivel', inicial: 100, min: 10, max: 1000, unidad: 'XP', ayuda: 'Al cambiarlo, el nivel de todos se calcula de nuevo.' },
  'reglas.racha_meta': { tipo: 'numero', seccion: 'promos', etiqueta: 'Victorias para tener racha', inicial: 3, min: 2, max: 20 },
  'reglas.xp_racha': { tipo: 'numero', seccion: 'promos', etiqueta: 'XP extra con racha', inicial: 0, min: 0, max: 100, unidad: 'XP', ayuda: 'Se suma en cada partido mientras dure la racha.' },

  'flash.activa': { tipo: 'si_no', seccion: 'flash', etiqueta: 'Mostrar Flash al jugador', inicial: true },
  'flash.titulo': texto('flash', 'Pregunta de Flash', '¿Qué armamos hoy? 👟', { max: 40 }),
  'flash.boton_reservar': texto('flash', 'Atajo a reservar', '🟢 Reservar ya'),
  'flash.boton_reta': texto('flash', 'Atajo a retas', '🔍 Buscar reta'),
  'flash.boton_ofertas': texto('flash', 'Atajo a ofertas', '🎟️ Ofertas hoy'),
  'flash.dias_inactividad': { tipo: 'numero', seccion: 'flash', etiqueta: 'Cliente inactivo después de', inicial: 14, min: 3, max: 90, unidad: 'días' },
  'flash.plantillas_falto': { tipo: 'plantillas', seccion: 'flash', etiqueta: 'Mensajes para quien no llegó', variables: ['nombre', 'cancha', 'dias'], inicial: [
    { titulo: 'Te esperamos', texto: 'Hola, {nombre}. Los esperamos en {cancha} y no llegaron. ¿Todo bien? Les aparto otro horario si quieren.' },
    { titulo: 'Otra fecha', texto: 'Hola, {nombre}. ¿Movemos el partido en {cancha} para esta semana?' },
  ] },
  'flash.plantillas_inactivo': { tipo: 'plantillas', seccion: 'flash', etiqueta: 'Mensajes para inactivos', variables: ['nombre', 'cancha', 'dias'], inicial: [
    { titulo: 'Se te extraña', texto: 'Hola, {nombre}. Hace {dias} días que no juegan en {cancha}. ¿Armamos partido esta semana?' },
    { titulo: 'Horario libre', texto: 'Hola, {nombre}. Hay horarios libres esta semana en {cancha}. ¿Les aparto uno?' },
  ] },
  'flash.periodo_dias': { tipo: 'numero', seccion: 'flash', etiqueta: 'Periodo del tablero', inicial: 30, min: 7, max: 90, unidad: 'días' },
  'flash.alerta_ausencias': { tipo: 'numero', seccion: 'flash', etiqueta: 'Alerta de ausencias desde', inicial: 20, min: 1, max: 100, unidad: '%' },
  'flash.alerta_membresia': { tipo: 'numero', seccion: 'flash', etiqueta: 'Avisar que vence una membresía', inicial: 7, min: 1, max: 30, unidad: 'días antes' },

  'acceso.google': { tipo: 'si_no', seccion: 'acceso', etiqueta: 'Entrar con Google', inicial: true, ayuda: 'Al apagarlo se quita el botón. Quien ya entró sigue dentro.' },
  'acceso.facebook': { tipo: 'si_no', seccion: 'acceso', etiqueta: 'Entrar con Facebook', inicial: true },
  'acceso.correo': { tipo: 'si_no', seccion: 'acceso', etiqueta: 'Entrar con correo', inicial: true },
  'acceso.telefono': { tipo: 'si_no', seccion: 'acceso', etiqueta: 'Entrar con WhatsApp', inicial: true, ayuda: 'Cada código se manda por WhatsApp y tiene costo.' },

  'seguridad.quorum': { tipo: 'numero', seccion: 'seguridad', etiqueta: 'Votos mínimos para aprobar', inicial: 2, min: 2, max: 10, critica: true, ayuda: 'Además siempre hace falta la mayoría. Si hay menos admins que votos pedidos, tienen que aprobar todos.' },
  'seguridad.sesion_min': { tipo: 'numero', seccion: 'seguridad', etiqueta: 'Cerrar el panel sin uso', inicial: 5, min: 1, max: 30, unidad: 'min', critica: true, ayuda: 'También se cierra siempre al salir, cambiar de pestaña o minimizar.' },
  'seguridad.intentos_pin': { tipo: 'numero', seccion: 'seguridad', etiqueta: 'Intentos de PIN', inicial: 5, min: 3, max: 10, critica: true },
  'seguridad.espera_pin': { tipo: 'numero', seccion: 'seguridad', etiqueta: 'Primera espera por PIN fallido', inicial: 1, min: 1, max: 30, unidad: 'min', critica: true, ayuda: 'Se duplica con cada fallo más, hasta una hora.' },
} as const satisfies Record<string, Definicion>

type Valores = { 'texto': string; 'color': string; 'numero': number; 'si_no': boolean; 'numeros': readonly number[]; 'plantillas': readonly Plantilla[] }
export type ClaveConfig = keyof typeof CATALOGO
export type Config = { readonly [K in ClaveConfig]: Valores[(typeof CATALOGO)[K]['tipo']] }
export type ValorConfig = Config[ClaveConfig]

export const CLAVES = Object.keys(CATALOGO) as ClaveConfig[]
export const definicion = (c: ClaveConfig): Definicion => CATALOGO[c] as unknown as Definicion
export const CONFIG_INICIAL = Object.fromEntries(CLAVES.map((c) => [c, CATALOGO[c].inicial])) as unknown as Config
export const esClave = (c: string): c is ClaveConfig => Object.hasOwn(CATALOGO, c)

export const igual = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/** Cambia {nombre} y las demás variables por su dato. Lo que no conoce lo deja como está. */
export const rellenar = (plantilla: string, datos: Record<string, string | number>) =>
  plantilla.replace(/\{(\w+)\}/g, (todo, k: string) => (Object.hasOwn(datos, k) ? String(datos[k]) : todo))

// ── Validación ──────────────────────────────────────────────────────────────

const FONDO = '#0d1117'
const luz = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
export const contraste = (hex: string) => (luz(hex) + 0.05) / (luz(FONDO) + 0.05)

const variableAjena = (t: string, permitidas: readonly string[] = []) => [...t.matchAll(/\{([^}]*)\}/g)].map((m) => m[1]).find((v) => !permitidas.includes(v))

/** El motivo por el que un valor no sirve, o vacío si está bien. */
export function problemaConfig(clave: ClaveConfig, v: unknown): string {
  const d = definicion(clave)
  const enRango = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && 'min' in d && n >= d.min && n <= d.max
  const rango = 'min' in d ? `Usa un número entero de ${d.min} a ${d.max}.` : ''
  switch (d.tipo) {
    case 'texto': {
      if (typeof v !== 'string') return 'Escribe un texto.'
      if (!v.trim() && !d.opcional) return 'No puede quedar vacío.'
      if (v.length > d.max) return `Máximo ${d.max} letras.`
      const ajena = variableAjena(v, d.variables)
      return ajena === undefined ? '' : `{${ajena}} no existe aquí.`
    }
    case 'color':
      if (typeof v !== 'string' || !/^#[0-9a-f]{6}$/.test(v)) return 'Elige un color.'
      return contraste(v) < 4.5 ? 'Muy oscuro: no se leería sobre el fondo.' : ''
    case 'numero':
      return enRango(v) ? '' : rango
    case 'si_no':
      return typeof v === 'boolean' ? '' : 'Elige sí o no.'
    case 'numeros':
      if (!Array.isArray(v) || v.length === 0) return 'Deja al menos una opción.'
      if (v.length > 6) return 'Máximo 6 opciones.'
      if (!v.every(enRango)) return rango
      return new Set(v).size < v.length ? 'Hay una opción repetida.' : ''
    case 'plantillas': {
      if (!Array.isArray(v) || v.length === 0) return 'Deja al menos un mensaje.'
      if (v.length > 4) return 'Máximo 4 mensajes.'
      for (const p of v as Partial<Plantilla>[]) {
        if (!p.titulo?.trim() || !p.texto?.trim()) return 'Cada mensaje lleva título y texto.'
        if (p.titulo.length > 24 || p.texto.length > 300) return 'Un mensaje es muy largo.'
        const ajena = variableAjena(p.texto, d.variables)
        if (ajena !== undefined) return `{${ajena}} no existe aquí.`
      }
      return new Set((v as Plantilla[]).map((p) => p.titulo)).size < v.length ? 'Hay dos mensajes con el mismo título.' : ''
    }
  }
}

/** Quita espacios de sobra y ordena las listas de números, para guardar siempre igual. */
export function limpiar(clave: ClaveConfig, v: ValorConfig): ValorConfig {
  const { tipo } = definicion(clave)
  if (tipo === 'texto') return (v as string).trim()
  if (tipo === 'numeros') return [...(v as number[])].sort((a, b) => a - b)
  if (tipo === 'plantillas') return (v as Plantilla[]).map((p) => ({ titulo: p.titulo.trim(), texto: p.texto.trim() }))
  return v
}

/** El valor en palabras, para la vista previa y la bitácora. */
export function mostrar(clave: ClaveConfig, v: ValorConfig): string {
  const d = definicion(clave)
  const conUnidad = (n: number) => { const u = 'unidad' in d ? d.unidad : undefined; return !u ? String(n) : u === '$' ? `$${n}` : u === '%' ? `${n}%` : `${n} ${u}` }
  switch (d.tipo) {
    case 'texto': return (v as string) || 'Vacío'
    case 'color': return v as string
    case 'numero': return conUnidad(v as number)
    case 'si_no': return v ? 'Sí' : 'No'
    case 'numeros': return (v as number[]).map(conUnidad).join(', ')
    case 'plantillas': return (v as Plantilla[]).map((p) => p.titulo).join(', ')
  }
}

// ── Lecturas compartidas ────────────────────────────────────────────────────

export const metodosDe = (c: Config): Metodo[] => METODOS.filter((m) => c[`acceso.${m}`])

/** Lo que no se puede ver en una sola clave: siempre tiene que quedar una forma de entrar. */
export const problemaConjunto = (c: Config) => (metodosDe(c).length ? '' : 'Deja al menos una forma de entrar')

/** Un anticipo por debajo del mínimo general sube hasta él. */
export const anticipoPct = (c: Config, deLaCancha: number) => Math.max(deLaCancha, c['precios.anticipo_minimo'])

export function anticiposPosibles(c: Config): number[] {
  const minimo = c['precios.anticipo_minimo']
  const lista = c['precios.anticipos'].filter((n) => n >= minimo)
  return lista.length ? lista : [minimo]
}

export function coloresDe(c: Config, rol: 'jugador' | 'anfitrion' | 'admin'): [string, string] {
  const k = ({ jugador: 'jugador', anfitrion: 'canchero', admin: 'creador' } as const)[rol]
  return [c[`marca.color_${k}`], c[`marca.color_${k}_2`]]
}
