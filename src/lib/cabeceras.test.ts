import { expect, it } from 'vitest'
import apache from '../../public/.htaccess?raw'
import netlify from '../../public/_headers?raw'
import vercel from '../../vercel.json'

it('las tres configuraciones de hosting mandan las mismas cabeceras', () => {
  const deVercel = Object.fromEntries(vercel.headers[0].headers.map((h) => [h.key, h.value]))
  const deNetlify = Object.fromEntries([...netlify.matchAll(/^ {2}([\w-]+): (.+)$/gm)].map((m) => [m[1], m[2]]))
  const deApache = Object.fromEntries([...apache.matchAll(/Header always set ([\w-]+) "(.+)"$/gm)].map((m) => [m[1], m[2]]))
  expect(deNetlify).toEqual(deVercel)
  expect(deApache).toEqual(deVercel)
  expect(deVercel).toMatchObject({ 'X-Frame-Options': 'DENY', 'X-Content-Type-Options': 'nosniff' })
  const politica = deVercel['Content-Security-Policy']
  expect(politica).toContain("frame-ancestors 'none'")
  expect(politica).toMatch(/script-src 'self';/)
})
