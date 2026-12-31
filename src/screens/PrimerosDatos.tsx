import { useRef, useState, type FormEvent } from 'react'
import { CampoTelefono, usarTelefono } from '../components/CampoTelefono'
import { ConEmoji } from '../components/Emoji'
import { Boton, Campo, ENTRADA } from '../components/ui'
import { mensajeDe, SIN_NOMBRE, type Cuenta } from '../lib/sesion'
import { aInternacional } from '../lib/telefono'
import { guardarDatos, salir } from '../state/sesion'

/** Un solo paso, y solo la primera vez: nombre, zona y teléfono. */
export function PrimerosDatos({ cuenta }: { cuenta: Cuenta }) {
  const [nombre, setNombre] = useState(cuenta.nombre === SIN_NOMBRE ? '' : cuenta.nombre)
  const [zona, setZona] = useState(cuenta.zona ?? '')
  const [tel, setTel] = usarTelefono(cuenta.telefono)
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  const enCurso = useRef(false)

  const guardar = async (e: FormEvent) => {
    e.preventDefault()
    if (enCurso.current) return
    const numero = aInternacional(tel.local, tel.paisId)
    if (!nombre.trim() || nombre.trim() === SIN_NOMBRE) return setError('Escribe tu nombre.')
    if (!zona.trim()) return setError('Escribe tu barrio o colonia.')
    if ('problema' in numero) return setError(numero.problema)
    enCurso.current = true
    setGuardando(true)
    setError('')
    try {
      await guardarDatos({ nombre: nombre.trim(), zona: zona.trim(), telefono: numero.numero, edad: cuenta.edad })
    } catch (fallo) {
      setError(mensajeDe(fallo, navigator.onLine))
    }
    enCurso.current = false
    setGuardando(false)
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col px-5 pt-[calc(2.5rem+env(safe-area-inset-top))] pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
      <form onSubmit={guardar} noValidate className="flex flex-1 flex-col gap-5">
        <div className="space-y-2 pb-1">
          <h1 className="titular text-3xl"><ConEmoji>Ya casi juegas ⚽</ConEmoji></h1>
          <p className="text-tenue">Solo te lo pedimos una vez.</p>
        </div>
        <Campo etiqueta="Tu nombre"><input value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={80} autoComplete="name" className={ENTRADA} /></Campo>
        <Campo etiqueta="Tu zona"><input value={zona} onChange={(e) => setZona(e.target.value)} maxLength={60} placeholder="Barrio o colonia" className={ENTRADA} /></Campo>
        <div className="space-y-1.5">
          <CampoTelefono valor={tel} alCambiar={setTel} />
          <p className="text-sm text-tenue">Lo ve la cancha donde reservas, no los demás jugadores.</p>
        </div>
        <div role="alert">{error && <p className="rounded-xl border border-peligro/40 bg-tarjeta px-4 py-3 text-sm">{error}</p>}</div>
        <div className="mt-auto space-y-2">
          <Boton type="submit" disabled={guardando} className="min-h-14 w-full text-base">{guardando ? 'Guardando…' : 'ENTRAR A LA CANCHA'}</Boton>
          <button type="button" onClick={() => void salir()} className="min-h-11 w-full text-sm font-semibold text-tenue">Usar otra cuenta</button>
        </div>
      </form>
    </main>
  )
}
