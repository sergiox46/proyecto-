/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string
  readonly VITE_OTP_LENGTH?: string
  readonly VITE_DEFAULT_COUNTRY?: string
  readonly VITE_AUTH_DIAGNOSTICS?: string
  readonly VITE_DEMO_MODE?: string
}
