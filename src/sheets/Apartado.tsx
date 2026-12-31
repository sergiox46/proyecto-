import { CreditCard, FileCheck2, Landmark, Upload } from 'lucide-react'
import { useState, type ChangeEvent } from 'react'
import { BarraTiempo, Reloj } from '../components/Contador'
import { Coperacha } from '../components/Coperacha'
import { Hoja } from '../components/Hoja'
import { Boton, Vacio } from '../components/ui'
import { estadoActual, horaFin, saldo, yaEmpezo } from '../lib/agenda'
import { diaRelativo, dinero } from '../lib/formato'
import { cerrar } from '../lib/ruta'
import { useApartar } from '../state/apartar'
import { useApp } from '../state/app'
import type { Cancha, MetodoAnticipo, Reserva } from '../types/app'

const TITULO: Partial<Record<Reserva['estado'], string>> = {
  hold_5m: 'Turno apartado',
  pendiente_comprobante: 'Esperando al canchero',
  confirmada: 'Reserva confirmada',
  vencida: 'Se acabó el tiempo',
}

export function Apartado({ id }: { id?: string }) {
  const { reservas, canchas, ahora, hoy, hacer, avisar } = useApp()
  const { apartar } = useApartar()
  const r = reservas.find((x) => x.id === id)
  const cancha = canchas.find((c) => c.id === r?.canchaId)
  const [seguro, setSeguro] = useState(false)
  if (!r || !cancha) return <Hoja titulo="Turno"><Vacio>Este turno ya no existe.</Vacio></Hoja>

  const estado = estadoActual(r, ahora)
  const cuando = `${diaRelativo(r.fecha, hoy)}, ${r.inicio} a ${horaFin(r.inicio, r.duracionMin)}`
  const activa = estado === 'hold_5m' || estado === 'pendiente_comprobante' || estado === 'confirmada'
  const cancelar = () => {
    hacer({ tipo: 'estado_reserva', id: r.id, estado: 'cancelada' })
    avisar(estado === 'hold_5m' ? 'Turno liberado' : 'Reserva cancelada')
    cerrar()
  }

  return (
    <Hoja titulo={TITULO[estado] ?? 'Reserva cancelada'}>
      {estado === 'hold_5m' && r.venceEn && (
        <div className="space-y-2">
          <div className="flex items-end justify-between gap-3">
            <p className="text-sm text-tenue">Nadie más puede tomarlo<br />mientras corre el tiempo</p>
            <Reloj venceEn={r.venceEn} className="titular text-4xl leading-none" />
          </div>
          <BarraTiempo venceEn={r.venceEn} />
        </div>
      )}

      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-semibold">{cancha.nombre}</p>
          <p className="text-sm text-tenue tabular-nums">{cuando}</p>
        </div>
        <p className="titular text-xl tabular-nums">{dinero(r.total)}</p>
      </div>

      {estado === 'vencida' && (
        <>
          <p className="text-tenue">El horario quedó libre para todos. Si nadie lo tomó, puedes apartarlo otra vez.</p>
          <Boton className="min-h-13 w-full text-base" disabled={yaEmpezo(r.fecha, r.inicio, ahora)} onClick={() => apartar(r.canchaId, r.fecha, r.inicio, true)}>APARTAR OTRA VEZ</Boton>
        </>
      )}

      {estado === 'hold_5m' && <Anticipo reserva={r} cancha={cancha} />}

      {activa && (
        <div className={`flex items-center justify-between gap-4 rounded-2xl border p-4 ${estado === 'confirmada' ? 'destacada' : 'border-linea bg-fondo'}`}>
          <div>
            <p className="font-semibold">Código de check-in</p>
            <p className="text-sm text-tenue">{estado === 'confirmada' ? 'Dilo al llegar a la cancha' : 'Servirá cuando se confirme'}</p>
          </div>
          <p aria-label={r.codigo?.split('').join(' ')} className={`titular text-3xl tracking-[0.15em]! tabular-nums ${estado === 'confirmada' ? 'text-acento' : 'text-texto'}`}>{r.codigo}</p>
        </div>
      )}

      {(estado === 'pendiente_comprobante' || estado === 'confirmada') && (
        <p className="text-sm text-tenue">
          {estado === 'pendiente_comprobante' && (r.anticipo.metodo ? 'El canchero revisa tu comprobante. ' : 'El canchero tiene que aceptar tu turno. ')}
          {r.pago === 'pagada' ? 'Ya está pagada por completo.' : `En la cancha pagas ${dinero(saldo(r))}.`}
        </p>
      )}

      {activa && <Coperacha total={r.total} anticipo={r.anticipo.monto} formato={cancha.formato} resumen={`${cancha.nombre}, ${cuando}`} />}

      {activa && !yaEmpezo(r.fecha, r.inicio, ahora) && (
        <Boton estilo="peligro" className="w-full" onClick={() => (estado === 'hold_5m' || seguro ? cancelar() : setSeguro(true))}>
          {estado === 'hold_5m' ? 'Soltar turno' : seguro ? 'Toca otra vez para cancelar' : 'Cancelar reserva'}
        </Boton>
      )}
    </Hoja>
  )
}

