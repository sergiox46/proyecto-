import { CreditCard, FileCheck2, Landmark, Upload } from 'lucide-react'
import { useState, type ChangeEvent, type FormEvent } from 'react'
import { LectorQr } from '../components/LectorQr'
import { beneficios, CompraEnCurso, TarjetaSocio } from '../components/MembresiaJugador'
import { Hoja } from '../components/Hoja'
import { Boton, Campo, Vacio } from '../components/ui'
import { problemaDe, TIPOS_COMPROBANTE } from '../lib/archivo'
import { dinero } from '../lib/formato'
import { codigoCorto, LARGO_CODIGO, leerPase, limpiarCodigo, verCodigo } from '../lib/pase'
import { cerrar, reemplazar } from '../lib/ruta'
import { compraAbierta, periodo, problemaCanje, socioDe } from '../lib/socios'
import { useApp } from '../state/app'
import type { MetodoAnticipo } from '../types/app'

export function AdquirirMembresia({ canchaId }: { canchaId?: string }) {
  const { canchas, socios, compras, perfil, ahora, hacer, avisar } = useApp()
  const [metodo, setMetodo] = useState<MetodoAnticipo | null>(null)
  const [archivo, setArchivo] = useState<File | null>(null)
  const cancha = canchas.find((c) => c.id === canchaId)
  const socio = cancha && socioDe(socios, cancha.id, perfil.id, ahora)
  const compra = cancha && compraAbierta(compras, cancha.id, perfil.id)

  if (!cancha || (!cancha.membresia.activa && !socio && !compra)) return <Hoja titulo="Membresía"><Vacio>Esta cancha no vende membresías.</Vacio></Hoja>
  const seguir = <Boton className="min-h-14 w-full text-base" onClick={() => reemplazar(`reservas/reservar/${cancha.id}`)}>⚡ RESERVAR CANCHA</Boton>
  if (socio) return <Hoja titulo="Ya tienes membresía"><TarjetaSocio socio={socio} />{seguir}</Hoja>
  if (compra) return <Hoja titulo="Tu membresía"><CompraEnCurso compra={compra} />{compra.estado === 'pendiente' && <p className="text-sm text-tenue">Cuando la valide, la activas aquí o en tu perfil.</p>}</Hoja>

  const m = cancha.membresia
  const comprar = (como: MetodoAnticipo) => {
    hacer({ tipo: 'comprar_membresia', id: crypto.randomUUID(), canchaId: cancha.id, metodo: como, codigo: codigoCorto(), comprobante: como === 'transferencia' && archivo ? { nombre: archivo.name, url: URL.createObjectURL(archivo) } : undefined })
    avisar(como === 'tarjeta' ? 'Pago listo. Activa tu membresía.' : 'Listo. Falta que el canchero valide el pago.')
  }
  const elegir = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    const problema = await problemaDe(f)
    if (problema) return avisar(problema)
    setArchivo(f)
  }
  return (
    <Hoja titulo="Adquirir membresía">
      <div className="destacada space-y-3 rounded-2xl border p-4">
        <div>
          <p className="font-semibold">{cancha.nombre}</p>
          <p><b className="titular text-3xl text-acento tabular-nums">{dinero(m.precio)}</b> <span className="text-tenue">{periodo(m.dias)}</span></p>
        </div>
        <ul className="space-y-2 text-sm">
          {beneficios(m).map(([emoji, texto]) => <li key={texto} className="flex gap-2.5"><span aria-hidden>{emoji}</span><span>{texto}</span></li>)}
        </ul>
      </div>
      <div className="grid grid-cols-2 gap-2.5">
        {([['tarjeta', 'Tarjeta', 'La activas al instante', CreditCard], ['transferencia', 'Transferencia', 'Con comprobante', Landmark]] as const).map(([k, texto, pie, Icono]) => (
          <button key={k} type="button" aria-pressed={metodo === k} onClick={() => setMetodo(k)} className={`flex min-h-24 flex-col items-start justify-between rounded-2xl border p-3 text-left transition-colors ${metodo === k ? 'border-acento bg-acento/12' : 'border-linea bg-fondo'}`}>
            <Icono size={22} aria-hidden className={metodo === k ? 'text-acento' : 'text-tenue'} />
            <span><span className="block font-semibold">{texto}</span><span className="block text-xs text-tenue">{pie}</span></span>
          </button>
        ))}
      </div>
      {metodo === 'tarjeta' && (
        <div className="space-y-2">
          <Boton className="min-h-14 w-full text-base" onClick={() => comprar('tarjeta')}>PAGAR {dinero(m.precio)}</Boton>
          <p className="text-center text-sm text-tenue">Demostración: no se cobra nada ni se piden datos de tarjeta.</p>
        </div>
      )}
      {metodo === 'transferencia' && (
        <div className="space-y-3">
          <p className="text-sm"><span className="text-tenue">Transfiere a: </span>{cancha.datosTransferencia}</p>
          <label className="flex min-h-13 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-linea px-4 text-sm font-semibold focus-within:border-acento">
            {archivo ? <FileCheck2 size={18} aria-hidden className="shrink-0 text-acento" /> : <Upload size={18} aria-hidden className="shrink-0" />}
            <span className="truncate">{archivo ? archivo.name : 'Subir comprobante'}</span>
            <input type="file" accept={TIPOS_COMPROBANTE} onChange={elegir} className="sr-only" />
          </label>
          <Boton className="min-h-14 w-full text-base" disabled={!archivo} onClick={() => comprar('transferencia')}>ENVIAR COMPROBANTE</Boton>
        </div>
      )}
      <div className="space-y-2 border-t border-linea pt-4">
        <p className="text-center text-sm text-tenue">¿Ya la pagaste en la caja?</p>
        <Boton estilo="suave" className="min-h-13 w-full" onClick={() => reemplazar('perfil/escanear')}>📲 ESCANEAR QR DE MEMBRESÍA</Boton>
      </div>
    </Hoja>
  )
}

