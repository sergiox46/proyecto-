import { Opciones, Seccion, Tarjeta } from '../components/ui'
import { MI_EQUIPO } from '../data/demo'
import { POSICION, ROL } from '../lib/formato'
import { useApp, type PreferenciaLite } from '../state/app'
import type { Perfil as TipoPerfil, Rol } from '../types/app'

const ROLES = (Object.entries(ROL) as [Rol, string][])
const LITE: [PreferenciaLite, string][] = [['auto', 'Automático'], ['siempre', 'Siempre'], ['nunca', 'Nunca']]

function datosDe(p: TipoPerfil): [string, string | number][] {
  if (p.rol === 'jugador') return [['Nivel', p.nivel], ['Posición', POSICION[p.posicion]], ['Partidos jugados', p.partidosJugados], ['Equipo', `${MI_EQUIPO} (capitán)`]]
  if (p.rol === 'anfitrion') return [['Complejo', p.complejo], ['Canchas', p.canchaIds.length]]
  return [['Acceso', 'Promociones y auditoría']]
}

export function Perfil() {
  const { perfil, rol, cambiarRol, preferenciaLite, cambiarLite, lite } = useApp()
  return (
    <div className="space-y-7">
      <header className="flex items-center gap-4">
        <span aria-hidden className="grid size-16 shrink-0 place-items-center rounded-full border-2 border-acento bg-relieve text-2xl font-bold text-acento">{perfil.nombre[0]}</span>
        <div>
          <h1 className="titular text-2xl">{perfil.nombre}</h1>
          <p className="text-acento">{ROL[rol]} · <span className="text-tenue">{perfil.zona}</span></p>
        </div>
      </header>

      <Tarjeta className="py-1!">
        <dl className="divide-y divide-linea">
          {datosDe(perfil).map(([k, v]) => (
            <div key={k} className="flex justify-between gap-4 py-3">
              <dt className="text-tenue">{k}</dt>
              <dd className="text-right font-medium">{v}</dd>
            </div>
          ))}
        </dl>
      </Tarjeta>

      <Seccion titulo="Ver la app como">
        <Opciones etiqueta="Rol" valor={rol} opciones={ROLES} alCambiar={cambiarRol} />
        <p className="text-sm text-tenue">Es una demostración: cambia el color y la pestaña Reservas. Los datos son de ejemplo y se reinician al recargar.</p>
      </Seccion>

      <Seccion titulo="Modo lite" extra={<span className={`text-sm ${lite ? 'text-acento' : 'text-tenue'}`}>{lite ? 'Encendido ahora' : 'Apagado ahora'}</span>}>
        <Opciones etiqueta="Modo lite" valor={preferenciaLite} opciones={LITE} alCambiar={cambiarLite} />
        <p className="text-sm text-tenue">Quita ilustraciones y animaciones. En automático se enciende sin conexión o, si el navegador lo informa, con señal lenta.</p>
      </Seccion>
    </div>
  )
}
