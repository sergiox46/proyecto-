import { ArrowLeft, Mail, MessageCircle, WifiOff } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { CampoTelefono, usarTelefono } from '../components/CampoTelefono'
import { ConEmoji } from '../components/Emoji'
import { IconoFacebook, IconoGoogle, Logo } from '../components/Marca'
import { Boton, Campo, ENTRADA, Opciones } from '../components/ui'
import { useRed } from '../lib/red'
import { CLAVE_MIN, codigoValido, correoValido, mensajeDe, SIN_SENAL, type Destino, type Metodo, type Proveedor } from '../lib/sesion'
import { aInternacional } from '../lib/telefono'
import { elPuerto, esSimulada, PENDIENTE, useMetodos } from '../state/sesion'

type Paso = 'inicio' | 'correo' | 'telefono' | 'codigo'

/** Un código pedido hace poco. Se guarda porque al ir a leer el mensaje el teléfono puede cerrar la app. */
interface Pendiente {
  destino: Destino
  en: number
}
const DURA_MS = 10 * 60_000
const REENVIO_S = 60

function leerPendiente(): Pendiente | null {
  try {
    const p = JSON.parse(localStorage.getItem(PENDIENTE) ?? 'null') as Pendiente | null
    return p && Date.now() - p.en < DURA_MS && ('correo' in p.destino || 'telefono' in p.destino) ? p : null
  } catch {
    return null
  }
}
function guardarPendiente(p: Pendiente | null) {
  try {
    if (p) localStorage.setItem(PENDIENTE, JSON.stringify(p))
    else localStorage.removeItem(PENDIENTE)
  } catch {
    /* sin almacenamiento */
  }
}

const METODO: Record<Metodo, { texto: string; icono: ReactNode }> = {
  google: { texto: 'Continuar con Google', icono: <IconoGoogle /> },
  facebook: { texto: 'Continuar con Facebook', icono: <IconoFacebook /> },
  correo: { texto: 'Entrar con Correo electrónico', icono: <Mail size={24} aria-hidden className="shrink-0 text-acento" /> },
  telefono: { texto: 'Entrar con WhatsApp', icono: <MessageCircle size={24} aria-hidden className="shrink-0 text-acento" /> },
}

