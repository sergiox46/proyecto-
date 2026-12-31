import { describe, expect, it } from 'vitest'
import { DEMO } from '../data/demo'
import { sumarDias, turnosLibres, yaEmpezo } from '../lib/agenda'
import type { ClaveConfig, ValorConfig } from '../lib/config'
import { reductor, type Cambio, type Datos } from './reductor'

const ahora = new Date()
type Quien = 'admin' | 'jugador' | 'anfitrion'
const hacer = (d: Datos, c: Cambio, actorRol: Quien = 'admin', actorId = 'u-admin') => reductor(d, { ...c, actor: { actorId, actorRol }, ahora })
const cambiar = (clave: ClaveConfig, valor: ValorConfig, id = 'n'): Cambio => ({ tipo: 'config', id, clave, valor, motivo: 'x' })
/** Publica un valor aunque sea crítico, con el voto de alguien más. */
const publicar = (d: Datos, clave: ClaveConfig, valor: ValorConfig) => {
  const id = `${clave}-${JSON.stringify(valor)}`
  return hacer(hacer(d, cambiar(clave, valor, id)), { tipo: 'votar', id, voto: 'si', demoId: 'u-ana' })
}

describe('cambios de configuración', () => {
  it('uno normal se guarda al momento, con historial y bitácora', () => {
    const d = hacer(DEMO, cambiar('marca.boton_retas', ' DESAFÍOS '))
    expect(d.config['marca.boton_retas']).toBe('DESAFÍOS')
    expect(d.historialConfig[0]).toMatchObject({ clave: 'marca.boton_retas', antes: '🔥 PUBLICAR RETA ⚔️', despues: 'DESAFÍOS', porId: 'u-admin', solicitudId: undefined })
    expect(d.auditoria[0]).toMatchObject({ entidad: 'config', resumen: 'Cambió: Botón de retas, 🔥 PUBLICAR RETA ⚔️ → DESAFÍOS' })
    expect(d.solicitudes).toBe(DEMO.solicitudes)
  })
  it('uno crítico no cambia nada ni deja historial hasta aprobarse', () => {
    const propuesto = hacer(DEMO, cambiar('precios.descuentos', [30, 10]))
    expect(propuesto.config).toBe(DEMO.config)
    expect(propuesto.historialConfig).toHaveLength(0)
    expect(propuesto.solicitudes[0]).toMatchObject({ estado: 'abierta', tipo: 'config', votos: { 'u-admin': 'si' } })
    expect(hacer(propuesto, cambiar('precios.descuentos', [40], 'otra'))).toBe(propuesto)
    const aprobado = hacer(propuesto, { tipo: 'votar', id: 'n', voto: 'si', demoId: 'u-ana' })
    expect(aprobado.config['precios.descuentos']).toEqual([10, 30])
    expect(aprobado.historialConfig).toMatchObject([{ antes: [25, 50, 75], despues: [10, 30], solicitudId: 'n' }])
  })
  it('rechazada o retirada no cambia nada', () => {
    const d = hacer(DEMO, cambiar('seguridad.sesion_min', 9))
    const no = hacer(hacer(d, { tipo: 'votar', id: 'n', voto: 'no', demoId: 'u-ana' }), { tipo: 'votar', id: 'n', voto: 'no', demoId: 'u-luis' })
    const retirada = hacer(d, { tipo: 'cancelar_solicitud', id: 'n' })
    expect([no, retirada].map((x) => [x.solicitudes[0].estado, x.config['seguridad.sesion_min'], x.historialConfig.length])).toEqual([['rechazada', 5, 0], ['cancelada', 5, 0]])
  })
  it('una sola persona nunca aprueba un crítico', () => {
    const solo = { ...DEMO, personal: DEMO.personal.filter((p) => p.cargo !== 'admin') }
    expect(hacer(solo, cambiar('reglas.cupon_meta', 8)).solicitudes[0].estado).toBe('abierta')
  })
  it('el quórum cambia cuántos votos hacen falta', () => {
    const d = hacer(publicar(DEMO, 'seguridad.quorum', 3), cambiar('reglas.cupon_meta', 8))
    const dos = hacer(d, { tipo: 'votar', id: 'n', voto: 'si', demoId: 'u-ana' })
    expect(dos.config['reglas.cupon_meta']).toBe(10)
    expect(hacer(dos, { tipo: 'votar', id: 'n', voto: 'si', demoId: 'u-luis' }).config['reglas.cupon_meta']).toBe(8)
  })
  it('solo la administración cambia, y nunca un valor inválido o igual', () => {
    expect(hacer(DEMO, cambiar('marca.boton_retas', 'X'), 'jugador', 'u-sergio')).toBe(DEMO)
    expect(hacer(DEMO, cambiar('marca.boton_retas', 'X'), 'anfitrion', 'u-carlos')).toBe(DEMO)
    expect(hacer(DEMO, cambiar('seguridad.quorum', 1))).toBe(DEMO)
    expect(hacer(DEMO, cambiar('marca.boton_retas', ' 🔥 PUBLICAR RETA ⚔️ '))).toBe(DEMO)
  })
})

