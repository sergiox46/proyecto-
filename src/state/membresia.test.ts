import { describe, expect, it } from 'vitest'
import { DEMO } from '../data/demo'
import { sumarDias } from '../lib/agenda'
import { accesoA, socioDe } from '../lib/socios'
import type { ReglasMembresia, Reserva } from '../types/app'
import { reductor, type Cambio, type Datos } from './reductor'

const hoy = '2026-03-04'
const YO = 'u-sergio'
const ACTOR = { jugador: { actorId: YO, actorRol: 'jugador' }, canchero: { actorId: 'u-canchero', actorRol: 'anfitrion' }, admin: { actorId: 'u-admin', actorRol: 'admin' } } as const
const hacer = (d: Datos, quien: keyof typeof ACTOR, c: Cambio, hora = `${hoy}T18:00:00`) => reductor(d, { ...c, actor: ACTOR[quien], ahora: new Date(hora) })
const vacio: Datos = { ...DEMO, socios: [], compras: [], reservas: [] }
const reglas = (d: Datos, cambio: Partial<ReglasMembresia>): Datos => ({ ...d, canchas: d.canchas.map((c) => (c.id === 'c-1' ? { ...c, membresia: { ...c.membresia, ...cambio } } : c)) })
const hold = (id: string, extra: Partial<Reserva> = {}): Reserva => ({
  id, canchaId: 'c-1', fecha: hoy, inicio: '19:00', duracionMin: 90, jugadorId: YO, contacto: { nombre: 'Sergio', telefono: '' }, estado: 'hold_5m', origen: 'app',
  total: 45, anticipo: { monto: 13.5 }, codigo: '1111', fijaSemanal: false, venceEn: new Date(`${hoy}T18:05:00`).toISOString(), creadaEn: '', ...extra,
})
const vender = (d: Datos, id = 'v', codigo = id): Datos => hacer(d, 'canchero', { tipo: 'vender_membresia', id, canchaId: 'c-1', metodo: 'efectivo', codigo })
const canjear = (d: Datos, id = 'v') => hacer(d, 'jugador', { tipo: 'canjear_membresia', id })
const conSocio = (tokens = 0): Datos => { const d = canjear(vender(vacio)); return { ...d, socios: d.socios.map((s) => ({ ...s, tokens })) } }
const reservar = (d: Datos, id: string, gratis = false, extra: Partial<Reserva> = {}) => hacer(hacer(d, 'jugador', { tipo: 'crear_reserva', reserva: hold(id, extra) }), 'jugador', { tipo: 'usar_membresia', id, gratis })
const NOCHE = `${hoy}T19:20:00`
const noLlego = (d: Datos, id: string, valor = true) => hacer(d, 'canchero', { tipo: 'no_llego', id, fecha: hoy, valor }, NOCHE)

describe('vender y activar', () => {
  it('el QR de caja vincula a quien lo escanea por un año, con 0 tokens, y solo una vez', () => {
    const d = canjear(vender(vacio))
    expect(d.socios).toHaveLength(1)
    expect(d.socios[0]).toMatchObject({ jugadorId: YO, tokens: 0, meta: 10, estado: 'activa' })
    expect(+new Date(d.socios[0].venceEn) - +new Date(d.socios[0].desde)).toBe(365 * 86_400_000)
    expect(d.compras[0]).toMatchObject({ estado: 'canjeada', jugadorId: YO })
    expect(canjear(d)).toBe(d)
    const otro = vender(d, 'w')
    expect(canjear(otro, 'w')).toBe(otro)
  })
  it('una transferencia no se activa hasta que el canchero de esa cancha la valida', () => {
    const d = hacer(vacio, 'jugador', { tipo: 'comprar_membresia', id: 'v', canchaId: 'c-1', metodo: 'transferencia', codigo: 'X' })
    expect(d.compras[0].estado).toBe('pendiente')
    expect(canjear(d)).toBe(d)
    expect(hacer(d, 'jugador', { tipo: 'resolver_compra', id: 'v', aprobar: true })).toBe(d)
    expect(canjear(hacer(d, 'canchero', { tipo: 'resolver_compra', id: 'v', aprobar: true })).socios).toHaveLength(1)
    const no = hacer(d, 'canchero', { tipo: 'resolver_compra', id: 'v', aprobar: false })
    expect(canjear(no)).toBe(no)
  })
  it('la tarjeta queda lista al momento y no se compra dos veces', () => {
    const comprar = (d: Datos, id: string) => hacer(d, 'jugador', { tipo: 'comprar_membresia', id, canchaId: 'c-1', metodo: 'tarjeta', codigo: id })
    const d = comprar(vacio, 'v')
    expect(d.compras[0].estado).toBe('lista')
    expect(comprar(d, 'w')).toBe(d)
    const activa = canjear(d)
    expect(comprar(activa, 'w')).toBe(activa)
  })
  it('nadie vende en cancha ajena ni en una que no usa membresías', () => {
    expect(hacer(vacio, 'canchero', { tipo: 'vender_membresia', id: 'v', canchaId: 'c-2', metodo: 'efectivo', codigo: 'X' })).toBe(vacio)
    const apagada = reglas(vacio, { activa: false })
    expect(vender(apagada)).toBe(apagada)
  })
  it('lo vendido conserva sus condiciones aunque la cancha las cambie', () => {
    const d = canjear(reglas(vender(vacio), { tokens: 20, dias: 30, revocaNoShow: false }))
    expect(d.socios[0]).toMatchObject({ meta: 10, revocaNoShow: true })
  })
})

