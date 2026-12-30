/** Sustituye a src/lib/supabase.ts en la compilación de la demo. */
import { PostgrestClient } from '@supabase/postgrest-js'
import { AuthFailure } from '../src/auth/errors'
import type { Database } from '../src/lib/database.types'
import type { Db } from '../src/lib/supabase'
import { asUser, onChange, rest, session, type Change } from './engine'

export type * from '../src/lib/supabase'

const ORIGIN = 'https://demo.canchaya.invalid'
/** Fotos subidas en esta visita: la base guarda una dirección https y la pantalla recibe la copia local. */
const files = new Map<string, string>()

const mediaFetch: typeof fetch = async (input, init = {}) => {
  let body = init.body
  if (typeof body === 'string') for (const [address, local] of files) body = body.replaceAll(local, address)
  const response = await rest(input as string, { ...init, body })
  if (!files.size || response.status === 204) return response
  let text = await response.text()
  for (const [address, local] of files) text = text.replaceAll(address, local)
  return new Response(text, { status: response.status, headers: response.headers })
}
const client = new PostgrestClient<Database>(ORIGIN, { fetch: mediaFetch })

const address = (bucket: string, path: string) => `${ORIGIN}/${bucket}/${path}`
const storage = {
  from: (bucket: string) => ({
    async upload(path: string, file: Blob) {
      try {
        await asUser((tx) => tx.query('insert into storage.objects (bucket_id, name) values ($1, $2)', [bucket, path]))
        files.set(address(bucket, path), URL.createObjectURL(file))
        return { data: { path }, error: null }
      } catch (error) {
        return { data: null, error }
      }
    },
    getPublicUrl: (path: string) => ({ data: { publicUrl: files.get(address(bucket, path)) ?? address(bucket, path) } }),
    async createSignedUrl(path: string) {
      const allowed = await asUser((tx) => tx.query('select 1 from storage.objects where bucket_id = $1 and name = $2', [bucket, path]))
      const signedUrl = allowed.rows.length ? files.get(address(bucket, path)) : undefined
      return { data: signedUrl ? { signedUrl } : null, error: null }
    },
  }),
}

/** Tiempo real: cada fila se vuelve a leer con los permisos de quien escucha, como hace Supabase Realtime. */
function channel() {
  const handlers: { event: string; table: string; run: (payload: { new: unknown }) => void }[] = []
  let stop = () => {}
  const deliver = async (change: Change) => {
    const wanted = handlers.filter((handler) => handler.table === change.table && handler.event === change.event)
    if (!wanted.length) return
    let row: unknown = {}
    if (change.id) {
      const query = client.from(change.table as 'notifications').select('*').eq('id', change.id)
      const { data } = await (change.table === 'notifications' ? query.eq('user_id', session.userId!) : query).maybeSingle()
      if (!data) return
      row = data
    }
    wanted.forEach((handler) => handler.run({ new: row }))
  }
  const self = {
    on(_type: string, filter: { event: string; table: string }, run: (payload: { new: unknown }) => void) {
      handlers.push({ ...filter, run })
      return self
    },
    subscribe() {
      stop = onChange((change) => void deliver(change))
      return self
    },
    close: () => stop(),
  }
  return self
}

const noPasskeys = new AuthFailure('Esta demo no puede leer tu huella. Usa «Simular biometría».', 'demo_passkey')
const auth = {
  getSession: async () => ({ data: { session: session.userId ? { user: { id: session.userId } } : null }, error: null }),
  signOut: async () => ({ error: null }),
  registerPasskey: async () => ({ data: null, error: noPasskeys }),
  passkey: { list: async () => ({ data: [], error: null }), startAuthentication: async () => ({ data: null, error: noPasskeys }) },
}
const functions = { invoke: async () => ({ data: null, error: new AuthFailure('El pago con tarjeta no funciona en la demo.', 'demo_card') }) }

export const db = {
  from: client.from.bind(client),
  rpc: client.rpc.bind(client),
  storage,
  auth,
  functions,
  channel,
  removeChannel: async (target: ReturnType<typeof channel>) => target.close(),
} as unknown as Db
export const hasDatabase = true