describe('las reglas siguen la configuración', () => {
  const mia = DEMO.canchas.find((c) => c.anfitrionId === DEMO.perfiles.anfitrion.id)!
  const crear: Cambio = { tipo: 'crear_cancha', id: 'c-n', nombre: 'Dos', formato: 'futbol5' }
  const canchero = (d: Datos, c: Cambio) => hacer(d, c, 'anfitrion', mia.anfitrionId)

  it('tope de canchas por membresía', () => {
    expect(canchero(DEMO, crear)).toBe(DEMO)
    const con2 = canchero(publicar(DEMO, 'reglas.tope_canchas', 2), crear)
    expect(con2.canchas.at(-1)).toMatchObject({ id: 'c-n', activa: false, anfitrionId: mia.anfitrionId })
    const abierta = canchero(con2, { tipo: 'cancha_activa', canchaId: 'c-n', activa: true })
    expect(abierta.canchas.filter((c) => c.anfitrionId === mia.anfitrionId && c.activa)).toHaveLength(2)
    // Si baja el tope, las abiertas siguen; una cerrada ya no se reabre.
    const baja = canchero(publicar(abierta, 'reglas.tope_canchas', 1), { tipo: 'cancha_activa', canchaId: 'c-n', activa: false })
    expect(canchero(baja, { tipo: 'cancha_activa', canchaId: 'c-n', activa: true })).toBe(baja)
  })
  it('precio y anticipo mínimos', () => {
    const d = publicar(publicar(DEMO, 'precios.hora_minima', 500), 'precios.anticipo_minimo', 100)
    expect(canchero(d, { tipo: 'precios', canchaId: mia.id, precios: { tarifa: mia.tarifa, anticipoPct: 100, datosTransferencia: 'x' } })).toBe(d)
  })
  it('lluvia pausada', () => {
    const r = DEMO.reservas.find((x) => x.canchaId === mia.id && x.estado === 'confirmada' && !yaEmpezo(x.fecha, x.inicio, ahora))!
    const libre = turnosLibres(mia, DEMO.reservas, sumarDias(r.fecha, 6), ahora)[0]
    const mover: Cambio = { tipo: 'mover_lluvia', id: r.id, fecha: r.fecha, destino: { id: 'nueva', fecha: sumarDias(r.fecha, 6), inicio: libre } }
    expect(canchero(DEMO, mover).reservas.some((x) => x.id === 'nueva')).toBe(true)
    const corto = hacer(DEMO, cambiar('reglas.lluvia_dias', 1))
    expect(canchero(corto, mover)).toBe(corto)
    const pausa = hacer(DEMO, cambiar('reglas.lluvia_activa', false))
    expect(canchero(pausa, mover)).toBe(pausa)
  })
  it('nombrar canchero da una membresía y quitarlo cierra su cancha', () => {
    const p = (que: 'nombrar_canchero' | 'quitar_canchero', objetivoId: string) =>
      hacer(hacer(DEMO, { tipo: 'proponer', id: 'p', que, objetivoId, motivo: 'x' }), { tipo: 'votar', id: 'p', voto: 'si', demoId: 'u-ana' })
    const alta = p('nombrar_canchero', 'u-nora')
    expect(alta.personal.find((x) => x.id === 'u-nora')?.cargo).toBe('canchero')
    expect(alta.membresias.at(-1)).toMatchObject({ cancheroId: 'u-nora', estado: 'activa', canchaIds: [] })
    const baja = p('quitar_canchero', mia.anfitrionId)
    expect(baja.canchas.find((c) => c.id === mia.id)?.activa).toBe(false)
  })
})
