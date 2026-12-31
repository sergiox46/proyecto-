import { describe, expect, it } from 'vitest'
import { problemaDe } from './archivo'

const archivo = (bytes: (number | string)[], type: string) => new File([new Uint8Array(bytes.flatMap((b) => (typeof b === 'number' ? [b] : [...b].map((c) => c.charCodeAt(0)))))], 'x', { type })
describe('comprobantes', () => {
  it('acepta los cuatro formatos', async () => {
    expect(await problemaDe(archivo([0xff, 0xd8, 0xff, 0xe0], 'image/jpeg'))).toBeNull()
    expect(await problemaDe(archivo(['\x89PNG\r\n\x1a\n'], 'image/png'))).toBeNull()
    expect(await problemaDe(archivo(['RIFF', 1, 2, 3, 4, 'WEBP'], 'image/webp'))).toBeNull()
    expect(await problemaDe(archivo(['%PDF-1.7'], 'application/pdf'))).toBeNull()
  })
  it('rechaza otros tipos y los disfrazados', async () => {
    expect(await problemaDe(archivo(['<svg onload=alert(1)>'], 'image/svg+xml'))).toMatch(/JPG/)
    expect(await problemaDe(archivo(['<html><script>'], 'image/png'))).toMatch(/de verdad/)
    expect(await problemaDe(archivo(['%PDF-1.7'], 'image/jpeg'))).toMatch(/de verdad/)
    expect(await problemaDe(archivo([], 'image/png'))).toMatch(/de verdad/)
  })
  it('rechaza más de 5 MB', async () => expect(await problemaDe(new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'x', { type: 'image/png' }))).toMatch(/5 MB/))
})
