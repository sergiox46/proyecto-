import { METODOS, SIN_NOMBRE, type Cuenta, type Metodo, type Puerto } from './sesion'

/** Cuentas simuladas para probar sin servidor. La versión publicada no las incluye. */

const CLAVE = 'cancha:cuenta-prueba'
const CODIGO = '123456'
const espera = () => new Promise((r) => setTimeout(r, 350))
const falla = (code: string) => Object.assign(new Error(code), { code })
const conRed = async () => {
  await espera()
  if (!navigator.onLine) throw new TypeError('Failed to fetch')
}

let memoria: Cuenta | null = null
function leer(): Cuenta | null {
  try {
    return JSON.parse(localStorage.getItem(CLAVE) ?? 'null') as Cuenta | null
  } catch {
    return memoria
  }
}
function guardar(c: Cuenta | null) {
  memoria = c
  try {
    if (c) localStorage.setItem(CLAVE, JSON.stringify(c))
    else localStorage.removeItem(CLAVE)
  } catch {
    /* sin almacenamiento: dura hasta recargar */
  }
}

export function abrirDemo(): Puerto {
  let avisar: (id: string | null) => void = () => {}
  const entrar = (d: Partial<Cuenta> = {}) => {
    guardar({ id: 'prueba', rol: 'jugador', nombre: SIN_NOMBRE, xp: 0, racha: 0, partidosJugados: 0, partidosGanados: 0, creadoEn: new Date().toISOString(), ...d })
    avisar('prueba')
  }
  return {
    simulado: true,
    // Los que apagó el panel de prueba quedan guardados en el teléfono (state/sesion.ts).
    metodos: async () => {
      try {
        const v = localStorage.getItem('cancha:metodos')
        return v ? METODOS.filter((m: Metodo) => v.split(',').includes(m)) : [...METODOS]
      } catch {
        return [...METODOS]
      }
    },
    sesion: async () => leer()?.id ?? null,
    canjear: async () => { throw falla('flow_state_not_found') },
    conProveedor: async () => { await conRed(); entrar({ nombre: 'Sergio' }) },
    conClave: async () => { await conRed(); entrar() },
    crearCuenta: async () => { await conRed(); return 'codigo' },
    pedirCodigo: conRed,
    verificarCodigo: async (d, codigo) => {
      await conRed()
      if (codigo !== CODIGO) throw falla('otp_expired')
      entrar('telefono' in d ? { telefono: d.telefono } : {})
    },
    perfil: async () => leer(),
    guardarPerfil: async (_, d) => { await conRed(); const c = leer(); if (c) guardar({ ...c, ...d }) },
    salir: async () => { guardar(null); avisar(null) },
    alCambiar: (f) => { avisar = f },
  }
}
