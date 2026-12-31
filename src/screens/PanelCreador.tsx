import { Interruptor, Seccion, Tarjeta, Vacio } from '../components/ui'
import { ocupaHorario } from '../lib/agenda'
import { diaRelativo, horaDe, ROL } from '../lib/formato'
import { useApp } from '../state/app'

export function PanelCreador() {
  const { canchas, reservas, retas, promociones, auditoria, ahora, hoy, hacer } = useApp()
  const cifras = [
    ['Canchas abiertas', canchas.filter((c) => c.activa).length],
    ['Reservas activas', reservas.filter((r) => r.estado !== 'bloqueada' && ocupaHorario(r, ahora)).length],
    ['Retas sin rival', retas.filter((r) => r.estado === 'busca_rival').length],
  ] as const
  return (
    <div className="space-y-7">
      <header>
        <h1 className="titular text-xl">Panel del creador</h1>
        <p className="text-sm text-tenue">Todo lo que pasa en la app</p>
      </header>

      <Tarjeta destacada>
        <dl className="grid grid-cols-3 gap-3">
          {cifras.map(([texto, n]) => (
            <div key={texto} className="flex flex-col-reverse justify-end">
              <dt className="text-sm leading-tight text-tenue">{texto}</dt>
              <dd className="titular text-3xl text-acento2 tabular-nums">{n}</dd>
            </div>
          ))}
        </dl>
      </Tarjeta>

      <Seccion titulo="Promociones">
        {promociones.map((p) => (
          <Tarjeta key={p.id} className="flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <p className="font-semibold">{p.titulo} −{p.descuentoPct}%</p>
              <p className="text-sm text-tenue tabular-nums">{canchas.find((c) => c.id === p.canchaId)?.nombre} · {diaRelativo(p.fecha, hoy)}, {p.inicio}</p>
            </div>
            <Interruptor activo={p.activa} etiqueta={`Promoción de ${p.descuentoPct}%`} alCambiar={(activa) => hacer({ tipo: 'promo_activa', id: p.id, activa })} />
          </Tarjeta>
        ))}
      </Seccion>

      <Seccion titulo="Auditoría">
        {auditoria.length === 0 && <Vacio>Las acciones de jugadores y cancheros quedan registradas aquí.</Vacio>}
        <ol className="divide-y divide-linea rounded-2xl border border-linea bg-tarjeta">
          {auditoria.map((e) => (
            <li key={e.id} className="flex gap-4 px-4 py-3">
              <time dateTime={e.ocurridoEn} className="w-11 shrink-0 text-sm text-acento2 tabular-nums">{horaDe(e.ocurridoEn)}</time>
              <div className="min-w-0">
                <p className="text-sm">{e.resumen}</p>
                <p className="text-sm text-tenue">{ROL[e.actorRol]}</p>
              </div>
            </li>
          ))}
        </ol>
      </Seccion>
    </div>
  )
}
