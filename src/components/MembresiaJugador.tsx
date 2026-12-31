import { useApp } from '../state/app'
import { dinero, nombreCorto } from '../lib/formato'
import { verCodigo } from '../lib/pase'
import { ir, reemplazar } from '../lib/ruta'
import { partidosGratis, periodo, vigenteSocio, type Acceso } from '../lib/socios'
import type { Cancha, CompraMembresia, Socio } from '../types/app'
import { Boton, Seccion, Tarjeta } from './ui'

const fechaLarga = (iso: string) => new Date(iso).toLocaleDateString('es', { day: 'numeric', month: 'long', year: 'numeric' })

/** Una línea que dice cómo se reserva aquí. Sin membresía ni pérdida no muestra nada. */
export function AvisoSocio({ cancha, acceso }: { cancha: Cancha; acceso: Acceso }) {
  const { socio, revocada } = acceso
  if (socio) {
    return (
      <p className="destacada flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-sm">
        <span className="font-semibold"><span aria-hidden>🎖️</span> Membresía activa · Sin anticipo</span>
        <span className="shrink-0 text-acento tabular-nums"><span aria-hidden>🎟️</span> {socio.tokens}/{socio.meta} tokens</span>
      </p>
    )
  }
  if (!revocada || !cancha.membresia.activa) return null
  return <p className="rounded-2xl border border-peligro/40 px-4 py-3 text-sm text-peligro">Perdiste tu membresía por no llegar. Cómprala otra vez para reservar sin anticipo.</p>
}

export function BotonesSocio({ socio, disabled, alReservar }: { socio: Socio; disabled?: boolean; alReservar: (como: 'directo' | 'gratis') => void }) {
  return (
    <div className="space-y-2.5">
      <Boton disabled={disabled} className="min-h-14 w-full text-base" onClick={() => alReservar('directo')}>{disabled ? 'Elige un horario' : '⚡ RESERVAR SIN ANTICIPO'}</Boton>
      {partidosGratis(socio) > 0 && !disabled && <Boton estilo="suave" className="min-h-13 w-full" onClick={() => alReservar('gratis')}>🎁 USAR PARTIDO GRATIS</Boton>}
      {socio.revocaNoShow && !disabled && <p className="text-center text-sm text-tenue">Si no llegas, pierdes la membresía y tus tokens.</p>}
    </div>
  )
}

export function BotonMembresia({ cancha, principal }: { cancha: Cancha; principal: boolean }) {
  return (
    <Boton estilo={principal ? 'solido' : 'suave'} className="min-h-14 w-full" onClick={() => reemplazar(`reservas/membresia/${cancha.id}`)}>
      {`🎖️ ADQUIRIR MEMBRESÍA · ${dinero(cancha.membresia.precio)}`}
    </Boton>
  )
}

/** El pago que ya hizo: esperando al canchero o listo para activar con un toque. */
export function CompraEnCurso({ compra, alActivar }: { compra: CompraMembresia; alActivar?: () => void }) {
  const { canchas, hacer, avisar } = useApp()
  const nombre = nombreCorto(canchas.find((c) => c.id === compra.canchaId)?.nombre ?? '')
  const lista = compra.estado === 'lista'
  return (
    <Tarjeta destacada={lista} className="space-y-3">
      <div>
        <p className="font-semibold">{nombre}</p>
        <p className={`text-sm ${lista ? 'text-acento' : 'text-tenue'}`}>{lista ? 'Pago validado. Ya puedes activarla.' : <><span aria-hidden>⏳</span> El canchero revisa tu comprobante</>}</p>
      </div>
      {lista && (
        <>
          <Boton className="min-h-13 w-full" onClick={() => { hacer({ tipo: 'canjear_membresia', id: compra.id }); avisar('Membresía activada'); alActivar?.() }}>🎖️ ACTIVAR MEMBRESÍA</Boton>
          <p className="text-center text-sm text-tenue">Código de respaldo: <b className="text-texto">{verCodigo(compra.codigo)}</b></p>
        </>
      )}
    </Tarjeta>
  )
}