/** Primera pantalla sin sesión. No monta nada de la app: ni barra, ni canchas, ni sus datos. */
export function Acceso({ aviso }: { aviso?: string }) {
  const metodos = useMetodos()
  const { enLinea } = useRed()
  const [pendiente, setPendiente] = useState(leerPendiente)
  const [paso, setPaso] = useState<Paso>(pendiente ? 'codigo' : 'inicio')
  const [ocupado, setOcupado] = useState<string>()
  const [error, setError] = useState(aviso ?? '')
  const enCurso = useRef(false)

  /** Una acción a la vez. Si sale bien, la pantalla queda ocupada hasta que se abre la app. */
  const intentar = useCallback(async (nombre: string, accion: () => Promise<'sigue' | void>) => {
    if (enCurso.current) return
    if (!navigator.onLine) return setError(SIN_SENAL)
    enCurso.current = true
    setOcupado(nombre)
    setError('')
    try {
      if ((await accion()) !== 'sigue') return
    } catch (e) {
      setError(mensajeDe(e, navigator.onLine))
    }
    enCurso.current = false
    setOcupado(undefined)
  }, [])

  const cambiar = (p: Paso) => {
    setError('')
    // El botón atrás del teléfono vuelve a la lista en vez de cerrar la app.
    if (paso === 'inicio') history.pushState({ acceso: true }, '')
    setPaso(p)
  }
  const inicio = useCallback(() => {
    guardarPendiente(null)
    setPendiente(null)
    setError('')
    setPaso('inicio')
  }, [])
  const volver = () => (history.state?.acceso ? history.back() : inicio())

  useEffect(() => {
    // Si se vuelve de Google con el botón atrás, el navegador puede mostrar la página tal como se dejó.
    const alMostrar = (e: PageTransitionEvent) => {
      if (!e.persisted) return
      enCurso.current = false
      setOcupado(undefined)
    }
    window.addEventListener('popstate', inicio)
    window.addEventListener('pageshow', alMostrar)
    return () => {
      window.removeEventListener('popstate', inicio)
      window.removeEventListener('pageshow', alMostrar)
    }
  }, [inicio])

  const recordar = (destino: Destino) => {
    const p = { destino, en: Date.now() }
    guardarPendiente(p)
    setPendiente(p)
    setPaso('codigo')
    setError('')
  }
  const pedirCodigo = (destino: Destino) => intentar('codigo', async () => {
    await elPuerto().pedirCodigo(destino)
    recordar(destino)
    return 'sigue'
  })
  const elegir = (m: Metodo) => (m === 'correo' || m === 'telefono' ? cambiar(m) : intentar(m, () => elPuerto().conProveedor(m as Proveedor)))

  return (
    <main className="relative mx-auto flex min-h-dvh max-w-md flex-col overflow-hidden px-5 pt-[calc(1rem+env(safe-area-inset-top))] pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
      {paso === 'inicio' ? (
        <>
          <Cesped />
          <header className="relative flex flex-1 flex-col items-center justify-center gap-5 py-8 text-center">
            <span className="grid size-24 place-items-center rounded-3xl border border-linea bg-tarjeta"><Logo className="size-16" /></span>
            <div className="space-y-2">
              <h1 className="titular text-3xl"><ConEmoji>Entra a la cancha ⚽</ConEmoji></h1>
              <p className="text-tenue">Reserva, reta y juega con tu gente.</p>
            </div>
          </header>
          <div className="relative space-y-3">
            <Mensaje texto={error} enLinea={enLinea} />
            {metodos.map((m) => (
              <Boton key={m} estilo="suave" disabled={Boolean(ocupado)} onClick={() => elegir(m)} className="pulso min-h-14 w-full justify-start! gap-4! bg-tarjeta! px-5! text-base">
                {METODO[m].icono}
                <span>{ocupado === m ? 'Abriendo…' : METODO[m].texto}</span>
              </Boton>
            ))}
            <p className="pt-2 text-center text-sm text-tenue">{esSimulada() ? 'Versión de prueba: las cuentas son simuladas.' : 'Si es tu primera vez, tu cuenta se crea sola.'}</p>
          </div>
        </>
      ) : (
        <>
          <button type="button" aria-label="Volver" onClick={volver} className="-ml-3 grid size-11 place-items-center"><ArrowLeft size={22} aria-hidden /></button>
          <div className="space-y-6 pt-4">
            {paso === 'correo' && <PorCorreo {...{ ocupado, intentar, pedirCodigo, recordar, error, enLinea }} />}
            {paso === 'telefono' && <PorTelefono {...{ ocupado, pedirCodigo, setError, error, enLinea }} />}
            {paso === 'codigo' && pendiente && <Codigo key={JSON.stringify(pendiente.destino)} {...{ pendiente, ocupado, intentar, pedirCodigo, volver, error, enLinea }} />}
          </div>
        </>
      )}
    </main>
  )
}

/** Círculo central y línea de media cancha, detrás del logo. */
function Cesped() {
  return (
    <svg aria-hidden viewBox="0 0 400 420" preserveAspectRatio="xMidYMin slice" className="pointer-events-none absolute inset-x-0 top-0 h-[60%] w-full text-acento opacity-15 [mask-image:linear-gradient(#000_45%,transparent)]" fill="none" stroke="currentColor" strokeWidth="2">
      <circle cx="200" cy="175" r="120" />
      <path d="M0 175h80M320 175h80M90 0v30h220V0M150 0v10h100V0" />
    </svg>
  )
}

