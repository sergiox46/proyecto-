import { PGlite, type Transaction } from '@electric-sql/pglite'
import seed from '../supabase/seed.sql?raw'
import extras from './extras.sql?raw'
import platform from './platform.sql?raw'
import { extension, filesystem } from './runtime'

/** Postgres de verdad dentro del navegador, con las mismas migraciones y permisos (RLS) que Supabase. */
const migrations = import.meta.glob<string>('../supabase/migrations/*.sql', { query: '?raw', import: 'default', eager: true })

export interface Change {
  table: string
  event: string
  id: string | null
}
interface Relation {
  /** Tabla que tiene la clave foránea y tabla a la que apunta. */
  child: string
  parent: string
  name: string
  column: string
  target: string
  unique: boolean
}
interface Func {
  args: Record<string, string>
  set: boolean
}

let pg: PGlite
let relations: Relation[] = []
const functions = new Map<string, Func>()
const keys = new Map<string, string[]>()
const listeners = new Set<(change: Change) => void>()
export const onChange = (listener: (change: Change) => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

/** Sesión actual. Hace de JWT: la base de datos lee de aquí quién eres. */
export const session = { userId: null as string | null, id: crypto.randomUUID() as string }

export async function start(progress: (text: string) => void) {
  progress('Descargando la base de datos…')
  pg = await PGlite.create({ fsBundle: await filesystem(), extensions: { pgcrypto: extension('pgcrypto'), btree_gist: extension('btree_gist') } })
  progress('Creando tablas y permisos…')
  await pg.exec(platform)
  for (const [, sql] of Object.entries(migrations).sort(([a], [b]) => a.localeCompare(b))) {
    await pg.exec(sql.replace('create extension if not exists pg_cron;', ''))
  }
  progress('Cargando canchas de ejemplo…')
  await pg.exec(seed)
  await pg.exec(extras)

  relations = (
    await pg.query<Relation>(`
      select c.conrelid::regclass::text as child, c.confrelid::regclass::text as parent, c.conname as name, a.attname as "column", t.attname as target,
        exists (select 1 from pg_index i where i.indrelid = c.conrelid and i.indisunique and i.indnkeyatts = 1 and i.indkey[0] = c.conkey[1]) as "unique"
      from pg_constraint c
      join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
      join pg_attribute t on t.attrelid = c.confrelid and t.attnum = c.confkey[1]
      where c.contype = 'f' and c.connamespace = 'public'::regnamespace and cardinality(c.conkey) = 1`)
  ).rows
  const procs = await pg.query<{ name: string; names: string[] | null; types: string[]; set: boolean }>(`
    select p.proname as name, p.proargnames as names, p.proretset as "set",
      array(select format_type(t, null) from unnest(p.proargtypes::oid[]) with ordinality u(t, n) order by n) as types
    from pg_proc p where p.pronamespace = 'public'::regnamespace`)
  for (const row of procs.rows) {
    functions.set(row.name, { set: row.set, args: Object.fromEntries(row.types.map((type, i) => [row.names?.[i] ?? '', type])) })
  }
  const primary = await pg.query<{ table: string; columns: string[] }>(`
    select i.indrelid::regclass::text as "table", array_agg(a.attname::text) as columns
    from pg_index i join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any (i.indkey)
    where i.indisprimary group by 1`)
  for (const row of primary.rows) keys.set(row.table, row.columns)

  await pg.listen('demo_changes', (payload) => listeners.forEach((listener) => listener(JSON.parse(payload) as Change)))
  // En Supabase lo hace pg_cron.
  setInterval(() => void pg.query('select private.tick()'), 60_000)
}

/** Como superusuario: solo para lo que en Supabase hace el servidor de Auth. */
export const admin = <T>(sql: string, params: unknown[] = []) => pg.query<T>(sql, params).then((result) => result.rows)

/** Como la persona conectada, con RLS. Si falla, se deshace todo. */
export const asUser = <T>(work: (tx: Transaction) => Promise<T>) =>
  pg.transaction(async (tx) => {
    const { userId } = session
    const claims = userId ? { sub: userId, role: 'authenticated', session_id: session.id, amr: [{ method: 'password', timestamp: Math.floor(Date.now() / 1000) }] } : { role: 'anon' }
    await tx.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(claims)])
    await tx.exec(`set local role ${userId ? 'authenticated' : 'anon'}`)
    return work(tx)
  })

