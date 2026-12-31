import { createClient } from '@supabase/supabase-js'
import { origenesDe, regresoSeguro, salidaSegura } from './regreso'
import { METODOS, NOMBRE_PROVEEDOR, ROL_DE, type Cuenta, type Metodo, type PuertaPanel, type Puerto, type RespuestaPin } from './sesion'

/** Con mala señal es mejor avisar que dejar la pantalla esperando. */
const LIMITE_MS = 20_000

interface Fila {
  id: string; rol: string; nombre: string; telefono: string | null; zona: string | null; avatar_url: string | null; edad: number | null
  xp: number; racha: number; partidos_jugados: number; partidos_ganados: number; created_at: string
}

const enCuenta = (f: Fila): Cuenta => ({
  id: f.id, rol: ROL_DE[f.rol] ?? 'jugador', nombre: f.nombre, telefono: f.telefono ?? undefined, zona: f.zona ?? undefined, avatarUrl: f.avatar_url ?? undefined, edad: f.edad ?? undefined,
  xp: f.xp, racha: f.racha, partidosJugados: f.partidos_jugados, partidosGanados: f.partidos_ganados, creadoEn: f.created_at,
})

/** Lanza el error de Supabase para que quien llama lo traduzca en un solo lugar. */
function revisar<T extends { error: unknown }>(r: T): T {
  if (r.error) throw r.error
  return r
}

