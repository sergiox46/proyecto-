import { AuthFailure, toAuthFailure } from '../src/auth/errors'
import type { AuthBackend, Contact, SessionUser } from '../src/auth/types'
import { must } from '../src/lib/data'
import { admin, session } from './engine'
import { db } from './supabase'

/** Hace de Supabase Auth: crea cuentas en la base del navegador y muestra los códigos en pantalla. */
interface Pending {
  code: string
  name?: string
  password?: string
}
export interface Mail extends Contact {
  code: string
}
type Listener<T> = (value: T) => void
const mailbox = new Set<Listener<Mail | null>>()
export const onMail = (listener: Listener<Mail | null>) => {
  mailbox.add(listener)
  return () => void mailbox.delete(listener)
}

const users = new Set<Listener<SessionUser | null>>()
const pending = new Map<string, Pending>()
const stored = ({ channel, value }: Contact) => (channel === 'phone' ? value.replace('+', '') : value)

async function current(): Promise<SessionUser | null> {
  if (!session.userId) return null
  const [user] = await admin<SessionUser>(`select id::text, email, '+' || nullif(phone, '') as phone from auth.users where id = $1`, [session.userId])
  return user ?? null
}
export async function enter(id: string | null) {
  session.userId = id
  session.id = crypto.randomUUID()
  const user = await current()
  users.forEach((listener) => listener(user))
}
const find = async (contact: Contact) =>
  (await admin<{ id: string }>(`select id::text from auth.users where ${contact.channel === 'email' ? 'email' : 'phone'} = $1`, [stored(contact)]))[0]?.id

function send(contact: Contact, extra: Partial<Pending> = {}) {
  const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000).padStart(6, '0')
  pending.set(contact.value, { ...pending.get(contact.value), ...extra, code })
  mailbox.forEach((listener) => listener({ ...contact, code }))
}
function consume(contact: Contact, code: string): Pending {
  const found = pending.get(contact.value)
  if (found?.code !== code) throw toAuthFailure({ code: 'otp_expired' })
  pending.delete(contact.value)
  mailbox.forEach((listener) => listener(null))
  return found
}
async function create(contact: Contact, { name, password }: Pending) {
  const column = contact.channel === 'email' ? 'email' : 'phone'
  const [user] = await admin<{ id: string }>(
    `insert into auth.users (${column}, ${column}_confirmed_at, encrypted_password, raw_user_meta_data)
     values ($1, now(), extensions.crypt($2, extensions.gen_salt('bf', 6)), jsonb_build_object('full_name', $3::text)) returning id::text`,
    [stored(contact), password ?? crypto.randomUUID(), name ?? null],
  )
  return user.id
}

export const backend: AuthBackend = {
  settings: async () => ({ google: false, facebook: false, email: true, phone: true, emailAutoconfirm: false, phoneAutoconfirm: false }),
  onUser(callback) {
    users.add(callback)
    void current().then((user) => users.has(callback) && callback(user))
    return () => void users.delete(callback)
  },
  async signInWithProvider() {
    throw new AuthFailure('Google y Facebook no funcionan en la demo.', 'demo_provider')
  },
  async signInWithPassword(email, password) {
    const [user] = await admin<{ id: string }>('select id::text from auth.users where email = $1 and encrypted_password = extensions.crypt($2, encrypted_password)', [email, password])
    if (!user) throw toAuthFailure({ code: 'invalid_credentials' })
    await enter(user.id)
  },
  async signUp({ fullName, email, password }) {
    const contact: Contact = { channel: 'email', value: email }
    if (await find(contact)) throw toAuthFailure({ code: 'user_already_exists' })
    send(contact, { name: fullName, password })
    return 'code_sent'
  },
  resendSignUp: async (email) => send({ channel: 'email', value: email }),
  sendLoginCode: async (contact) => send(contact),
  async verifyLoginCode(contact, code) {
    const details = consume(contact, code)
    await enter((await find(contact)) ?? (await create(contact, details)))
  },
  async sendContactCode(contact) {
    const owner = await find(contact)
    if (owner === session.userId) return 'verified'
    if (owner) throw toAuthFailure({ code: `${contact.channel}_exists` })
    send(contact)
    return 'code_sent'
  },
  async verifyContactCode(contact, code) {
    consume(contact, code)
    const column = contact.channel === 'email' ? 'email' : 'phone'
    await admin(`update auth.users set ${column} = $1, ${column}_confirmed_at = now() where id = $2`, [stored(contact), session.userId])
    const user = await current()
    users.forEach((listener) => listener(user))
  },
  fetchProfile: async (userId) => (await must(db.from('profiles').select('*').eq('id', userId).single())) as never,
  async updateName(userId, fullName) {
    await must(db.from('profiles').update({ full_name: fullName }).eq('id', userId))
  },
  async updatePassword(password) {
    await admin(`update auth.users set encrypted_password = extensions.crypt($1, extensions.gen_salt('bf', 6)) where id = $2`, [password, session.userId])
  },
  signOut: () => enter(null),
}