// --- Traductor de la API REST de Supabase (PostgREST) a SQL ------------------------------------------------------
const ident = (name: string) => `"${name.replace(/"/g, '""')}"`
const literal = (value: string) => `'${value.replace(/'/g, "''")}'`

/** Separa por comas sin romper lo que va entre paréntesis o comillas. */
function split(text: string): string[] {
  const parts: string[] = []
  let depth = 0
  let quoted = false
  let part = ''
  for (const char of text) {
    if (char === '"') quoted = !quoted
    if (!quoted && char === '(') depth++
    if (!quoted && char === ')') depth--
    if (char === ',' && !depth && !quoted) {
      parts.push(part)
      part = ''
    } else part += char
  }
  if (part) parts.push(part)
  return parts
}

function columns(table: string, select: string): string {
  return split(select)
    .map((item) => {
      const embed = /^(\w+)(?:!(\w+))?\((.*)\)$/s.exec(item.trim())
      if (!embed) return item.trim() === '*' ? `${ident(table)}.*` : `${ident(table)}.${ident(item.trim())}`
      const [, other, hint, inner] = embed
      const matches = (r: Relation) => !hint || r.name === hint
      const up = relations.find((r) => r.child === table && r.parent === other && matches(r))
      const down = relations.find((r) => r.child === other && r.parent === table && matches(r))
      const link = up ?? down
      if (!link) throw Object.assign(new Error(`Sin relación entre ${table} y ${other}`), { code: 'PGRST200' })
      const on = up
        ? `${ident(other)}.${ident(link.target)} = ${ident(table)}.${ident(link.column)}`
        : `${ident(other)}.${ident(link.column)} = ${ident(table)}.${ident(link.target)}`
      const single = !!up || link.unique
      const list = inner === 'count' ? 'count(*)' : columns(other, inner)
      const rows = `select ${list} from public.${ident(other)} where ${on}`
      return `(select ${single ? 'row_to_json(e)' : `coalesce(json_agg(e), '[]')`} from (${rows}) e) as ${ident(other)}`
    })
    .join(', ')
}

const OPERATORS: Record<string, string> = { eq: '=', neq: '<>', gt: '>', gte: '>=', lt: '<', lte: '<=' }
function condition(table: string, column: string, expression: string): string {
  const [, negated, operator, value] = /^(not\.)?(\w+)\.(.*)$/s.exec(expression)!
  const target = `${ident(table)}.${ident(column)}`
  const unquote = (text: string) => text.replace(/^"(.*)"$/s, '$1').replace(/\\(.)/g, '$1')
  let sql: string
  if (operator === 'is' && /^(null|true|false)$/.test(value)) sql = `${target} is ${value}`
  else if (operator === 'in') {
    const items = split(value.slice(1, -1)).map((item) => literal(unquote(item)))
    sql = items.length ? `${target} in (${items.join(', ')})` : 'false'
  } else if (OPERATORS[operator]) sql = `${target} ${OPERATORS[operator]} ${literal(value)}`
  else throw new Error(`Filtro no admitido: ${operator}`)
  return negated ? `not (${sql})` : sql
}

const RESERVED = ['select', 'order', 'limit', 'offset', 'columns', 'on_conflict']
function where(table: string, params: URLSearchParams): string {
  const all = [...params].filter(([name]) => !RESERVED.includes(name)).map(([name, value]) => {
    if (name !== 'or') return condition(table, name, value)
    const parts = split(value.slice(1, -1)).map((part) => {
      const dot = part.indexOf('.')
      return condition(table, part.slice(0, dot), part.slice(dot + 1))
    })
    return `(${parts.join(' or ')})`
  })
  return all.length ? ` where ${all.join(' and ')}` : ''
}
function tail(table: string, params: URLSearchParams): string {
  const order = params.getAll('order').flatMap((value) => value.split(',')).map((item) => {
    const [column, direction] = item.split('.')
    return `${ident(table)}.${ident(column)} ${direction === 'desc' ? 'desc' : 'asc'}`
  })
  const limit = Number(params.get('limit'))
  return (order.length ? ` order by ${order.join(', ')}` : '') + (limit ? ` limit ${limit}` : '')
}

async function json(tx: Transaction, sql: string): Promise<string> {
  const { rows } = await tx.query<{ body: string }>(`select coalesce(json_agg(r), '[]')::text as body from (${sql}) r`)
  return rows[0].body
}