const LIMITE_MB = 5

function Anticipo({ reserva: r, cancha }: { reserva: Reserva; cancha: Cancha }) {
  const { hacer, avisar, refrescarHora } = useApp()
  const [metodo, setMetodo] = useState<MetodoAnticipo | null>(null)
  const [archivo, setArchivo] = useState<File | null>(null)
  const enviar = (m?: MetodoAnticipo) => {
    if (estadoActual(r, new Date()) !== 'hold_5m') return refrescarHora()
    hacer({ tipo: 'enviar_anticipo', id: r.id, metodo: m, comprobante: m === 'transferencia' && archivo ? { nombre: archivo.name, url: URL.createObjectURL(archivo) } : undefined })
    avisar(m === 'tarjeta' ? 'Reserva confirmada' : 'Listo. Falta que el canchero confirme.')
  }

  if (r.anticipo.monto === 0) {
    return (
      <div className="space-y-2">
        <Boton className="min-h-13 w-full text-base" onClick={() => enviar()}>PEDIR CONFIRMACIÓN</Boton>
        <p className="text-center text-sm text-tenue">Esta cancha no pide anticipo.</p>
      </div>
    )
  }

  const elegir = (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    if (!f.type.startsWith('image/') && f.type !== 'application/pdf') return avisar('Sube una foto o un PDF.')
    if (f.size > LIMITE_MB * 1024 * 1024) return avisar(`El archivo pesa más de ${LIMITE_MB} MB.`)
    setArchivo(f)
  }

  return (
    <section aria-label="Anticipo" className="space-y-3">
      <h3 className="titular">Anticipo de {dinero(r.anticipo.monto)}</h3>
      <div className="grid grid-cols-2 gap-2.5">
        {([['tarjeta', 'Tarjeta', 'Confirma al instante', CreditCard], ['transferencia', 'Transferencia', 'Con comprobante', Landmark]] as const).map(([m, texto, pie, Icono]) => (
          <button key={m} type="button" aria-pressed={metodo === m} onClick={() => setMetodo(m)} className={`flex min-h-24 flex-col items-start justify-between rounded-2xl border p-3 text-left transition-colors ${metodo === m ? 'border-acento bg-acento/12' : 'border-linea bg-fondo'}`}>
            <Icono size={22} aria-hidden className={metodo === m ? 'text-acento' : 'text-tenue'} />
            <span><span className="block font-semibold">{texto}</span><span className="block text-xs text-tenue">{pie}</span></span>
          </button>
        ))}
      </div>
      {metodo === 'tarjeta' && (
        <div className="space-y-2">
          <Boton className="min-h-13 w-full text-base" onClick={() => enviar('tarjeta')}>PAGAR {dinero(r.anticipo.monto)}</Boton>
          <p className="text-center text-sm text-tenue">Demostración: no se cobra nada ni se piden datos de tarjeta.</p>
        </div>
      )}
      {metodo === 'transferencia' && (
        <div className="space-y-3">
          <p className="text-sm"><span className="text-tenue">Transfiere a: </span>{cancha.datosTransferencia}</p>
          <label className="flex min-h-13 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-linea px-4 text-sm font-semibold focus-within:border-acento">
            {archivo ? <FileCheck2 size={18} aria-hidden className="shrink-0 text-acento" /> : <Upload size={18} aria-hidden className="shrink-0" />}
            <span className="truncate">{archivo ? archivo.name : 'Subir comprobante'}</span>
            <input type="file" accept="image/*,application/pdf" onChange={elegir} className="sr-only" />
          </label>
          <Boton className="min-h-13 w-full text-base" disabled={!archivo} onClick={() => enviar('transferencia')}>ENVIAR COMPROBANTE</Boton>
        </div>
      )}
    </section>
  )
}