export function abrirSupabase(url: string, clave: string): Puerto {
  // La sesión del panel vive solo en memoria: recargar o cerrar la página la pierde.
  let tokenPanel = ''
  const conLimite: typeof fetch = (entrada, opciones) => {
    const limite = AbortSignal.timeout(LIMITE_MS)
    const headers = new Headers(opciones?.headers)
    const destino = String(entrada instanceof Request ? entrada.url : entrada)
    if (tokenPanel && (destino.startsWith(`${url}/rest/`) || destino.startsWith(`${url}/storage/`))) headers.set('x-panel', tokenPanel)
    return fetch(entrada, { ...opciones, headers, signal: opciones?.signal ? AbortSignal.any([opciones.signal, limite]) : limite })
  }
  const sb = createClient(url, clave, {
    // PKCE vuelve con ?code= y no pisa la navegación por #/. La vuelta se canjea a mano para poder explicar los errores.
    auth: { flowType: 'pkce', detectSessionInUrl: false, storageKey: 'cancha:sesion' },
    global: { fetch: conLimite },
  })
  /** Vuelve a la raíz de la app, dentro del alcance del manifest, para que en el teléfono abra la app instalada. */
  const regreso = () => regresoSeguro(location.origin, import.meta.env.BASE_URL, origenesDe(import.meta.env.VITE_APP_URL))

  /** Llama a una Edge Function. El error trae el código que puso la función. */
  const funcion = async <T,>(nombre: string, cuerpo: object, conSesion = false): Promise<T> => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json', apikey: clave }
    if (conSesion) headers.Authorization = `Bearer ${revisar(await sb.auth.getSession()).data.session?.access_token ?? ''}`
    const r = await conLimite(`${url}/functions/v1/${nombre}`, { method: 'POST', headers, body: JSON.stringify(cuerpo) })
    const datos = (await r.json().catch(() => ({}))) as T & { codigo?: string; espera?: number; quedan?: number }
    if (!r.ok) throw Object.assign(new Error(datos.codigo ?? nombre), { code: datos.codigo, status: r.status, espera: datos.espera, quedan: datos.quedan })
    return datos
  }
  /** Contraseñas y códigos pasan por el servidor, que cuenta los intentos. */
  const entrar = async (cuerpo: object) => {
    revisar(await sb.auth.setSession(await funcion<{ access_token: string; refresh_token: string }>('entrar', cuerpo)))
  }

  let opciones: { nueva: boolean; datos: unknown } | null = null
  let cierres = 0
  const panel: PuertaPanel = {
    async pin(pin): Promise<RespuestaPin> {
      opciones = null
      try {
        const r = await funcion<{ registro: boolean; opciones: unknown }>('panel', { accion: 'pin', pin }, true)
        opciones = { nueva: r.registro, datos: r.opciones }
        return { bien: true, nueva: r.registro }
      } catch (e) {
        const { code, quedan, espera } = e as { code?: string; quedan?: number; espera?: number }
        if (code === 'incorrecto' || code === 'bloqueado' || code === 'sin_pin' || code === 'sin_permiso') return { bien: false, motivo: code, quedan, espera }
        throw e
      }
    },
    async huella() {
      const pedido = opciones
      opciones = null
      if (!pedido) return false
      const antes = cierres
      const { startAuthentication, startRegistration } = await import('@simplewebauthn/browser')
      const optionsJSON = pedido.datos as never
      const respuesta = await (pedido.nueva ? startRegistration({ optionsJSON }) : startAuthentication({ optionsJSON }))
      tokenPanel = (await funcion<{ token: string }>('panel', { accion: 'huella', respuesta }, true)).token
      // Se cerró el panel mientras el servidor contestaba: la sesión recién abierta también se borra.
      if (antes !== cierres) panel.cerrar()
      return antes === cierres
    },
    async latido() {
      return revisar(await sb.rpc('panel_latido')).data === true
    },
    cerrar() {
      cierres++
      opciones = null
      if (!tokenPanel) return
      const token = tokenPanel
      tokenPanel = ''
      sb.auth.getSession().then(({ data }) =>
        // keepalive: el pedido sale aunque la página ya se esté cerrando. Si no llega, vence solo.
        fetch(`${url}/rest/v1/rpc/panel_cerrar`, { method: 'POST', keepalive: true, headers: { apikey: clave, Authorization: `Bearer ${data.session?.access_token ?? ''}`, 'Content-Type': 'application/json', 'x-panel': token }, body: '{}' }),
      ).catch(() => {})
    },
  }

  return {
    simulado: false,
    panel,
    async metodos() {
      const { data } = revisar(await sb.from('app_config').select('key,value').like('key', 'acceso.%'))
      const apagados = new Set((data ?? []).filter((f) => f.value === false).map((f) => String(f.key).slice('acceso.'.length)))
      return METODOS.filter((m: Metodo) => !apagados.has(m))
    },
    async sesion() {
      const { data } = revisar(await sb.auth.getSession())
      return data.session?.user.id ?? null
    },
    async canjear(codigo) {
      revisar(await sb.auth.exchangeCodeForSession(codigo))
    },
    async conProveedor(p) {
      const redirectTo = regreso()
      // Se pregunta antes de salir: instalada como app no hay barra ni botón para volver de una página de error.
      const r = await conLimite(`${url}/auth/v1/settings`, { headers: { apikey: clave } })
      if (!r.ok) throw Object.assign(new Error('settings'), { status: r.status })
      const { external } = (await r.json()) as { external?: Record<string, boolean> }
      if (!external?.[p]) throw Object.assign(new Error(`${NOMBRE_PROVEEDOR[p]} apagado`), { code: 'provider_disabled' })
      const { data } = revisar(await sb.auth.signInWithOAuth({ provider: p, options: { redirectTo, skipBrowserRedirect: true } }))
      if (!data.url) throw new Error('sin dirección')
      location.assign(salidaSegura(data.url, url))
    },
    async conClave(email, password) {
      await entrar({ tipo: 'clave', correo: email, secreto: password })
    },
    async crearCuenta(email, password) {
      const { data } = revisar(await sb.auth.signUp({ email, password, options: { emailRedirectTo: regreso() } }))
      if (data.session) return 'dentro'
      // Supabase no dice que el correo ya existe; lo muestra con una lista de identidades vacía.
      if (data.user?.identities?.length === 0) throw Object.assign(new Error('existe'), { code: 'user_already_exists' })
      return 'codigo'
    },
    async pedirCodigo(d) {
      revisar(await sb.auth.signInWithOtp('correo' in d ? { email: d.correo, options: { emailRedirectTo: regreso() } } : { phone: d.telefono }))
    },
    async verificarCodigo(d, token) {
      await entrar({ tipo: 'codigo', ...d, secreto: token })
    },
    async perfil() {
      // El teléfono y la edad solo salen por esta función, y solo para su dueño.
      const { data } = revisar(await sb.rpc('perfil_completo'))
      const fila = (data as Fila[] | null)?.[0]
      return fila ? enCuenta(fila) : null
    },
    async guardarPerfil(id, d) {
      revisar(await sb.from('profiles').update({ nombre: d.nombre, zona: d.zona ?? null, telefono: d.telefono ?? null, edad: d.edad ?? null }).eq('id', id).select('id').single())
    },
    async salir() {
      panel.cerrar()
      // Solo este teléfono, y funciona aunque no haya señal.
      await sb.auth.signOut({ scope: 'local' })
    },
    alCambiar(f) {
      sb.auth.onAuthStateChange((evento, sesion) => {
        if (evento === 'SIGNED_OUT') setTimeout(f, 0, null)
        // Supabase pide no usar el cliente dentro de este aviso, por eso se deja para después.
        else if (evento === 'SIGNED_IN' && sesion) setTimeout(f, 0, sesion.user.id)
      })
    },
  }
}
