import { Banknote, CreditCard, Landmark, SlidersHorizontal } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { BotonDosToques } from '../components/BotonDosToques'
import { METODO } from '../components/Cobrar'
import { Comprobante } from '../components/Comprobante'
import { FormularioReglas } from '../components/FormularioReglas'
import { Hoja } from '../components/Hoja'
import { Qr } from '../components/Qr'
import { Boton, Seccion, Tarjeta, Vacio } from '../components/ui'
import { anticipoPct, igual } from '../lib/config'
import { dinero } from '../lib/formato'
import { codigoCorto, firmarPase, verCodigo } from '../lib/pase'
import { reemplazar } from '../lib/ruta'
import { periodo, problemaReglas, vigenteSocio } from '../lib/socios'
import { useApp } from '../state/app'
import { useMiCancha } from '../state/miCancha'
import type { Cancha, CompraMembresia, MetodoCobro, Socio } from '../types/app'

const ICONO = { efectivo: Banknote, transferencia: Landmark, tarjeta: CreditCard }

export function Membresias() {
  const { compras, socios, ahora, hacer, avisar } = useApp()
  const { cancha } = useMiCancha()
  // La hoja tarda en irse: un doble toque no debe vender dos.
  const vendida = useRef(false)
  if (!cancha) return <Hoja titulo="Membresías"><Vacio>Todavía no tienes una cancha.</Vacio></Hoja>
  const { membresia: m } = cancha
  const suyas = compras.filter((c) => c.canchaId === cancha.id)
  const pendientes = suyas.filter((c) => c.estado === 'pendiente')
  const sinUsar = suyas.filter((c) => c.estado === 'lista')
  // Una fila por persona: la más reciente.
  const gente = socios.filter((s, i) => s.canchaId === cancha.id && socios.findIndex((x) => x.canchaId === s.canchaId && x.jugadorId === s.jugadorId) === i)
  const vender = (metodo: MetodoCobro) => {
    if (vendida.current) return
    vendida.current = true
    const id = crypto.randomUUID()
    hacer({ tipo: 'vender_membresia', id, canchaId: cancha.id, metodo, codigo: codigoCorto() })
    reemplazar(`reservas/pase/${id}`)
  }
  return (
    <Hoja titulo="Membresías" alta>
      {m.activa ? (
        <Tarjeta destacada className="space-y-3">
          <div>
            <p className="font-semibold">Vender en caja</p>
            <p className="text-sm text-tenue"><b className="text-acento tabular-nums">{dinero(m.precio)}</b> {periodo(m.dias)}. Toca cómo te pagó y sale el QR.</p>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {(Object.keys(METODO) as MetodoCobro[]).map((k) => {
              const Icono = ICONO[k]
              return <Boton key={k} estilo="suave" className="min-h-16 flex-col gap-1! px-1! text-xs!" onClick={() => vender(k)}><Icono size={20} aria-hidden className="text-acento" />{METODO[k]}</Boton>
            })}
          </div>
        </Tarjeta>
      ) : <Vacio>Tu cancha no vende membresías. Enciéndelas en Condiciones.</Vacio>}
      <Boton estilo="suave" icono={SlidersHorizontal} className="w-full" onClick={() => reemplazar('reservas/reglas')}>PRECIO Y CONDICIONES</Boton>

      {pendientes.length > 0 && (
        <Seccion titulo="Pagos por validar">
          {pendientes.map((c) => (
            <Tarjeta key={c.id} className="space-y-3 bg-fondo!">
              <div><p className="font-semibold">{c.nombre}</p><p className="text-sm text-tenue tabular-nums">{dinero(c.monto)} por {c.metodo}</p></div>
              <Comprobante archivo={c.comprobante} />
              <Boton className="min-h-12 w-full" onClick={() => { hacer({ tipo: 'resolver_compra', id: c.id, aprobar: true }); avisar('Pago validado. Ya puede activarla.') }}>VALIDAR PAGO</Boton>
              <BotonDosToques texto="Rechazar" seguro="Toca otra vez para rechazar" alConfirmar={() => { hacer({ tipo: 'resolver_compra', id: c.id, aprobar: false }); avisar('Pago rechazado') }} />
            </Tarjeta>
          ))}
        </Seccion>
      )}

      {sinUsar.length > 0 && (
        <Seccion titulo="QR sin usar">
          <ul className="divide-y divide-linea">
            {sinUsar.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-3 py-2">
                <div className="min-w-0"><p className="truncate font-medium">{c.nombre ?? 'Venta en caja'}</p><p className="text-sm text-tenue">{verCodigo(c.codigo)} · {METODO[c.metodo]}</p></div>
                <Boton estilo="suave" onClick={() => reemplazar(`reservas/pase/${c.id}`)}>VER QR</Boton>
              </li>
            ))}
          </ul>
        </Seccion>
      )}

      <Seccion titulo="Jugadores">
        {gente.length === 0 && <Vacio>Nadie tiene membresía todavía.</Vacio>}
        <ul className="divide-y divide-linea">{gente.map((s) => <Fila key={s.id} s={s} vigente={vigenteSocio(s, ahora)} />)}</ul>
      </Seccion>
    </Hoja>
  )
}