describe('reservar', () => {
  it('con membresía se confirma sin anticipo; el servidor no confía en el monto que llega', () => {
    const d = reservar(conSocio(), 'r')
    expect(d.reservas[0]).toMatchObject({ estado: 'confirmada', anticipo: { monto: 0 }, total: 45, venceEn: undefined })
  })
  it('sin membresía depende de si la cancha acepta anticipo', () => {
    const crear = (d: Datos) => hacer(d, 'jugador', { tipo: 'crear_reserva', reserva: hold('r') })
    expect(crear(vacio).reservas[0].anticipo.monto).toBe(13.5)
    const solo = reglas(vacio, { conAnticipo: false })
    expect(crear(solo)).toBe(solo)
    expect(crear(reglas(vacio, { activa: false, conAnticipo: false })).reservas).toHaveLength(1)
    const d = crear(vacio)
    expect(hacer(d, 'jugador', { tipo: 'usar_membresia', id: 'r', gratis: false })).toBe(d)
  })
  it('el anticipo a no socios se puede apagar, pero quien perdió la membresía lo paga siempre', () => {
    const crear = (d: Datos) => hacer(d, 'jugador', { tipo: 'crear_reserva', reserva: hold('h', { inicio: '20:30' }) }, NOCHE).reservas.find((r) => r.id === 'h')?.anticipo.monto
    expect(crear(reglas(vacio, { pideAnticipo: false }))).toBe(0)
    expect(crear(reglas(vacio, { pideAnticipo: true }))).toBe(13.5)
    expect(crear(reglas(vacio, { activa: false, pideAnticipo: false }))).toBe(13.5)
    expect(crear(reglas(noLlego(reservar(conSocio(7), 'r'), 'r'), { pideAnticipo: false }))).toBe(13.5)
  })
  it('la membresía tiene que cubrir también el día del partido', () => {
    const d = conSocio()
    const corta = { ...d, socios: d.socios.map((s) => ({ ...s, venceEn: `${sumarDias(hoy, 1)}T00:00:00` })) }
    const ver = (f: string) => accesoA(d.canchas[0], corta.socios, YO, 30, new Date(`${hoy}T18:00:00`), new Date(`${f}T19:00:00`))
    expect([ver(hoy), ver(sumarDias(hoy, 2))].map((a) => [Boolean(a.socio), a.vende, a.apartar])).toEqual([[true, false, true], [false, false, true]])
  })
})

describe('tokens', () => {
  it('cada llegada suma uno; al completar la meta se canjea uno gratis y ese no suma', () => {
    const nueve = reservar(conSocio(9), 'r')
    expect(reservar(conSocio(9), 'g', true).reservas[0].estado).toBe('hold_5m')
    const llego = (d: Datos, id: string, hora = NOCHE) => hacer(d, 'canchero', { tipo: 'check_in', id, fecha: hoy }, hora)
    const diez = llego(nueve, 'r')
    expect(diez.socios[0].tokens).toBe(10)
    expect(llego(diez, 'r')).toBe(diez)
    const gratis = reservar(diez, 'g', true, { inicio: '20:30' })
    expect(gratis.socios[0].tokens).toBe(0)
    expect(gratis.reservas[1]).toMatchObject({ gratis: true, total: 0, estado: 'confirmada' })
    expect(llego(gratis, 'g', `${hoy}T20:40:00`).socios[0].tokens).toBe(0)
  })
  it('cancelar el gratis devuelve los tokens una sola vez', () => {
    const cancelar = (d: Datos) => hacer(d, 'jugador', { tipo: 'estado_reserva', id: 'g', estado: 'cancelada' })
    const d = cancelar(reservar(conSocio(12), 'g', true))
    expect(d.socios[0].tokens).toBe(12)
    expect(cancelar(d)).toBe(d)
  })
})

