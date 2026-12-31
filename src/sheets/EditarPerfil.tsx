import { Camera } from 'lucide-react'
import { useState, type ChangeEvent, type FormEvent } from 'react'
import { Avatar } from '../components/Avatar'
import { Hoja } from '../components/Hoja'
import { Boton, Campo, ENTRADA } from '../components/ui'
import { problemaDe } from '../lib/archivo'
import { EDAD, leerFormulario } from '../lib/perfil'
import { cerrar } from '../lib/ruta'
import { useApp } from '../state/app'

export function EditarPerfil() {
  const { perfil: p, hacer, avisar } = useApp()
  const [nombre, setNombre] = useState(p.nombre)
  const [zona, setZona] = useState(p.zona ?? '')
  const [edad, setEdad] = useState(p.edad?.toString() ?? '')
  const [avatarUrl, setAvatar] = useState(p.avatarUrl)

  const elegirFoto = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    const problema = f.type.startsWith('image/') ? problemaDe(f) : 'Elige una foto.'
    if (problema) return avisar(problema)
    try {
      // Hay formatos que el navegador acepta pero no sabe mostrar.
      ;(await createImageBitmap(f)).close()
      setAvatar(URL.createObjectURL(f))
    } catch {
      avisar('No se pudo abrir esa foto. Prueba con otra.')
    }
  }

  const guardar = (e: FormEvent) => {
    e.preventDefault()
    const datos = leerFormulario({ nombre, zona, edad, avatarUrl })
    if (typeof datos === 'string') return avisar(datos)
    hacer({ tipo: 'editar_perfil', datos })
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
              <input type="file" accept="image/*" onChange={elegirFoto} className="sr-only" />
            </label>
            {avatarUrl && <Boton estilo="peligro" onClick={() => setAvatar(undefined)}>Quitar</Boton>}
          </div>
        </div>
        <Campo etiqueta="Nombre"><input value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={80} autoComplete="name" className={ENTRADA} /></Campo>
        <Campo etiqueta="Zona (opcional)"><input value={zona} onChange={(e) => setZona(e.target.value)} maxLength={60} placeholder="Tu barrio o colonia" className={ENTRADA} /></Campo>
        <Campo etiqueta="Edad (opcional, solo la ves tú)"><input value={edad} onChange={(e) => setEdad(e.target.value)} inputMode="numeric" maxLength={3} placeholder={`De ${EDAD.min} a ${EDAD.max}`} className={ENTRADA} /></Campo>
        <Boton type="submit" className="min-h-14 w-full text-base">GUARDAR</Boton>
      </form>
    </Hoja>
  )
}
