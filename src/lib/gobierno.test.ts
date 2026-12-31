import { describe, expect, it } from 'vitest'
import { DEMO } from '../data/demo'
import { reductor, type Cambio, type Datos } from '../state/reductor'
import { leerSistema, metricas } from './metricas'

const ahora = new Date()
const hacer = (d: Datos, c: Cambio, actorRol: 'admin' | 'jugador' | 'anfitrion' = 'admin') => reductor(d, { ...c, actor: { actorId: 'u-admin', actorRol }, ahora })
const suspender: Cambio = { tipo: 'votar', id: 's-1', voto: 'si' }

describe('votaciones', () => {
  it('con mayoría se aplica: suspende y cierra la cancha', () => {
    const d = hacer(DEMO, suspender)
    expect(d.solicitudes[0].estado).toBe('aprobada')
    expect(d.membresias.find((m) => m.cancheroId === 'u-raul')?.estado).toBe('suspendida')
    expect(d.canchas.find((c) => c.id === 'c-3')?.activa).toBe(false)
    // Y nadie la reabre mientras siga suspendida.
    expect(hacer(d, { tipo: 'cancha_activa', canchaId: 'c-3', activa: true }, 'anfitrion')).toBe(d)
  })
  it('proponer es un solo voto y no aplica nada', () => {
    const d = hacer(DEMO, { tipo: 'proponer', id: 'n', que: 'quitar_admin', objetivoId: 'u-ana', motivo: 'x' })
    expect(d.solicitudes[0]).toMatchObject({ estado: 'abierta', votos: { 'u-admin': 'si' } })
    expect(d.personal).toBe(DEMO.personal)
    expect(hacer(d, { tipo: 'votar', id: 'n', voto: 'si' })).toBe(d)
    // La afectada no vota sobre sí misma.
    expect(hacer(d, { tipo: 'votar', id: 'n', voto: 'si', demoId: 'u-ana' })).toBe(d)
    expect(hacer(d, { tipo: 'votar', id: 'n', voto: 'si', demoId: 'u-luis' }).personal.find((p) => p.id === 'u-ana')?.cargo).toBe('sin_cargo')
  })
  it('se rechaza en cuanto no puede ganar', () => {
    const d = hacer(hacer(DEMO, { tipo: 'votar', id: 's-1', voto: 'no' }), { tipo: 'votar', id: 's-1', voto: 'no', demoId: 'u-luis' })
    expect(d.solicitudes[0].estado).toBe('rechazada')
    expect(d.membresias).toBe(DEMO.membresias)
  })
  it('ni jugadores ni cancheros votan o proponen, y al creador nadie lo quita', () => {
    expect(hacer(DEMO, suspender, 'jugador')).toBe(DEMO)
    expect(hacer(DEMO, suspender, 'anfitrion')).toBe(DEMO)
    expect(hacer(DEMO, { tipo: 'proponer', id: 'n', que: 'quitar_admin', objetivoId: 'u-admin', motivo: 'x' })).toBe(DEMO)
  })
})

describe('tablero', () => {
  const hoy = `${ahora.getFullYear()}-${String(ahora.getMonth() + 1).padStart(2, '0')}-${String(ahora.getDate()).padStart(2, '0')}`
  it('cuenta ausencias, promos y membresías', () => {
    expect(metricas(DEMO, hoy, ahora)).toMatchObject({ noShows: 1, promosUsadas: 1, membresiasActivas: 3, canchasActivas: 3 })
  })
  it('Flash IA avisa sin cambiar nada', () => {
    const antes = JSON.stringify(DEMO)
    const { alertas } = leerSistema(hacer(DEMO, { tipo: 'acceso', entro: false, resumen: 'x' }), hoy, ahora)
    expect(alertas.some((a) => a.texto.includes('Cancha 2 vence en 5 días'))).toBe(true)
    expect(alertas.some((a) => a.texto.startsWith('1 intento fallido'))).toBe(true)
    expect(JSON.stringify(DEMO)).toBe(antes)
  })
  it('un registro de la bitácora no se puede modificar', () => {
    const [e] = hacer(DEMO, { tipo: 'acceso', entro: true, resumen: 'Entró' }).auditoria
    expect(() => { (e as { resumen: string }).resumen = 'otra cosa' }).toThrow()
  })
})
