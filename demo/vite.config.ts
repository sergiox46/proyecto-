import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url))

/** Cambia solo las piezas que hablan con el exterior. El resto es el mismo código que se publica. */
function swap(): Plugin {
  const edits: [file: string, from: string, to: string][] = [
    ['/src/App.tsx', 'import { BrowserRouter, Navigate,', `import { BrowserRouter } from '../demo/router'\nimport { Navigate,`],
    ['/src/pages/admin/Admin.tsx', 'isDevMode={import.meta.env.DEV}', 'isDevMode'],
    // El visor de la demo bloquea imágenes de otros sitios: cuadrícula en lugar de calles.
    ['/src/components/FieldMap.tsx', 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><path fill="#dfe8e2" d="M0 0h256v256H0z"/><path stroke="#fff" stroke-width="6" d="M0 64h256M0 192h256M64 0v256M192 0v256"/></svg>')}`],
    ['/src/components/FieldMap.tsx', `'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'`, `'Mapa sin calles en la demo'`],
  ]
  return {
    name: 'canchaya-demo',
    enforce: 'pre',
    async resolveId(source, importer, options) {
      if (!importer || !/\/supabase$/.test(source)) return
      const found = await this.resolve(source, importer, { ...options, skipSelf: true })
      return found?.id === here('../src/lib/supabase.ts') ? here('./supabase.ts') : found
    },
    transform(code, id) {
      for (const [file, from, to] of edits) {
        if (!id.endsWith(file)) continue
        if (!code.includes(from)) throw new Error(`La demo ya no encaja con ${file}: falta «${from}»`)
        code = code.replace(from, to)
      }
      return code
    },
  }
}

/** Publica los archivos de PGlite en formatos que cualquier servidor de páginas entrega (ver runtime.ts). */
function pgliteRuntime(): Plugin {
  const dist = here('../node_modules/@electric-sql/pglite/dist')
  return {
    name: 'pglite-runtime',
    apply: 'build',
    generateBundle(_options, bundle) {
      for (const name of Object.keys(bundle)) if (/\.(data|gz)$|-(vietnamese|extra|latin-ext)-/.test(name)) delete bundle[name]
      const emit = (fileName: string, source: string | Uint8Array) => this.emitFile({ type: 'asset', fileName: `runtime/${fileName}`, source })
      emit('pglite-fs.json', JSON.stringify({ base64: readFileSync(`${dist}/pglite.data`).toString('base64') }))
      for (const name of ['pgcrypto', 'btree_gist']) {
        const tar = (action: string, ...files: string[]) => execFileSync('tar', [action, `${dist}/${name}.tar.gz`, ...files], { maxBuffer: 2 ** 26 })
        const files = tar('-tzf').toString().trim().split('\n')
        const content = (file: string) => tar('-xOzf', file)
        emit(`${name}.wasm`, content(`lib/postgresql/${name}.so`))
        emit(`${name}.json`, JSON.stringify(Object.fromEntries(files.filter((file) => /\.(sql|control)$/.test(file)).map((file) => [file, content(file).toString()]))))
      }
    },
  }
}

export default defineConfig({
  root: here('.'),
  base: './',
  publicDir: false,
  plugins: [swap(), pgliteRuntime(), react(), tailwindcss()],
  // Sin esto, un .env con tu proyecto real acabaría dentro de la demo.
  envDir: false,
  define: { 'import.meta.env.VITE_SUPABASE_URL': '"https://demo.canchaya.invalid"', 'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY': '"demo"' },
  optimizeDeps: { exclude: ['@electric-sql/pglite'] },
  build: { outDir: here('../dist-demo'), emptyOutDir: true, target: 'es2022', chunkSizeWarningLimit: 2000,
    // Pocos archivos y con nombre fijo: volver a publicar la demo reemplaza los anteriores.
    rolldownOptions: { output: { codeSplitting: false, entryFileNames: 'app.js', assetFileNames: 'assets/[name][extname]' } } },
})
