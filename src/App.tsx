import { AnimatePresence, motion, MotionConfig } from 'framer-motion'
import { WifiOff } from 'lucide-react'
import { lazy, Suspense, useRef, type ReactNode } from 'react'
import { BarraInferior } from './components/BarraInferior'
import { PESTANAS, useRuta, type Ruta } from './lib/ruta'
import { HiloChat, ListaChats } from './screens/Chat'
import { InicioJugador } from './screens/InicioJugador'
import { Perfil } from './screens/Perfil'
import { DetalleTurno, MoverPorLluvia, ReservaDePalabra, ValidarCodigo } from './sheets/Canchero'
import { AgregarCancha, Clientes, Ofertas, Pagos, Precios } from './sheets/CancheroNegocio'
import { Membresias, PaseMembresia, ReglasDeMembresia } from './sheets/CancheroMembresias'
import { AdquirirMembresia, EscanearMembresia } from './sheets/Membresia'
import { Apartado } from './sheets/Apartado'
import { EditarPerfil } from './sheets/EditarPerfil'
import { Fichajes, PedirRefuerzo } from './sheets/Fichajes'
import { PublicarReto, Retas } from './sheets/Retas'
import { Reservar } from './sheets/Reservar'
import { useApp } from './state/app'
import { useChats } from './state/chats'
import type { Perfil as TipoPerfil, Rol } from './types/app'

/** Se descargan aparte: el jugador no los necesita. */
const PanelCanchero = lazy(() => import('./screens/PanelCanchero').then((m) => ({ default: m.PanelCanchero })))
const AccesoCreador = lazy(() => import('./screens/AccesoCreador'))

const INICIO: Record<Rol, () => ReactNode> = { jugador: InicioJugador, anfitrion: () => <Suspense><PanelCanchero /></Suspense>, admin: () => <Suspense><AccesoCreador /></Suspense> }

function hojaDe({ pestana, vista, id }: Ruta, perfil: TipoPerfil): ReactNode {
  if (pestana === 'perfil' && vista === 'editar') return <EditarPerfil />
  if (pestana === 'perfil' && vista === 'escanear' && perfil.rol === 'jugador') return <EscanearMembresia />
  if (pestana !== 'reservas') return null
  if (perfil.rol === 'jugador') {
    if (vista === 'reservar') return <Reservar canchaId={id} />
    if (vista === 'apartado') return <Apartado id={id} />
    if (vista === 'membresia') return <AdquirirMembresia canchaId={id} />
    if (vista === 'retas') return <Retas inicial={id} />
    if (vista === 'reta') return <PublicarReto />
    if (vista === 'fichajes') return <Fichajes perfil={perfil} inicial={id} />
    if (vista === 'refuerzo') return <PedirRefuerzo perfil={perfil} retaId={id} />
  }
  if (perfil.rol === 'anfitrion') {
    if (vista === 'turno') return <DetalleTurno clave={id} />
    if (vista === 'nueva') return <ReservaDePalabra clave={id} />
    if (vista === 'codigo') return <ValidarCodigo />
    if (vista === 'lluvia') return <MoverPorLluvia clave={id} />
    if (vista === 'pagos') return <Pagos />
    if (vista === 'ofertas') return <Ofertas />
    if (vista === 'clientes') return <Clientes />
    if (vista === 'precios') return <Precios />
    if (vista === 'membresias') return <Membresias />
    if (vista === 'pase') return <PaseMembresia id={id} />
    if (vista === 'reglas') return <ReglasDeMembresia />
    if (vista === 'cancha') return <AgregarCancha />
  }
  return null
}

const desplazar = {
  entra: (d: number) => ({ x: d * 36, opacity: 0 }),
  quieta: { x: 0, opacity: 1 },
  sale: (d: number) => ({ x: d * -36, opacity: 0 }),
}

export function App() {
  const ruta = useRuta()
  const { rol, perfil, lite, enLinea, aviso } = useApp()
  const { chats } = useChats()
  const hoja = hojaDe(ruta, perfil)
  const hilo = ruta.pestana === 'chat' ? chats.find((c) => c.id === ruta.vista) : undefined
  const Inicio = INICIO[rol]

  // La pantalla entra desde el lado de la pestaña pulsada; un chat entra por la derecha.
  const posicion = PESTANAS.indexOf(ruta.pestana) + (hilo ? 0.5 : 0)
  const paso = useRef({ actual: posicion, sentido: 1 })
  if (paso.current.actual !== posicion) paso.current = { actual: posicion, sentido: posicion > paso.current.actual ? 1 : -1 }
  const sentido = paso.current.sentido

  return (
    <MotionConfig reducedMotion={lite ? 'always' : 'user'}>
      <div className="relative mx-auto flex h-dvh max-w-md flex-col overflow-hidden sm:border-x sm:border-linea">
        <div inert={Boolean(hoja)} className="flex min-h-0 flex-1 flex-col">
          {!enLinea && (
            <p role="status" className="flex shrink-0 items-center justify-center gap-2 bg-relieve px-4 pt-[calc(0.5rem+env(safe-area-inset-top))] pb-2 text-sm">
              <WifiOff size={15} aria-hidden /> Sin conexión. Modo lite activo.
            </p>
          )}
          <div className="relative min-h-0 flex-1">
            <AnimatePresence initial={false} mode="popLayout" custom={sentido}>
              <motion.main
                key={hilo ? `chat-${hilo.id}` : `${ruta.pestana}-${rol}`}
                custom={sentido}
                variants={desplazar}
                initial="entra"
                animate="quieta"
                exit="sale"
                transition={{ duration: lite ? 0 : 0.2, ease: [0.2, 0.8, 0.2, 1] }}
                className="absolute inset-0 overflow-x-hidden overflow-y-auto"
              >
                {hilo ? (
                  <HiloChat conversacion={hilo} />
                ) : (
                  <div className={`px-4 pb-8 ${enLinea ? 'pt-[calc(1.25rem+env(safe-area-inset-top))]' : 'pt-5'}`}>
                    {ruta.pestana === 'reservas' && <Inicio />}
                    {ruta.pestana === 'chat' && <ListaChats />}
                    {ruta.pestana === 'perfil' && <Perfil />}
                  </div>
                )}
              </motion.main>
            </AnimatePresence>
          </div>
          <BarraInferior actual={ruta.pestana} />
        </div>

        <AnimatePresence>{hoja && <div key={`${ruta.vista}-${ruta.id}`} className="contents">{hoja}</div>}</AnimatePresence>

        <div role="status" className="pointer-events-none absolute inset-x-4 top-[calc(0.75rem+env(safe-area-inset-top))] z-30">
          <AnimatePresence>
            {aviso && (
              <motion.p
                key={aviso.id}
                initial={{ opacity: 0, y: -12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18 }}
                className="absolute inset-x-0 rounded-xl border border-acento/50 bg-relieve px-4 py-3 text-center text-sm font-medium shadow-lg"
              >
                {aviso.texto}
              </motion.p>
            )}
          </AnimatePresence>
        </div>
      </div>
    </MotionConfig>
  )
}
