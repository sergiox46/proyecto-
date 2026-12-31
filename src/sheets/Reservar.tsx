import { useState, type FormEvent } from 'react'
import { Dias } from '../components/Dias'
import { Hoja } from '../components/Hoja'
import { Boton, Campo, Carril, ENTRADA, Pastilla, Vacio } from '../components/ui'
import { hayChoque, horaFin, promoEn, proximosDias, totalTurno, turnosLibres } from '../lib/agenda'
import { diaRelativo, dinero } from '../lib/formato'
import { cerrar } from '../lib/ruta'
import { useApp } from '../state/app'
import type { Hora, Reserva } from '../types/app'

const MINUTOS_PARA_CONFIRMAR = 30

export function Reservar({ canchaId, promoId }: { canchaId?: string; promoId?: string }) {
  const { canchas, reservas, promociones, perfil, ahora, hoy, hacer, avisar } = useApp()
  const abiertas = canchas.filter((c) => c.activa)
  const oferta = promociones.find((p) => p.id === promoId && p.activa)
  const dias = proximosDias(hoy, 7)
  const [elegida, setElegida] = useState(oferta?.canchaId ?? canchaId)
  const cancha = abiertas.find((c) => c.id === elegida) ?? abiertas[0]
  // Arranca en el primer día con lugar, no en un "hoy" ya lleno.
  const [dia, setDia] = useState(() => oferta?.fecha ?? (cancha && dias.find((f) => turnosLibres(cancha, reservas, f, ahora).length)) ?? hoy)
  const [hora, setHora] = useState<Hora | null>(oferta?.inicio ?? null)
  const [nombre, setNombre] = useState(perfil.nombre)
  const [telefono, setTelefono] = useState(perfil.telefono)

  if (!cancha) return <Hoja titulo="Reservar cancha"><Vacio>No hay canchas abiertas en este momento.</Vacio></Hoja>

  const libres = turnosLibres(cancha, reservas, dia, ahora)
  const turno = hora && libres.includes(hora) ? hora : null
  const promo = turno ? promoEn(promociones, cancha.id, dia, turno) : undefined

  const reservar = (e: FormEvent) => {
    e.preventDefault()
    if (!turno) return
    const momento = new Date()
    const reserva: Reserva = {
      id: crypto.randomUUID(), canchaId: cancha.id, fecha: dia, inicio: turno, duracionMin: cancha.duracionTurnoMin, jugadorId: perfil.id,
      contacto: { nombre: nombre.trim(), telefono: telefono.trim() }, estado: 'pendiente', pago: 'sin_pagar', origen: 'app',
      total: totalTurno(cancha, dia, turno, promo), promocionId: promo?.id, fijaSemanal: false,
      venceEn: new Date(+momento + MINUTOS_PARA_CONFIRMAR * 60_000).toISOString(), creadaEn: momento.toISOString(),
    }
    if (hayChoque(reservas, reserva, momento)) return avisar('Ese horario se acaba de ocupar. Elige otro.')
    hacer({ tipo: 'crear_reserva', reserva })
    avisar('Solicitud lista. Falta que el canchero confirme.')
    cerrar()
  }

  return (
    <Hoja titulo="Reservar cancha">
      <form onSubmit={reservar} className="space-y-5">
        <Carril etiqueta="Cancha">
          {abiertas.map((c) => (
            <Pastilla key={c.id} activa={c.id === cancha.id} onClick={() => { setElegida(c.id); setHora(null) }}>{c.nombre.replace('Cancha Sintética ', '')}</Pastilla>
          ))}
        </Carril>
        <Dias dias={dias} valor={dia} alCambiar={(f) => { setDia(f); setHora(null) }} />
        {libres.length === 0 ? (
          <Vacio>Sin turnos libres este día. Prueba con otro.</Vacio>
        ) : (
          <div role="group" aria-label="Horario" className="grid grid-cols-3 gap-2">
            {libres.map((t) => {
              const p = promoEn(promociones, cancha.id, dia, t)
              const activo = t === turno
              return (
                <button key={t} type="button" aria-pressed={activo} onClick={() => setHora(t)} className={`rounded-xl border py-2.5 text-center tabular-nums transition-colors ${activo ? 'border-acento bg-acento/15' : 'border-linea bg-fondo'}`}>
                  <span className="block font-bold">{t}</span>
                  <span className={`block text-sm ${p ? 'text-acento' : 'text-tenue'}`}>{dinero(totalTurno(cancha, dia, t, p))}{p && ` −${p.descuentoPct}%`}</span>
                </button>
              )
            })}
          </div>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Campo etiqueta="Nombre"><input required pattern=".*\S.*" autoComplete="name" value={nombre} onChange={(e) => setNombre(e.target.value)} className={ENTRADA} /></Campo>
          <Campo etiqueta="Teléfono"><input required type="tel" pattern=".*\d.*" autoComplete="tel" value={telefono} onChange={(e) => setTelefono(e.target.value)} className={ENTRADA} /></Campo>
        </div>
        <div className="space-y-2">
          <Boton type="submit" disabled={!turno} className="min-h-13 w-full text-base">
            {turno ? `Reservar por ${dinero(totalTurno(cancha, dia, turno, promo))}` : 'Elige un horario'}
          </Boton>
          <p className="text-center text-sm text-tenue">
            {turno ? `${diaRelativo(dia, hoy)}, ${turno} a ${horaFin(turno, cancha.duracionTurnoMin)}. Pagas en la cancha.` : `Turnos de ${cancha.duracionTurnoMin} minutos. Pagas en la cancha.`}
          </p>
        </div>
      </form>
    </Hoja>
  )
}
