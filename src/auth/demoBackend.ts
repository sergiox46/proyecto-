import { OTP_LENGTH, RESEND_SECONDS } from '../config'
import { AuthFailure, toAuthFailure } from './errors'
import type { AuthBackend, Contact, Profile, SessionUser } from './types'

/**
 * Servidor de Auth simulado dentro del navegador. Reproduce las reglas del real (pausa de 60 s,
 * caducidad, un solo uso, límite de intentos) y muestra los códigos en pantalla.
 * No emite sesiones de Supabase, así que no da acceso a ningún dato real.
 */
const STORE_KEY = 'canchaya:demo-store'
const CODE_TTL = 10 * 60_000
const MAX_ATTEMPTS = 5

interface DemoUser {
  user: SessionUser
  profile: Profile
}
interface Pending {
  code: string
  sentAt: number
  attempts: number
  fullName?: string
}
interface Store {
  users: DemoUser[]
  currentId: string | null
  pending: Record<string, Pending>
}

export interface DemoMessage extends Contact {
  code: string
}
type InboxListener = (message: DemoMessage | null) => void
const inboxListeners = new Set<InboxListener>()
export function onDemoMessage(listener: InboxListener) {
  inboxListeners.add(listener)
  return () => void inboxListeners.delete(listener)
}

const randomCode = () =>
  Array.from(crypto.getRandomValues(new Uint32Array(OTP_LENGTH)), (n) => n % 10).join('')

export function createDemoBackend(): AuthBackend {
  const saved = sessionStorage.getItem(STORE_KEY)
  const store: Store = saved ? JSON.parse(saved) : { users: [], currentId: null, pending: {} }
  const userListeners = new Set<(user: SessionUser | null) => void>()
  const save = () => sessionStorage.setItem(STORE_KEY, JSON.stringify(store))
  const current = () => store.users.find((u) => u.user.id === store.currentId)
  const find = ({ channel, value }: Contact) => store.users.find((u) => u.user[channel] === value)

  function openSession(id: string | null) {
    store.currentId = id
    save()
    const user = current()?.user ?? null
    userListeners.forEach((listener) => listener(user && { ...user }))
  }

  function createUser(fullName: string | null): DemoUser {
    const id = crypto.randomUUID()
    const created: DemoUser = {
      user: { id, email: null, phone: null },
      profile: {
        id, full_name: fullName, avatar_url: null, role: 'player', phone: null,
        phone_verified: false, email_verified: false, level: 1, xp_points: 0,
        matches_played: 0, streak_count: 0, membership_active: false, membership_expires_at: null,
        username: null, accent_color: 'bronze', glory_title: null, manually_verified: false,
        hide_external_banners: false, chatbot_addon_active: false, max_fields: 1, share_activity: true, allow_reminders: true,
        sports: [], location: null, age: null, onboarding_completed: false, equipped_gear: [],
      },
    }
    store.users.push(created)
    return created
  }

  function attach(target: DemoUser, { channel, value }: Contact) {
    target.user[channel] = value
    if (channel === 'phone') target.profile.phone = value
    target.profile[`${channel}_verified`] = true
  }

  function send(contact: Contact, fullName?: string) {
    const previous = store.pending[contact.value]
    const wait = previous ? Math.ceil(RESEND_SECONDS - (Date.now() - previous.sentAt) / 1000) : 0
    if (wait > 0) {
      throw toAuthFailure({ code: 'over_email_send_rate_limit', message: `only request this after ${wait} seconds` })
    }
    const code = randomCode()
    store.pending[contact.value] = { code, sentAt: Date.now(), attempts: 0, fullName: fullName ?? previous?.fullName }
    save()
    inboxListeners.forEach((listener) => listener({ ...contact, code }))
  }

  function consume(contact: Contact, code: string): Pending {
    const pending = store.pending[contact.value]
    const valid =
      pending && pending.attempts < MAX_ATTEMPTS && Date.now() - pending.sentAt < CODE_TTL && pending.code === code
    if (!valid) {
      if (pending) pending.attempts += 1
      save()
      throw toAuthFailure({ code: 'otp_expired' })
    }
    delete store.pending[contact.value]
    inboxListeners.forEach((listener) => listener(null))
    return pending
  }

  function requireUser(): DemoUser {
    const user = current()
    if (!user) throw toAuthFailure({ code: 'session_not_found' })
    return user
  }

  return {
    async settings() {
      return { google: true, facebook: true, email: true, phone: true, emailAutoconfirm: false, phoneAutoconfirm: false }
    },
    onUser(callback) {
      userListeners.add(callback)
      queueMicrotask(() => userListeners.has(callback) && callback(current()?.user ?? null))
      return () => void userListeners.delete(callback)
    },
    async signInWithProvider(provider) {
      const contact: Contact = { channel: 'email', value: `demo.${provider}@example.com` }
      let user = find(contact)
      if (!user) attach((user = createUser('Jugador de prueba')), contact)
      openSession(user.user.id)
    },
    async signInWithPassword() {
      // No guardamos contraseñas, ni siquiera simuladas.
      throw new AuthFailure('En el modo de prueba, entra con un código en lugar de la contraseña.', 'demo_password')
    },
    async signUp({ fullName, email }) {
      const contact: Contact = { channel: 'email', value: email }
      if (find(contact)) throw toAuthFailure({ code: 'user_already_exists' })
      send(contact, fullName)
      return 'code_sent'
    },
    async resendSignUp(email) {
      send({ channel: 'email', value: email })
    },
    async sendLoginCode(contact) {
      send(contact)
    },
    async verifyLoginCode(contact, code) {
      const { fullName } = consume(contact, code)
      let user = find(contact)
      if (!user) attach((user = createUser(fullName ?? null)), contact)
      openSession(user.user.id)
    },
    async sendContactCode(contact) {
      const user = requireUser()
      const owner = find(contact)
      if (owner === user) return 'verified'
      if (owner) throw toAuthFailure({ code: `${contact.channel}_exists` })
      send(contact)
      return 'code_sent'
    },
    async verifyContactCode(contact, code) {
      const user = requireUser()
      consume(contact, code)
      attach(user, contact)
      openSession(user.user.id)
    },
    async fetchProfile() {
      return { ...requireUser().profile }
    },
    async updateName(_userId, fullName) {
      requireUser().profile.full_name = fullName
      save()
    },
    async updatePassword() {
      requireUser()
    },
    async signOut() {
      openSession(null)
    },
  }
}