function Fila({ s, vigente }: { s: Socio; vigente: boolean }) {
  const { ahora, hacer, avisar } = useApp()
  const [listo, setListo] = useState(false)
  const vence = new Date(s.venceEn)
  const reactivar = () => {
    if (!listo) return setListo(true)
    hacer({ tipo: 'reactivar_socio', id: s.id })
    avisar(`Membresía de ${s.nombre} reactivada`)
  }
  return (
    <li className="flex items-center justify-between gap-3 py-2.5">
      <div className="min-w-0">
        <p className="truncate font-medium">{s.nombre}</p>
        <p className={`text-sm ${vigente ? 'text-tenue' : 'text-peligro'}`}>{vigente ? `Hasta ${vence.toLocaleDateString('es', { day: 'numeric', month: 'short', year: 'numeric' })}` : s.estado === 'revocada' ? 'La perdió por no llegar' : 'Vencida'}</p>
      </div>
      {vigente ? <span className="shrink-0 font-semibold text-acento tabular-nums">{s.tokens}/{s.meta}<span className="sr-only"> tokens</span></span>
        : s.estado === 'revocada' && vence > ahora && <Boton estilo="suave" onClick={reactivar}>{listo ? '¿Seguro? Toca otra vez' : 'REACTIVAR'}</Boton>}
    </li>
  )
}

export function PaseMembresia({ id }: { id?: string }) {
  const { compras, hacer, avisar } = useApp()
  const { cancha } = useMiCancha()
  const compra = compras.find((c) => c.id === id && c.canchaId === cancha?.id)
  if (!compra || !cancha || compra.estado === 'anulada' || compra.estado === 'pendiente') return <Hoja titulo="QR de membresía"><Vacio>Este QR no está disponible.</Vacio></Hoja>
  const usado = compra.estado === 'canjeada'
  return (
    <Hoja titulo="QR de membresía">
      <div className="text-center">
        <p className="font-semibold">{cancha.nombre}</p>
        <p className="text-sm text-tenue tabular-nums">{dinero(compra.monto)} {periodo(compra.dias)} · {METODO[compra.metodo]}</p>
      </div>
      {usado ? <Vacio>Ya la activó {compra.nombre}. Este QR no sirve otra vez.</Vacio> : <Pase compra={compra} />}
      {!usado && !compra.jugadorId && <BotonDosToques texto="Anular este QR" seguro="Toca otra vez para anularlo" alConfirmar={() => { hacer({ tipo: 'resolver_compra', id: compra.id, aprobar: false }); avisar('QR anulado'); reemplazar('reservas/membresias') }} />}
      <Boton estilo="suave" className="w-full" onClick={() => reemplazar('reservas/membresias')}>Ver membresías</Boton>
    </Hoja>
  )
}

function Pase({ compra }: { compra: CompraMembresia }) {
  const [token, setToken] = useState('')
  useEffect(() => {
    let vivo = true
    void firmarPase(compra.id).then((t) => { if (vivo) setToken(t) })
    return () => { vivo = false }
  }, [compra.id])
  return (
    <div className="space-y-4 text-center">
      {token ? <Qr texto={token} etiqueta="QR para activar la membresía" /> : <div className="mx-auto aspect-square w-full max-w-72 rounded-2xl bg-relieve" />}
      <div>
        <p className="text-sm text-tenue">Código corto</p>
        <p className="titular text-3xl tracking-[0.12em]! text-acento">{verCodigo(compra.codigo)}</p>
      </div>
      <p className="text-sm text-tenue">El jugador lo escanea en Mi Perfil, Membresías. Sirve una sola vez.</p>
    </div>
  )
}

export function ReglasDeMembresia() {
  const { cancha } = useMiCancha()
  return <Hoja titulo="Condiciones de la membresía">{cancha ? <Editor key={cancha.id} cancha={cancha} /> : <Vacio>Todavía no tienes una cancha.</Vacio>}</Hoja>
}

function Editor({ cancha }: { cancha: Cancha }) {
  const { config, hacer, avisar } = useApp()
  const [reglas, setReglas] = useState(cancha.membresia)
  const problema = problemaReglas(reglas)
  const sinCambios = igual(reglas, cancha.membresia)
  return (
    <>
      <FormularioReglas valor={reglas} anticipo={anticipoPct(config, cancha.anticipoPct)} alCambiar={setReglas} />
      <div className="space-y-2">
        <Boton disabled={sinCambios || Boolean(problema)} className="min-h-14 w-full text-base" onClick={() => { hacer({ tipo: 'reglas_membresia', id: crypto.randomUUID(), canchaId: cancha.id, reglas, motivo: '' }); avisar('Condiciones guardadas'); reemplazar('reservas/membresias') }}>{problema || (sinCambios ? 'Sin cambios' : 'GUARDAR CONDICIONES')}</Boton>
        <p className="text-center text-sm text-tenue">Las membresías ya vendidas conservan sus condiciones.</p>
      </div>
    </>
  )
}
