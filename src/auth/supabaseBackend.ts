import type { User } from '@supabase/supabase-js'
import type { Db } from '../lib/supabase'
import { AuthFailure, toAuthFailure } from './errors'
import type { AuthBackend, Channel, Contact, Profile, SessionUser } from './types'

const PROFILE_COLUMNS =
  'id, full_name, username, avatar_url, accent_color, glory_title, role, phone, phone_verified, email_verified, manually_verified, level, xp_points, matches_played, streak_count, membership_active, membership_expires_at, hide_external_banners, chatbot_addon_active, max_fields, share_activity, allow_reminders, sports, location, age, onboarding_completed, equipped_gear'

/** Supabase guarda el teléfono sin "+" y usa "" cuando falta un contacto. */
const phoneFrom = (raw?: string | null) => (raw ? `+${raw.replace(/^\+/, '')}` : null)
const toSessionUser = (user: User): SessionUser => ({
  id: user.id,
  email: user.email || null,
  phone: phoneFrom(user.phone),
})
const ownsContact = (user: User, { channel, value }: Contact) =>
  channel === 'email' ? user.email?.toLowerCase() === value : phoneFrom(user.phone) === value
const isConfirmed = (user: User, channel: Channel) =>
  !!(channel === 'email' ? user.email_confirmed_at : user.phone_confirmed_at)

export function createSupabaseBackend(client: Db, url: string, key: string): AuthBackend {
  const { auth } = client

  function check<T extends { error: unknown }>(result: T, channel?: Channel): T {
    if (result.error) throw toAuthFailure(result.error, channel)
    return result
  }

  async function freshUser(): Promise<User> {
    const { data } = check(await auth.getUser())
    if (!data.user) throw toAuthFailure({ code: 'session_not_found' })
    return data.user
  }

  return {
    async settings() {
      const response = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: key } })
      if (!response.ok) throw toAuthFailure({ status: response.status, message: await response.text() })
      const body = await response.json()
      return {
        google: body.external.google,
        facebook: body.external.facebook,
        email: body.external.email,
        phone: body.external.phone,
        emailAutoconfirm: body.mailer_autoconfirm,
        phoneAutoconfirm: body.phone_autoconfirm,
      }
    },

    onUser(callback) {
      const { data } = auth.onAuthStateChange((_event, session) => callback(session ? toSessionUser(session.user) : null))
      return () => data.subscription.unsubscribe()
    },

    async signInWithProvider(provider) {
      check(await auth.signInWithOAuth({ provider, options: { redirectTo: `${location.origin}/auth/callback` } }))
    },

    async signInWithPassword(email, password) {
      check(await auth.signInWithPassword({ email, password }))
    },

    async signUp({ fullName, email, password }) {
      const { data } = check(await auth.signUp({ email, password, options: { data: { full_name: fullName } } }))
      if (data.session) return 'signed_in'
      // Si el correo ya existe, Supabase responde "ok" sin identidades y NO envía nada.
      // Sin esta comprobación el usuario esperaría un código que nunca llega.
      if (data.user?.identities?.length === 0) throw toAuthFailure({ code: 'user_already_exists' })
      return 'code_sent'
    },

    async resendSignUp(email) {
      check(await auth.resend({ type: 'signup', email }), 'email')
    },

    async sendLoginCode({ channel, value }) {
      check(
        await auth.signInWithOtp(
          channel === 'email'
            ? { email: value, options: { shouldCreateUser: true } }
            : { phone: value, options: { shouldCreateUser: true, channel: 'sms' } },
        ),
        channel,
      )
    },

    async verifyLoginCode({ channel, value }, token) {
      check(
        await auth.verifyOtp(
          channel === 'email' ? { email: value, token, type: 'email' } : { phone: value, token, type: 'sms' },
        ),
        channel,
      )
    },

    // Con sesión abierta NO sirve signInWithOtp: crearía o abriría OTRA cuenta con ese contacto.
    // updateUser envía el código y verifyOtp (phone_change / email_change) lo vincula a esta.
    async sendContactCode(contact) {
      const { channel, value } = contact
      const user = await freshUser()
      if (ownsContact(user, contact)) {
        if (isConfirmed(user, channel)) return 'verified'
        // Contacto ya guardado pero sin confirmar: updateUser no reenviaría nada.
        check(
          await auth.resend(channel === 'email' ? { type: 'signup', email: value } : { type: 'sms', phone: value }),
          channel,
        )
        return 'code_sent'
      }
      const { data } = check(
        await auth.updateUser(channel === 'email' ? { email: value } : { phone: value }),
        channel,
      )
      return data.user && ownsContact(data.user, contact) && isConfirmed(data.user, channel) ? 'verified' : 'code_sent'
    },

    async verifyContactCode(contact, token) {
      const { channel, value } = contact
      const existing = ownsContact(await freshUser(), contact)
      check(
        await auth.verifyOtp(
          channel === 'email'
            ? { email: value, token, type: existing ? 'email' : 'email_change' }
            : { phone: value, token, type: existing ? 'sms' : 'phone_change' },
        ),
        channel,
      )
    },

    async fetchProfile(userId) {
      const { data } = check(await client.from('profiles').select(PROFILE_COLUMNS).eq('id', userId).single())
      return data as Profile
    },

    async updateName(userId, fullName) {
      const { data } = check(
        await client.from('profiles').update({ full_name: fullName }).eq('id', userId).select('id'),
      )
      if (!data?.length) throw new AuthFailure('No pudimos guardar tu nombre. Vuelve a entrar.', 'not_updated')
    },

    async updatePassword(password) {
      check(await auth.updateUser({ password }))
    },

    async signOut() {
      // 'local' cierra este dispositivo incluso si el servidor no responde.
      check(await auth.signOut({ scope: 'local' }))
    },
  }
}
