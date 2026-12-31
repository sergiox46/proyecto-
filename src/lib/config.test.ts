import { describe, expect, it } from 'vitest'
import sql from '../../supabase/config.sql?raw'
import { anticiposPosibles, CATALOGO, CLAVES, CONFIG_INICIAL, definicion, esClave, limpiar, problemaConfig, rellenar, type ClaveConfig } from './config'

/** Una fila por clave, tal como se da de alta en la base. */
const semilla = CLAVES.map((k) => {
  const d = definicion(k)
  const [min, max] = d.tipo === 'texto' ? [d.opcional ? 0 : 1, d.max] : d.tipo === 'plantillas' ? [1, 300] : 'min' in d ? [d.min, d.max] : ['null', 'null']
  return `  ('${k}', '${k.split('.')[0]}', ${Boolean(d.critica)}, ${min}, ${max}, '${JSON.stringify(d.inicial).replaceAll("'", "''")}')`
}).join(',\n')

describe('catálogo de configuración', () => {
  it('todo valor inicial es válido y ya viene limpio', () => {
    for (const k of CLAVES) {
      expect([k, problemaConfig(k, CATALOGO[k].inicial)]).toEqual([k, ''])
      expect(limpiar(k, CONFIG_INICIAL[k])).toEqual(CONFIG_INICIAL[k])
    }
  })
  it('la base arranca con los mismos valores', () => expect(sql).toContain(semilla))

  it.each<[ClaveConfig, unknown]>([
    ['marca.boton_retas', '  '], ['marca.boton_retas', 'x'.repeat(25)], ['marca.color_jugador', '#101010'], ['marca.color_jugador', 'red'],
    ['seguridad.quorum', 1], ['reglas.apartado_min', NaN], ['reglas.apartado_min', 5.5], ['reglas.cupon_meta', '10'],
    ['precios.descuentos', []], ['precios.descuentos', [25, 25]], ['precios.descuentos', [100]],
    ['reglas.lluvia_mensaje', 'Hola {nombre}'], ['flash.plantillas_falto', [{ titulo: 'A', texto: '{clave}' }]], ['flash.plantillas_falto', []],
  ])('rechaza %s = %j', (k, v) => expect(problemaConfig(k, v)).not.toBe(''))

  it('acepta el banner vacío y las variables propias', () => {
    expect(problemaConfig('marca.banner_jugador', '')).toBe('')
    expect(problemaConfig('reglas.lluvia_mensaje', '{cuando} {codigo}')).toBe('')
  })
  it('rellena variables sin tocar lo desconocido', () => expect(rellenar('{a} {b} {constructor}', { a: 1 })).toBe('1 {b} {constructor}'))
  it('nunca deja al canchero sin anticipos', () => expect(anticiposPosibles({ ...CONFIG_INICIAL, 'precios.anticipos': [0, 30], 'precios.anticipo_minimo': 40 })).toEqual([40]))
  it('no acepta claves heredadas', () => expect(esClave('constructor')).toBe(false))
})
