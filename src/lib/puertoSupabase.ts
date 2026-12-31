import { createClient } from '@supabase/supabase-js'
import { METODOS, NOMBRE_PROVEEDOR, ROL_DE, type Cuenta, type Destino, type Metodo, type Puerto } from './sesion'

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
  const conLimite: typeof fetch = (entrada, opciones) => {
    const limite = AbortSignal.timeout(LIMITE_MS)
    return fetch(entrada, { ...opciones, signal: opciones?.signal ? AbortSignal.any([opciones.signal, limite]) : limite })
  }
  const sb = createClient(url, clave, {
    // PKCE vuelve con ?code= y no pisa la navegación por #/. La vuelta se canjea a mano para poder explicar los errores.
    auth: { flowType: 'pkce', detectSessionInUrl: false, storageKey: 'cancha:sesion' },
    global: { fetch: conLimite },
  })
  /** Vuelve a la raíz de la app, dentro del alcance del manifest, para que en el teléfono abra la app instalada. */
  const regreso = new URL(import.meta.env.BASE_URL, location.origin).href
  const aDonde = (d: Destino) => ('correo' in d ? { email: d.correo } : { phone: d.telefono })

  return {
    simulado: false,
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
      // Se pregunta antes de salir: instalada como app no hay barra ni botón para volver de una página de error.
      const r = await conLimite(`${url}/auth/v1/settings`, { headers: { apikey: clave } })
      if (!r.ok) throw Object.assign(new Error('settings'), { status: r.status })
      const { external } = (await r.json()) as { external?: Record<string, boolean> }
      if (!external?.[p]) throw Object.assign(new Error(`${NOMBRE_PROVEEDOR[p]} apagado`), { code: 'provider_disabled' })
      const { data } = revisar(await sb.auth.signInWithOAuth({ provider: p, options: { redirectTo: regreso, skipBrowserRedirect: true } }))
      if (!data.url) throw new Error('sin dirección')
      location.assign(data.url)
    },
    async conClave(email, password) {
      revisar(await sb.auth.signInWithPassword({ email, password }))
    },
    async crearCuenta(email, password) {
      const { data } = revisar(await sb.auth.signUp({ email, password, options: { emailRedirectTo: regreso } }))
      if (data.session) return 'dentro'
      // Supabase no dice que el correo ya existe; lo muestra con una lista de identidades vacía.
      if (data.user?.identities?.length === 0) throw Object.assign(new Error('existe'), { code: 'user_already_exists' })
      return 'codigo'
    },
    async pedirCodigo(d) {
      revisar(await sb.auth.signInWithOtp('correo' in d ? { email: d.correo, options: { emailRedirectTo: regreso } } : { phone: d.telefono }))
    },
    async verificarCodigo(d, token) {
      const a = aDonde(d)
      revisar(await sb.auth.verifyOtp('email' in a ? { email: a.email!, token, type: 'email' } : { phone: a.phone!, token, type: 'sms' }))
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