describe('no llegó', () => {
  it('pierde membresía, tokens y racha, una sola vez, y queda sin reservar gratis de anticipo', () => {
    const d = noLlego(reservar(conSocio(7), 'r'), 'r')
    expect(d.socios[0]).toMatchObject({ estado: 'revocada', tokens: 0 })
    expect(d.perfiles.jugador.racha).toBe(0)
    expect(noLlego(d, 'r')).toBe(d)
    const acceso = (pct: number) => accesoA(d.canchas[0], d.socios, YO, pct, new Date(NOCHE))
    expect(acceso(30)).toEqual({ socio: undefined, revocada: true, vende: true, apartar: true, pct: 30 })
    expect(acceso(0).apartar).toBe(false)
  })
  it('suelta lo que tenía apartado sin anticipo y lo anota en la bitácora', () => {
    const con = reservar(conSocio(7), 'r')
    const d = noLlego({ ...con, reservas: [...con.reservas, hold('h', { inicio: '20:30', anticipo: { monto: 0 } })] }, 'r')
    expect(d.reservas.map((r) => r.estado)).toEqual(['confirmada', 'cancelada'])
    expect(d.auditoria[0].resumen).toBe('Marcó que Sergio no llegó. Perdió su membresía y 7 tokens')
  })
  it('quitar la falta lo devuelve todo, salvo que ya haya comprado otra', () => {
    const falta = noLlego(reservar(conSocio(7), 'r'), 'r')
    const bien = noLlego(falta, 'r', false)
    expect(bien.socios[0]).toMatchObject({ estado: 'activa', tokens: 7 })
    expect(bien.perfiles.jugador.racha).toBe(DEMO.perfiles.jugador.racha)
    const otra = canjear(vender(falta, 'w'), 'w')
    expect(noLlego(otra, 'r', false).socios.map((s) => s.estado)).toEqual(['activa', 'revocada'])
  })
  it('reactivar es del canchero y empieza sin tokens', () => {
    const d = noLlego(reservar(conSocio(7), 'r'), 'r')
    const c: Cambio = { tipo: 'reactivar_socio', id: d.socios[0].id }
    expect(hacer(d, 'jugador', c)).toBe(d)
    const si = hacer(d, 'canchero', c)
    expect(si.socios[0]).toMatchObject({ estado: 'activa', tokens: 0 })
    expect(noLlego(si, 'r', false).socios[0].tokens).toBe(0)
  })
  it('con la regla apagada la falta no la quita', () => {
    const d = canjear(vender(reglas(vacio, { revocaNoShow: false })))
    expect(noLlego(reservar(d, 'r'), 'r').socios[0].estado).toBe('activa')
  })
  it('una falta anterior a la compra no toca la membresía nueva', () => {
    const vieja: Reserva = { ...hold('x'), estado: 'confirmada', fecha: sumarDias(hoy, -1) }
    const d = { ...conSocio(3), reservas: [vieja] }
    expect(hacer(d, 'canchero', { tipo: 'no_llego', id: 'x', fecha: vieja.fecha, valor: true }).socios[0].estado).toBe('activa')
  })
})

describe('condiciones por cancha', () => {
  const nuevas = { ...DEMO.canchas[0].membresia, precio: 150 }
  const c = (canchaId: string, id = 's'): Cambio => ({ tipo: 'reglas_membresia', id, canchaId, reglas: nuevas, motivo: 'x' })
  it('el canchero cambia la suya al momento, con bitácora, y ninguna otra', () => {
    const d = hacer(DEMO, 'canchero', c('c-1'))
    expect(d.canchas[0].membresia.precio).toBe(150)
    expect(d.auditoria[0].resumen).toBe('Cambió: membresía de Cancha Sintética El Campito, precio: $120.00 → $150.00')
    expect(hacer(DEMO, 'canchero', c('c-2'))).toBe(DEMO)
    expect(hacer(DEMO, 'jugador', c('c-1'))).toBe(DEMO)
  })
  it('un admin la propone y se aplica con el segundo voto', () => {
    const d = hacer(DEMO, 'admin', c('c-1'))
    expect([d.canchas[0].membresia.precio, d.solicitudes[0].estado]).toEqual([120, 'abierta'])
    expect(hacer(d, 'admin', c('c-1', 'otra'))).toBe(d)
    expect(hacer(d, 'admin', { tipo: 'votar', id: 's', voto: 'si', demoId: 'u-ana' }).canchas[0].membresia.precio).toBe(150)
  })
  it('rechaza valores imposibles', () => {
    for (const malo of [{ precio: 0 }, { dias: NaN }, { tokens: 1 }]) expect(hacer(DEMO, 'canchero', { ...c('c-1'), reglas: { ...nuevas, ...malo } } as Cambio)).toBe(DEMO)
  })
  it('apagarlas no quita las ya vendidas', () => {
    const d = reglas(conSocio(), { activa: false })
    expect(socioDe(d.socios, 'c-1', YO, new Date(NOCHE))).toBeDefined()
    expect(reservar(d, 'r').reservas[0].estado).toBe('confirmada')
  })
})
