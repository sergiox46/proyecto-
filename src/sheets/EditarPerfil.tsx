import { Camera } from 'lucide-react'
import { useState, type ChangeEvent, type FormEvent } from 'react'
import { Avatar } from '../components/Avatar'
import { Hoja } from '../components/Hoja'
import { CampoTelefono, usarTelefono } from '../components/CampoTelefono'
import { Boton, Campo, ENTRADA } from '../components/ui'
import { problemaDe, TIPOS_FOTO } from '../lib/archivo'
import { EDAD, leerFormulario } from '../lib/perfil'
import { cerrar } from '../lib/ruta'
import { mensajeDe } from '../lib/sesion'
import { aInternacional } from '../lib/telefono'
import { useApp } from '../state/app'
import { guardarDatos } from '../state/sesion'

export function EditarPerfil() {
  const { perfil: p, hacer, avisar } = useApp()
  const [nombre, setNombre] = useState(p.nombre)
  const [zona, setZona] = useState(p.zona ?? '')
  const [edad, setEdad] = useState(p.edad?.toString() ?? '')
  const [tel, setTel] = usarTelefono(p.telefono)
  const [guardando, setGuardando] = useState(false)
  const [avatarUrl, setAvatar] = useState(p.avatarUrl)

  const elegirFoto = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    const problema = f.type.startsWith('image/') ? await problemaDe(f) : 'Elige una foto.'
    if (problema) return avisar(problema)
    try {
      // Hay formatos que el navegador acepta pero no sabe mostrar.
      ;(await createImageBitmap(f)).close()
      setAvatar(URL.createObjectURL(f))
    } catch {
      avisar('No se pudo abrir esa foto. Prueba con otra.')
    }
  }

  const guardar = async (e: FormEvent) => {
    e.preventDefault()
    if (guardando) return
    const datos = leerFormulario({ nombre, zona, edad, avatarUrl })
    if (typeof datos === 'string') return avisar(datos)
    // Un número del que no se tocó nada se queda como está, aunque sea de un formato anterior.
    const numero = tel.local === p.telefono ? { numero: p.telefono } : aInternacional(tel.local, tel.paisId)
    if ('problema' in numero) return avisar(numero.problema)
    setGuardando(true)
    try {
      await guardarDatos({ nombre: datos.nombre, zona: datos.zona, edad: datos.edad, telefono: numero.numero })
    } catch (error) {
      setGuardando(false)
      return avisar(mensajeDe(error, navigator.onLine))
    }
    hacer({ tipo: 'editar_perfil', datos: { ...datos, telefono: numero.numero } })
    avisar('Perfil actualizado')
    cerrar()
  }

  return (
    <Hoja titulo="Editar perfil">
      <form onSubmit={guardar} noValidate className="space-y-5">
        <div className="flex items-center gap-4">
          <Avatar nombre={nombre || p.nombre} url={avatarUrl} className="size-20 border-2 text-3xl" />
          <div className="flex flex-wrap gap-2">
            <label className="relative flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-linea bg-relieve px-4 text-sm font-semibold focus-within:border-acento">
              <Camera size={17} aria-hidden /> {avatarUrl ? 'Cambiar foto' : 'Subir foto'}
              <input type="file" accept={TIPOS_FOTO} onChange={elegirFoto} className="sr-only" />
            </label>
            {avatarUrl && <Boton estilo="peligro" onClick={() => setAvatar(undefined)}>Quitar</Boton>}
          </div>
        </div>
        <Campo etiqueta="Nombre"><input value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={80} autoComplete="name" className={ENTRADA} /></Campo>
        <Campo etiqueta="Zona (opcional)"><input value={zona} onChange={(e) => setZona(e.target.value)} maxLength={60} placeholder="Tu barrio o colonia" className={ENTRADA} /></Campo>
        <CampoTelefono valor={tel} alCambiar={setTel} />
        <Campo etiqueta="Edad (opcional, solo la ves tú)"><input value={edad} onChange={(e) => setEdad(e.target.value)} inputMode="numeric" maxLength={3} placeholder={`De ${EDAD.min} a ${EDAD.max}`} className={ENTRADA} /></Campo>
        <Boton type="submit" disabled={guardando} className="min-h-14 w-full text-base">{guardando ? 'Guardando…' : 'GUARDAR'}</Boton>
      </form>
    </Hoja>
  )
}
