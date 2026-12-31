import { Fingerprint, LockKeyhole, LogOut, ShieldCheck } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { Boton } from '../components/ui'
import { accesoDisponible, biometriaRegistrada, guardarIntentos, hayBiometria, leerIntentos, pedirBiometria, pinCorrecto, trasFallo } from '../lib/acceso'
import { PRUEBAS } from '../lib/pruebas'
import { ir, useRuta } from '../lib/ruta'
import { useApp } from '../state/app'
import { PanelCreador } from './PanelCreador'

type Fase = 'pin' | 'biometria' | 'abierto'

/**
 * Puerta del panel del creador. La sesión vive solo en esta pantalla y en memoria:
 * se cierra al cambiar de pestaña, salir, minimizar o recargar.
 */
export default function AccesoCreador() {
  const { config, hacer } = useApp()
  const minutos = config['seguridad.sesion_min']
  const enPanel = useRuta().pestana === 'reservas'
  const [fase, setFase] = useState<Fase>('pin')
  // Cada cierre cambia el turno: una comprobación que termine después ya no abre nada.
  const turno = useRef(0)
  const actual = useRef<Fase>('pin')
  const pidiendo = useRef(false)
  // Vuelve a montar los pasos, para que no quede nada escrito ni a medias.
  const [sesion, setSesion] = useState(0)

  const pasar = useCallback((f: Fase) => {
    actual.current = f
    setFase(f)
  }, [])
  const cerrar = useCallback(
    (motivo: string) => {
      turno.current++
      setSesion(turno.current)
      if (actual.current === 'abierto') hacer({ tipo: 'acceso', entro: true, resumen: `Se cerró el panel: ${motivo}` })
      pasar('pin')
    },
    [hacer, pasar],
  )

  useEffect(() => {
    if (!enPanel) cerrar('cambió de pestaña')
  }, [enPanel, cerrar])

  useEffect(() => {
    // Se borra al instante para que tampoco salga en la vista previa de apps recientes.
    const alOcultar = () => {
      // El propio aviso de huella puede tapar la página en algunos teléfonos; al volver se comprueba que esté visible.
      if (document.hidden && !pidiendo.current) flushSync(() => cerrar('minimizó la app'))
    }
    const alSalir = () => flushSync(() => cerrar('salió de la app'))
    document.addEventListener('visibilitychange', alOcultar)
    window.addEventListener('pagehide', alSalir)
    return () => {
      document.removeEventListener('visibilitychange', alOcultar)
      window.removeEventListener('pagehide', alSalir)
    }
  }, [cerrar])

  // Sin uso, la sesión caduca. Se mira la hora y no solo el temporizador, que se retrasa con el equipo dormido.
  useEffect(() => {
    if (fase === 'pin') return
    let ultimo = Date.now()
    const usar = () => {
      ultimo = Date.now()
    }
    const eventos = ['pointerdown', 'keydown', 'wheel', 'touchmove'] as const
    eventos.forEach((e) => window.addEventListener(e, usar, { passive: true }))
    const t = setInterval(() => Date.now() - ultimo >= minutos * 60_000 && cerrar('pasó el tiempo sin uso'), 1000)
    return () => {
      clearInterval(t)
      eventos.forEach((e) => window.removeEventListener(e, usar))
    }
  }, [fase, minutos, cerrar])

  if (!enPanel) return null
  if (fase === 'abierto') {
    return (
      <PanelCreador
        salir={
          <Boton estilo="suave" icono={LogOut} onClick={() => { cerrar('tocó Salir'); ir('perfil') }}>SALIR</Boton>
        }
      />
    )
  }
  return (
    <div className="mx-auto flex max-w-xs flex-col items-center gap-6 pt-8 text-center">
      <ol aria-label="Pasos" className="flex w-full items-center gap-2 text-xs">
        {['PIN', 'Biometría'].map((t, i) => {
          const listo = fase === 'biometria' ? i <= 1 : i === 0
          return <li key={t} aria-current={(fase === 'pin' ? 0 : 1) === i ? 'step' : undefined} className={`flex-1 border-t-3 pt-1.5 ${listo ? 'border-acento text-acento' : 'border-linea text-tenue'}`}>{i + 1}. {t}</li>
        })}
      </ol>
      {!accesoDisponible() ? (
        <Bloqueado />
      ) : fase === 'pin' ? (
        <PasoPin key={sesion} turno={turno} alPasar={() => pasar('biometria')} />
      ) : (
        <PasoBiometria key={sesion} turno={turno} pidiendo={pidiendo} alPasar={(como) => { hacer({ tipo: 'acceso', entro: true, resumen: `Entró al panel con PIN ${como}` }); pasar('abierto') }} />
      )}
      <p className="text-sm text-tenue">La sesión se cierra al cambiar de pestaña, salir, minimizar o tras {minutos} min sin uso.</p>
    </div>
  )
}

function Bloqueado() {
  return (
    <div className="space-y-3">
      <LockKeyhole size={40} aria-hidden className="mx-auto text-acento" />
      <h1 className="titular text-xl">Panel no disponible</h1>
      <p className="text-tenue">{PRUEBAS ? 'Abre la app con https o en localhost. Sin conexión segura no se puede comprobar el PIN.' : 'El acceso se activa cuando la app esté conectada al servidor.'}</p>
    </div>
  )
}