function Mensaje({ texto, enLinea }: { texto: string; enLinea: boolean }) {
  const t = texto || (enLinea ? '' : 'Estás sin conexión. Para entrar necesitas señal.')
  return (
    <div role="alert">
      {t && (
        <p className="flex items-start gap-3 rounded-xl border border-peligro/40 bg-tarjeta px-4 py-3 text-sm">
          {!enLinea && <WifiOff size={17} aria-hidden className="mt-0.5 shrink-0 text-peligro" />}
          <span>{t}</span>
        </p>
      )}
    </div>
  )
}

type Intentar = (nombre: string, accion: () => Promise<'sigue' | void>) => Promise<void>
interface Comun {
  ocupado?: string
  error: string
  enLinea: boolean
}

const GRANDE = 'min-h-14 w-full text-base'

function PorCorreo({ ocupado, intentar, pedirCodigo, recordar, error, enLinea }: Comun & { intentar: Intentar; pedirCodigo: (d: Destino) => void; recordar: (d: Destino) => void }) {
  const [modo, setModo] = useState<'clave' | 'codigo'>('codigo')
  const [nueva, setNueva] = useState(false)
  const [correo, setCorreo] = useState('')
  const [clave, setClave] = useState('')
  const [falta, setFalta] = useState('')

  const enviar = (e: FormEvent) => {
    e.preventDefault()
    const c = correo.trim().toLowerCase()
    const problema = !correoValido(c) ? 'Escribe un correo completo, como nombre@correo.com.'
      : modo === 'clave' && nueva && clave.length < CLAVE_MIN ? `La contraseña lleva al menos ${CLAVE_MIN} letras o números.`
      : modo === 'clave' && !clave ? 'Escribe tu contraseña.' : ''
    setFalta(problema)
    if (problema) return
    if (modo === 'codigo') return pedirCodigo({ correo: c })
    void intentar('clave', async () => {
      if (!nueva) {
        try {
          return await elPuerto().conClave(c, clave)
        } catch (error) {
          if ((error as { code?: string }).code !== 'email_not_confirmed') throw error
          // La cuenta existe pero falta confirmar el correo: se manda otro código.
          await elPuerto().pedirCodigo({ correo: c })
          recordar({ correo: c })
          return 'sigue'
        }
      }
      if ((await elPuerto().crearCuenta(c, clave)) === 'dentro') return
      recordar({ correo: c })
      return 'sigue'
    })
  }

  return (
    <form onSubmit={enviar} noValidate className="space-y-5">
      <h1 className="titular text-2xl">Tu correo</h1>
      <Opciones etiqueta="Cómo entrar" valor={modo} opciones={[['codigo', 'Con un código'], ['clave', 'Con contraseña']]} alCambiar={(m) => { setModo(m); setFalta('') }} />
      <Campo etiqueta="Correo electrónico"><input type="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false} value={correo} onChange={(e) => setCorreo(e.target.value)} maxLength={254} className={ENTRADA} /></Campo>
      {modo === 'clave' && (
        <Campo etiqueta={nueva ? `Crea una contraseña (${CLAVE_MIN} o más)` : 'Contraseña'}><input type="password" autoComplete={nueva ? 'new-password' : 'current-password'} value={clave} onChange={(e) => setClave(e.target.value)} maxLength={72} className={ENTRADA} /></Campo>
      )}
      <Mensaje texto={falta || error} enLinea={enLinea} />
      <Boton type="submit" disabled={Boolean(ocupado)} className={GRANDE}>{ocupado ? 'Un momento…' : modo === 'codigo' ? 'MANDARME EL CÓDIGO' : nueva ? 'CREAR MI CUENTA' : 'ENTRAR'}</Boton>
      {modo === 'codigo' ? <p className="text-center text-sm text-tenue">Sirve también si es tu primera vez o si olvidaste tu contraseña.</p> : (
        <button type="button" onClick={() => { setNueva(!nueva); setFalta('') }} className="min-h-11 w-full text-sm font-semibold text-acento">{nueva ? 'Ya tengo cuenta' : 'Soy nuevo: crear mi cuenta'}</button>
      )}
    </form>
  )
}

