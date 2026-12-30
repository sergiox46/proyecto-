export type Channel = 'email' | 'phone'
export type Provider = 'google' | 'facebook'
export type UserRole = 'admin' | 'owner' | 'player'

/** `value` es el correo en minúsculas o el teléfono en E.164 (+593...). */
export interface Contact {
  channel: Channel
  value: string
}

export interface SessionUser {
  id: string
  email: string | null
  phone: string | null
}

export interface Profile {
  id: string
  full_name: string | null
  avatar_url: string | null
  role: UserRole
  phone: string | null
  phone_verified: boolean
  email_verified: boolean
  level: number
  xp_points: number
  matches_played: number
  streak_count: number
  membership_active: boolean
  membership_expires_at: string | null
  username: string | null
  accent_color: string
  glory_title: string | null
  manually_verified: boolean
  hide_external_banners: boolean
  chatbot_addon_active: boolean
  max_fields: number
  share_activity: boolean
  allow_reminders: boolean
  sports: string[]
  location: string | null
  age: number | null
  onboarding_completed: boolean
  equipped_gear: string[]
}

export interface AuthSettings {
  google: boolean
  facebook: boolean
  email: boolean
  phone: boolean
  /** true = Supabase da por verificado el contacto sin enviar código. Agujero de seguridad. */
  emailAutoconfirm: boolean
  phoneAutoconfirm: boolean
}

export interface SignUpInput {
  fullName: string
  email: string
  password: string
}

export interface AuthBackend {
  settings(): Promise<AuthSettings>
  onUser(callback: (user: SessionUser | null) => void): () => void

  signInWithProvider(provider: Provider): Promise<void>
  signInWithPassword(email: string, password: string): Promise<void>
  signUp(input: SignUpInput): Promise<'code_sent' | 'signed_in'>
  resendSignUp(email: string): Promise<void>

  /** Entrar o registrarse sin contraseña. */
  sendLoginCode(contact: Contact): Promise<void>
  verifyLoginCode(contact: Contact, code: string): Promise<void>

  /** Añadir y verificar un contacto en la cuenta que ya tiene la sesión abierta. */
  sendContactCode(contact: Contact): Promise<'code_sent' | 'verified'>
  verifyContactCode(contact: Contact, code: string): Promise<void>

  fetchProfile(userId: string): Promise<Profile>
  updateName(userId: string, fullName: string): Promise<void>
  updatePassword(password: string): Promise<void>
  signOut(): Promise<void>
}