function PasoPin({ turno, alPasar }: { turno: React.RefObject<number>; alPasar: () => void }) {
  const { config, hacer } = useApp()
  const [pin, setPin] = useState('')
  const [error, setError] = useState('')
  const [revisando, setRevisando] = useState(false)
  const [intentos, setIntentos] = useState(leerIntentos)
  const [reloj, setReloj] = useState(Date.now)
  const espera = Math.ceil((intentos.hasta - reloj) / 1000)

  useEffect(() => {
    if (intentos.hasta <= Date.now()) return
    const t = setInterval(() => setReloj(Date.now()), 1000)
    return () => clearInterval(t)
  }, [intentos])

  const cambiar = async (valor: string) => {
    const limpio = valor.replace(/\D/g, '').slice(0, 6)
    setPin(limpio)
    if (limpio.length < 6 || revisando) return
    // Se lee de nuevo por si otra ventana ya gastó los intentos.
    const previos = leerIntentos()
    if (previos.hasta > Date.now()) return setIntentos(previos)
    const mio = turno.current
    setRevisando(true)
    setError('')
    const bien = await pinCorrecto(limpio)
    if (mio !== turno.current) return
    setRevisando(false)
    setPin('')
    const siguiente = bien ? { fallos: 0, hasta: 0 } : trasFallo(previos, Date.now(), config['seguridad.intentos_pin'], config['seguridad.espera_pin'])
    guardarIntentos(siguiente)
    setIntentos(siguiente)
    setReloj(Date.now())
    if (bien) return alPasar()
    hacer({ tipo: 'acceso', entro: false, resumen: 'PIN incorrecto en el panel del creador' })
    const quedan = config['seguridad.intentos_pin'] - siguiente.fallos
    setError(quedan > 0 ? `PIN incorrecto. ${quedan === 1 ? 'Queda 1 intento' : `Quedan ${quedan} intentos`}.` : 'PIN incorrecto.')
  }

  return (
    <div className="w-full space-y-4">
      <LockKeyhole size={40} aria-hidden className="mx-auto text-acento" />
      <h1 className="titular text-xl">Panel del creador</h1>
      <label className="block space-y-2">
        <span className="text-tenue">PIN de 6 dígitos</span>
        <input
          type="password" inputMode="numeric" autoComplete="off" autoFocus value={pin} disabled={espera > 0} readOnly={revisando} onChange={(e) => cambiar(e.target.value)}
          className="titular h-20 w-full rounded-2xl border border-linea bg-tarjeta text-center text-4xl! tracking-[0.3em]! focus:border-acento focus:outline-none disabled:opacity-40"
        />
      </label>
      <p role="alert" className={`min-h-6 text-sm ${revisando ? 'text-tenue' : 'text-peligro'}`}>
        {revisando ? 'Comprobando…' : espera > 0 ? `Demasiados intentos. Espera ${espera >= 60 ? `${Math.ceil(espera / 60)} min` : `${espera} s`}.` : error}
      </p>
    </div>
  )
}

function PasoBiometria({ turno, pidiendo, alPasar }: { turno: React.RefObject<number>; pidiendo: React.RefObject<boolean>; alPasar: (como: string) => void }) {
  const { perfil, hacer } = useApp()
  const [hay, setHay] = useState<boolean>()
  const [fallo, setFallo] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const nueva = !biometriaRegistrada()

  useEffect(() => {
    let vivo = true
    hayBiometria().then((si) => vivo && setHay(si))
    return () => {
      vivo = false
    }
  }, [])

  const pedir = async () => {
    const mio = turno.current
    setOcupado(true)
    setFallo(false)
    pidiendo.current = true
    const bien = await pedirBiometria(perfil).catch(() => false)
    pidiendo.current = false
    if (mio !== turno.current) return
    setOcupado(false)
    if (bien && !document.hidden) return alPasar('y biometría')
    if (!bien) hacer({ tipo: 'acceso', entro: false, resumen: 'La biometría no se completó en el panel del creador' })
    setFallo(true)
  }

  return (
    <div className="w-full space-y-4">
      <Fingerprint size={48} aria-hidden className="mx-auto text-acento2" />
      <h1 className="titular text-xl">{nueva ? 'Registra tu huella o rostro' : 'Confirma que eres tú'}</h1>
      <p className="text-tenue">
        {hay === false ? 'Este equipo no tiene huella, rostro ni bloqueo de pantalla disponible.' : fallo ? 'No se completó. Inténtalo otra vez.' : nueva ? 'Queda guardada en este teléfono. La app nunca la recibe.' : 'Usa tu huella, tu rostro o el bloqueo del teléfono.'}
      </p>
      {hay && <Boton icono={Fingerprint} disabled={ocupado} className="min-h-14 w-full text-base" onClick={pedir}>{ocupado ? 'Esperando…' : nueva ? 'REGISTRAR Y ENTRAR' : 'USAR BIOMETRÍA'}</Boton>}
      {PRUEBAS && (hay === false || fallo) && (
        <div className="space-y-2 rounded-2xl border border-alerta/55 bg-alerta/10 p-4">
          <p className="text-sm text-alerta">Entorno de pruebas. En la versión real este paso no se puede saltar.</p>
          <Boton estilo="suave" icono={ShieldCheck} className="w-full" onClick={() => alPasar('sin biometría (entorno de pruebas)')}>ENTRAR EN MODO PRUEBA</Boton>
        </div>
      )}
    </div>
  )
}
