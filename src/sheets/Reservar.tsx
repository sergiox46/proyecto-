import { useState } from 'react'
import { AvisoSocio, BotonesSocio, BotonMembresia } from '../components/MembresiaJugador'
import { Dias } from '../components/Dias'
import { Hoja } from '../components/Hoja'
import { Boton, Carril, Pastilla, Vacio } from '../components/ui'
import { horaFin, promoEn, proximosDias, totalTurno, turnosLibres } from '../lib/agenda'
import { anticipoPct } from '../lib/config'
import { diaRelativo, dinero, nombreCorto } from '../lib/formato'
import { accesoA } from '../lib/socios'
import { useApartar } from '../state/apartar'
import { useApp } from '../state/app'
import type { Hora } from '../types/app'

export function Reservar({ canchaId }: { canchaId?: string }) {
  const { canchas, socios, perfil, reservas, promociones, config, ahora, hoy } = useApp()
  const { apartar } = useApartar()
  const abiertas = canchas.filter((c) => c.activa)
  const dias = proximosDias(hoy, 7)
  const [elegida, setElegida] = useState(canchaId)
  const cancha = abiertas.find((c) => c.id === elegida) ?? abiertas[0]
  // Arranca en el primer día con lugar, no en un "hoy" ya lleno.
  const [dia, setDia] = useState(() => (cancha && dias.find((f) => turnosLibres(cancha, reservas, f, ahora).length)) ?? hoy)
  const [hora, setHora] = useState<Hora | null>(null)

  if (!cancha) return <Hoja titulo="Reservar cancha"><Vacio>No hay canchas abiertas en este momento.</Vacio></Hoja>

  const libres = turnosLibres(cancha, reservas, dia, ahora)
  const anticipo = anticipoPct(config, cancha.anticipoPct)
  const turno = hora && libres.includes(hora) ? hora : null

  const acceso = accesoA(cancha, socios, perfil.id, anticipo, ahora, turno ? new Date(`${dia}T${turno}:00`) : undefined)
  const promo = turno ? promoEn(promociones, cancha.id, dia, turno) : undefined
  const total = turno ? totalTurno(cancha, dia, turno, promo) : 0

  return (
    <Hoja titulo="Reservar cancha">
      <Carril etiqueta="Cancha">
        {abiertas.map((c) => (
          <Pastilla key={c.id} activa={c.id === cancha.id} onClick={() => { setElegida(c.id); setHora(null) }}>{nombreCorto(c.nombre)}</Pastilla>
        ))}
      </Carril>
      <AvisoSocio cancha={cancha} acceso={acceso} />
      <Dias dias={dias} valor={dia} alCambiar={(f) => { setDia(f); setHora(null) }} />
      {libres.length === 0 ? (
        <Vacio>Sin turnos libres este día. Prueba con otro.</Vacio>
      ) : (
        <div role="group" aria-label="Horario" className="grid grid-cols-3 gap-2">
          {libres.map((t) => {
            const p = promoEn(promociones, cancha.id, dia, t)
            return (
              <button key={t} type="button" aria-pressed={t === turno} onClick={() => setHora(t)} className={`min-h-16 rounded-xl border py-2.5 text-center tabular-nums transition-colors ${t === turno ? 'border-acento bg-acento/15' : 'border-linea bg-fondo'}`}>
                <span className="block text-lg leading-tight font-bold">{t}</span>
                <span className={`block text-sm ${p ? 'text-acento' : 'text-tenue'}`}>{dinero(totalTurno(cancha, dia, t, p))}{p && ` −${p.descuentoPct}%`}</span>
              </button>
            )
          })}
        </div>
      )}
      <div className="space-y-2">
        {acceso.socio ? (
          <BotonesSocio socio={acceso.socio} disabled={!turno} alReservar={(como) => turno && apartar(cancha.id, dia, turno, true, como)} />
        ) : acceso.apartar && (
          <Boton disabled={!turno} className="min-h-14 w-full text-base" onClick={() => turno && apartar(cancha.id, dia, turno, true)}>
            {turno ? `APARTAR POR ${config['reglas.apartado_min']} MINUTOS` : 'Elige un horario'}
          </Boton>
        )}
        <p className="text-center text-sm text-tenue">
          {turno && `${diaRelativo(dia, hoy)}, ${turno} a ${horaFin(turno, cancha.duracionTurnoMin)}. `}
          {acceso.socio ? (turno ? `Pagas ${dinero(total)} en la cancha.` : 'Sin anticipo.') : !acceso.apartar ? (acceso.vende ? 'Aquí se reserva solo con membresía.' : 'Tu membresía vence antes de esa fecha.') : anticipo ? `Anticipo del ${anticipo}% para confirmar.` : 'Sin anticipo.'}
        </p>
        {acceso.vende && <BotonMembresia cancha={cancha} principal={!acceso.apartar} />}
      </div>
    </Hoja>
  )
}