function argument(value: unknown, type: string): string {
  if (value === null) return `null::${type}`
  if (type.endsWith('[]')) return `array(select json_array_elements_text(${literal(JSON.stringify(value))}))::${type}`
  return `${literal(typeof value === 'object' ? JSON.stringify(value) : String(value))}::${type}`
}

async function call(name: string, args: Record<string, unknown>): Promise<string> {
  const fn = functions.get(name)
  if (!fn) throw Object.assign(new Error(`No existe la función ${name}`), { code: 'PGRST202' })
  const list = Object.entries(args).map(([key, value]) => `${ident(key)} => ${argument(value, fn.args[key])}`)
  const run = `public.${ident(name)}(${list.join(', ')})`
  return asUser(async (tx) => {
    if (fn.set) return json(tx, `select * from ${run}`)
    const { rows } = await tx.query<{ body: string | null }>(`select to_json(${run})::text as body`)
    return rows[0].body || 'null'
  })
}

async function table(name: string, method: string, params: URLSearchParams, prefer: string, body: string): Promise<string> {
  const from = `public.${ident(name)}`
  const select = params.get('select')
  if (method === 'GET') return asUser((tx) => json(tx, `select ${columns(name, select ?? '*')} from ${from}${where(name, params)}${tail(name, params)}`))

  const returning = prefer.includes('return=representation') ? ` returning ${columns(name, select ?? '*')}` : ''
  let sql: string
  if (method === 'DELETE') sql = `delete from ${from}${where(name, params)}${returning}`
  else {
    const data = JSON.parse(body) as Record<string, unknown> | Record<string, unknown>[]
    const rows = Array.isArray(data) ? data : [data]
    const names = [...new Set(rows.flatMap(Object.keys))]
    const list = names.map(ident).join(', ')
    if (method === 'PATCH') {
      const changes = names.map((column) => `${ident(column)} = src.${ident(column)}`).join(', ')
      sql = `update ${from} set ${changes} from (select ${list} from json_populate_record(null::${from}, ${literal(body)})) src${where(name, params)}${returning}`
    } else {
      sql = `insert into ${from} (${list}) select ${list} from json_populate_recordset(null::${from}, ${literal(JSON.stringify(rows))})`
      if (prefer.includes('merge-duplicates')) {
        const conflict = params.get('on_conflict')?.split(',') ?? keys.get(name) ?? []
        sql += ` on conflict (${conflict.map(ident).join(', ')}) do update set ${names.map((column) => `${ident(column)} = excluded.${ident(column)}`).join(', ')}`
      }
      sql += returning
    }
  }
  return asUser(async (tx) => {
    if (!returning) {
      await tx.query(sql)
      return ''
    }
    const { rows } = await tx.query<{ body: string }>(`with r as (${sql}) select coalesce(json_agg(r), '[]')::text as body from r`)
    return rows[0].body
  })
}

/** Sustituye a la red: supabase-js cree que habla con el servidor. */
export async function rest(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const url = new URL(String(input))
  const headers = new Headers(init.headers)
  const reply = (body: string, status = 200) => new Response(status === 204 ? null : body, { status, headers: { 'content-type': 'application/json' } })
  try {
    const path = url.pathname.replace(/^\//, '')
    const body = typeof init.body === 'string' ? init.body : ''
    const name = path.replace(/^rpc\//, '')
    const result = path.startsWith('rpc/')
      ? await call(name, JSON.parse(body || '{}') as Record<string, unknown>)
      : await table(name, init.method ?? 'GET', url.searchParams, headers.get('prefer') ?? '', body)
    if (!result) return reply('', 204)
    if (!headers.get('accept')?.includes('pgrst.object')) return reply(result)
    const rows = JSON.parse(result) as unknown[]
    if (rows.length === 1) return reply(JSON.stringify(rows[0]))
    return reply(JSON.stringify({ code: 'PGRST116', message: 'Cannot coerce the result to a single JSON object', details: `The result contains ${rows.length} rows`, hint: null }), 406)
  } catch (error) {
    const { code = 'XX000', message, detail, hint } = error as { code?: string; message: string; detail?: string; hint?: string }
    return reply(JSON.stringify({ code, message, details: detail ?? null, hint: hint ?? null }), 400)
  }
}