export function TarjetaSocio({ socio: s }: { socio: Socio }) {
  const { canchas, ahora } = useApp()
  const cancha = canchas.find((c) => c.id === s.canchaId)
  const vigente = vigenteSocio(s, ahora)
  const gratis = partidosGratis(s)
  const faltan = s.meta - (s.tokens % s.meta)
  if (!vigente) {
    return (
      <Tarjeta className="space-y-3">
        <div>
          <p className="font-semibold">{cancha?.nombre}</p>
          <p className="text-sm text-peligro">{s.estado === 'revocada' ? 'Perdida por no llegar a un partido' : `Venció el ${fechaLarga(s.venceEn)}`}</p>
        </div>
        {cancha?.membresia.activa && <Boton estilo="suave" className="w-full" onClick={() => ir(`reservas/membresia/${s.canchaId}`)}>COMPRAR OTRA VEZ</Boton>}
      </Tarjeta>
    )
  }
  return (
    <Tarjeta destacada className="space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-semibold">{cancha?.nombre}</p>
          <p className="text-sm text-tenue">Hasta el {fechaLarga(s.venceEn)}</p>
        </div>
        <p className="titular shrink-0 text-xl text-acento tabular-nums"><span className="sr-only">Tokens: </span>{s.tokens}/{s.meta}</p>
      </div>
      <div aria-hidden className="grid auto-cols-fr grid-flow-col gap-1.5">
        {Array.from({ length: s.meta }, (_, i) => <span key={i} className={`h-2.5 rounded-full ${i < s.tokens ? 'bg-acento' : 'bg-linea'}`} />)}
      </div>
      {gratis > 0
        ? <Boton className="w-full" onClick={() => ir(`reservas/reservar/${s.canchaId}`)}>{gratis === 1 ? '🎁 USAR MI PARTIDO GRATIS' : `🎁 USAR UNO DE ${gratis} PARTIDOS GRATIS`}</Boton>
        : <p className="text-sm text-tenue">{faltan === 1 ? 'Te falta 1 partido' : `Te faltan ${faltan} partidos`} aquí para jugar uno gratis.</p>}
    </Tarjeta>
  )
}

/** Una tarjeta por cancha: la compra en curso, o la membresía más reciente. */
export function MisMembresias() {
  const { perfil, socios, compras } = useApp()
  const enCurso = compras.filter((c) => c.jugadorId === perfil.id && (c.estado === 'pendiente' || c.estado === 'lista'))
  const mias = socios.filter((s, i) => s.jugadorId === perfil.id && !enCurso.some((c) => c.canchaId === s.canchaId) && socios.findIndex((x) => x.jugadorId === s.jugadorId && x.canchaId === s.canchaId) === i)
  return (
    <Seccion titulo="🎖️ Membresías">
      {enCurso.map((c) => <CompraEnCurso key={c.id} compra={c} />)}
      {mias.map((s) => <TarjetaSocio key={s.id} socio={s} />)}
      {enCurso.length + mias.length === 0 && <p className="text-sm text-tenue">Reserva sin anticipo y junta tokens para un partido gratis. Se compra al reservar o en la caja de la cancha.</p>}
      <Boton estilo="suave" className="min-h-13 w-full" onClick={() => ir('perfil/escanear')}>📲 ESCANEAR QR DE MEMBRESÍA</Boton>
    </Seccion>
  )
}

export const beneficios = (r: Pick<Cancha['membresia'], 'dias' | 'tokens' | 'revocaNoShow'>): [emoji: string, texto: string][] => [
  ['⚡', `Reservas sin anticipo ${r.dias === 365 ? 'todo el año' : periodo(r.dias)}. Pagas al jugar.`],
  ['🎁', `Cada ${r.tokens} partidos jugados aquí, uno gratis.`],
  ...(r.revocaNoShow ? [['⚠️', 'Si no llegas a un partido, pierdes la membresía, los tokens y tu racha.'] as [string, string]] : []),
]
