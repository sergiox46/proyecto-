import { MotionConfig } from 'framer-motion'
import { Component, lazy, Suspense, useEffect, type ReactNode } from 'react'
import { Arranque, Logo } from './components/Marca'
import { Boton } from './components/ui'
import { Acceso } from './screens/Acceso'
import { PrimerosDatos } from './screens/PrimerosDatos'
import { iniciar, reintentar, salir, useSesion } from './state/sesion'

/** La app se descarga aparte y solo con la sesión abierta: antes no hay barra, canchas ni datos que mostrar. */
const cargar = () => import('./Interior')
const Interior = lazy(cargar)

/** Decide qué se ve según la sesión. Es la única entrada a la app. */
export function Puerta() {
  const s = useSesion()
  useEffect(() => void iniciar(), [])
  useEffect(() => {
    // Mientras se llenan los datos se adelanta la descarga.
    if (s.fase === 'datos') cargar().catch(() => {})
  }, [s.fase])

  if (s.fase === 'dentro') {
    return (
      <SiFalla>
        <Suspense fallback={<Arranque />}>
          {/* Otra cuenta u otro rol empieza de cero, sin nada de la anterior. */}
          <Interior key={`${s.cuenta.id}:${s.cuenta.rol}`} cuenta={s.cuenta} />
        </Suspense>
      </SiFalla>
    )
  }
  return (
    <MotionConfig reducedMotion="user">
      {s.fase === 'cargando' && <Arranque />}
      {s.fase === 'fuera' && <Acceso aviso={s.aviso} />}
      {s.fase === 'datos' && <PrimerosDatos cuenta={s.cuenta} />}
      {s.fase === 'cerrada' && <Parada titulo="Todavía no abrimos" texto="Estamos preparando las cuentas. Vuelve pronto." />}
      {s.fase === 'detenida' && (
        <Parada titulo={s.motivo === 'senal' ? 'Sin señal' : 'No pudimos abrir tu perfil'} texto={s.motivo === 'senal' ? 'No pudimos comprobar tu sesión. Inténtalo cuando tengas mejor señal.' : 'Tu sesión está bien, pero algo falló de nuestro lado. Inténtalo en un momento.'}>
          <Boton className="min-h-14 w-full text-base" onClick={reintentar}>REINTENTAR</Boton>
          <Boton estilo="suave" className="min-h-14 w-full" onClick={() => void salir()}>USAR OTRA CUENTA</Boton>
        </Parada>
      )}
    </MotionConfig>
  )
}

function Parada({ titulo, texto, children }: { titulo: string; texto: string; children?: ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col items-center justify-center gap-6 px-5 text-center">
      <Logo className="size-20" />
      <div className="space-y-2">
        <h1 className="titular text-2xl">{titulo}</h1>
        <p className="text-tenue">{texto}</p>
      </div>
      {children && <div className="w-full space-y-3">{children}</div>}
    </main>
  )
}

/** Con mala señal la descarga de la app puede cortarse. */
class SiFalla extends Component<{ children: ReactNode }, { fallo: boolean }> {
  state = { fallo: false }
  static getDerivedStateFromError = () => ({ fallo: true })
  render() {
    if (!this.state.fallo) return this.props.children
    return (
      <Parada titulo="No se pudo abrir la app" texto="Revisa tu señal y vuelve a intentarlo.">
        <Boton className="min-h-14 w-full text-base" onClick={() => location.reload()}>REINTENTAR</Boton>
      </Parada>
    )
  }
}