export function EscanearMembresia() {
  const { socios, compras, perfil, hacer, avisar } = useApp()
  const [codigo, setCodigo] = useState('')
  const [activada, setActivada] = useState<string>()
  const socio = socios.find((s) => s.compraId === activada)

  const activar = (id?: string) => {
    const problema = problemaCanje(compras.find((c) => c.id === id), socios, perfil.id, new Date())
    if (!id || problema) return avisar(problema || 'Ese código no es válido.')
    hacer({ tipo: 'canjear_membresia', id })
    setActivada(id)
  }
  const enviar = (e: FormEvent) => {
    e.preventDefault()
    activar(compras.find((c) => c.codigo === codigo)?.id)
  }

  if (socio) {
    return (
      <Hoja titulo="¡Membresía activada!">
        <TarjetaSocio socio={socio} />
        <Boton className="min-h-14 w-full text-base" onClick={() => reemplazar(`reservas/reservar/${socio.canchaId}`)}>⚡ RESERVAR CANCHA</Boton>
        <Boton estilo="suave" className="w-full" onClick={cerrar}>Listo</Boton>
      </Hoja>
    )
  }
  return (
    <Hoja titulo="Escanear QR">
      <LectorQr alLeer={async (texto) => activar(await leerPase(texto))} />
      <form onSubmit={enviar} className="space-y-3">
        <Campo etiqueta="¿No lo lee? Escribe el código corto">
          <input value={verCodigo(codigo)} onChange={(e) => setCodigo(limpiarCodigo(e.target.value))} autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="ABCD-EFGH" className="titular h-16 w-full rounded-2xl border border-linea bg-fondo text-center text-2xl! tracking-[0.12em]! placeholder:text-linea focus:border-acento focus:outline-none" />
        </Campo>
        <Boton type="submit" disabled={codigo.length < LARGO_CODIGO} className="min-h-14 w-full text-base">🎖️ ACTIVAR MEMBRESÍA</Boton>
      </form>
    </Hoja>
  )
}