function PorTelefono({ ocupado, pedirCodigo, setError, error, enLinea }: Comun & { pedirCodigo: (d: Destino) => void; setError: (t: string) => void }) {
  const [tel, setTel] = usarTelefono()
  const enviar = (e: FormEvent) => {
    e.preventDefault()
    const r = aInternacional(tel.local, tel.paisId)
    if ('problema' in r) return setError(r.problema)
    pedirCodigo({ telefono: r.numero })
  }
  return (
    <form onSubmit={enviar} noValidate className="space-y-5">
      <h1 className="titular text-2xl">Tu WhatsApp</h1>
      <CampoTelefono valor={tel} alCambiar={setTel} autoFocus />
      <Mensaje texto={error} enLinea={enLinea} />
      <Boton type="submit" disabled={Boolean(ocupado)} className={GRANDE}>{ocupado ? 'Un momento…' : 'MANDARME EL CÓDIGO'}</Boton>
      <p className="text-center text-sm text-tenue">Te llega por WhatsApp. El número debe tener WhatsApp activo.</p>
    </form>
  )
}

function Codigo({ pendiente, ocupado, intentar, pedirCodigo, volver, error, enLinea }: Comun & { pendiente: Pendiente; intentar: Intentar; pedirCodigo: (d: Destino) => void; volver: () => void }) {
  const { destino, en } = pendiente
  const [codigo, setCodigo] = useState('')
  const [falta, setFalta] = useState('')
  const [ahora, setAhora] = useState(Date.now)
  const quedan = Math.max(0, Math.ceil(REENVIO_S - (ahora - en) / 1000))
  useEffect(() => {
    const t = setInterval(() => setAhora(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])

  const enviar = (e: FormEvent) => {
    e.preventDefault()
    const problema = codigoValido(codigo) ? '' : 'Escribe todos los números del código.'
    setFalta(problema)
    if (!problema) void intentar('verificar', () => elPuerto().verificarCodigo(destino, codigo))
  }
  return (
    <form onSubmit={enviar} noValidate className="space-y-5">
      <div className="space-y-2">
        <h1 className="titular text-2xl">Escribe el código</h1>
        <p className="break-words text-tenue">Lo mandamos {'correo' in destino ? 'a' : 'por WhatsApp al'} <b className="text-texto">{'correo' in destino ? destino.correo : destino.telefono}</b>{'correo' in destino && '. Si no lo ves, busca en correo no deseado'}.</p>
      </div>
      <Campo etiqueta="Código">
        <input inputMode="numeric" autoComplete="one-time-code" autoFocus value={codigo} maxLength={12} onChange={(e) => setCodigo(e.target.value.replace(/\D/g, '').slice(0, 10))} className={`${ENTRADA} h-16! text-center text-3xl! font-bold tracking-[0.25em] tabular-nums`} />
      </Campo>
      {esSimulada() && <p className="text-sm text-tenue">Versión de prueba: el código es 123456.</p>}
      <Mensaje texto={falta || error} enLinea={enLinea} />
      <Boton type="submit" disabled={Boolean(ocupado)} className={GRANDE}>{ocupado ? 'Un momento…' : 'ENTRAR'}</Boton>
      <div className="flex flex-wrap justify-between gap-x-4">
        <button type="button" onClick={volver} className="min-h-11 text-sm font-semibold text-tenue">{'correo' in destino ? 'Cambiar correo' : 'Cambiar número'}</button>
        <button type="button" disabled={quedan > 0 || Boolean(ocupado)} onClick={() => pedirCodigo(destino)} className="min-h-11 text-sm font-semibold text-acento tabular-nums disabled:text-tenue">{quedan > 0 ? `Pedir otro en ${quedan} s` : 'Pedir otro código'}</button>
      </div>
    </form>
  )
}
