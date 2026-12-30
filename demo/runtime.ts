import type { Extension } from '@electric-sql/pglite'

/**
 * El servidor de páginas no entrega .data ni .tar.gz. vite.config.ts publica esas piezas como JSON y .wasm,
 * y aquí se rearman con la forma que espera PGlite.
 */
const get = async (path: string) => {
  const response = await fetch(new URL(`./runtime/${path}`, document.baseURI))
  if (!response.ok) throw new Error(`No se pudo descargar ${path} (${response.status})`)
  return response
}

export async function filesystem(): Promise<Blob> {
  const { base64 } = (await (await get('pglite-fs.json')).json()) as { base64: string }
  const text = atob(base64)
  const bytes = new Uint8Array(text.length)
  for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i)
  return new Blob([bytes])
}

/** Un tar es una cabecera de 512 bytes por archivo, más el contenido rellenado a bloques de 512. */
function tar(files: [name: string, data: Uint8Array<ArrayBuffer>][]): Blob {
  const encoder = new TextEncoder()
  const parts: BlobPart[] = []
  for (const [name, data] of files) {
    const header = new Uint8Array(512)
    const put = (text: string, at: number) => header.set(encoder.encode(text), at)
    put(name, 0)
    put('0000644\0', 100)
    put('0000000\0', 108)
    put('0000000\0', 116)
    put(`${data.length.toString(8).padStart(11, '0')}\0`, 124)
    put('00000000000\0', 136)
    put('        ', 148)
    put('0', 156)
    put('ustar\x0000', 257)
    put(`${header.reduce((sum, byte) => sum + byte, 0).toString(8).padStart(6, '0')}\0 `, 148)
    parts.push(header, data, new Uint8Array((512 - (data.length % 512)) % 512))
  }
  return new Blob([...parts, new Uint8Array(1024)])
}

export const extension = (name: string): Extension => ({
  name,
  setup: async () => {
    const [texts, library] = await Promise.all([
      get(`${name}.json`).then((response) => response.json() as Promise<Record<string, string>>),
      get(`${name}.wasm`).then((response) => response.arrayBuffer()),
    ])
    const encoder = new TextEncoder()
    const bundle = tar([
      ...Object.entries(texts).map(([file, text]): [string, Uint8Array<ArrayBuffer>] => [file, encoder.encode(text)]),
      [`lib/postgresql/${name}.so`, new Uint8Array(library)],
    ])
    const zipped = await new Response(bundle.stream().pipeThrough(new CompressionStream('gzip'))).blob()
    return { bundlePath: new URL(URL.createObjectURL(zipped)) }
  },
})
