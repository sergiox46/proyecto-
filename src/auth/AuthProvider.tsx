import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { isDemo, supabaseConfig } from '../config'
import { db } from '../lib/supabase'
import { toAuthFailure, type AuthFailure } from './errors'
import type { AuthBackend, AuthSettings, Profile, SessionUser } from './types'

interface AuthState {
  backend: AuthBackend
  /** undefined mientras se restaura la sesión guardada. */
  user: SessionUser | null | undefined
  profile: Profile | null
  profileError: AuthFailure | null
  settings: AuthSettings | null
  settingsError: AuthFailure | null
  refreshProfile(): Promise<void>
}

const AuthContext = createContext<AuthState | null>(null)

export function useAuth(): AuthState {
  const value = use(AuthContext)
  if (!value) throw new Error('useAuth necesita <AuthProvider>')
  return value
}

export async function loadBackend(): Promise<AuthBackend | null> {
  if (isDemo) return (await import('./demoBackend')).createDemoBackend()
  if (!supabaseConfig) return null
  return (await import('./supabaseBackend')).createSupabaseBackend(db, supabaseConfig.url, supabaseConfig.key)
}

export function AuthProvider({ backend, children }: { backend: AuthBackend; children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null | undefined>(undefined)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [profileError, setProfileError] = useState<AuthFailure | null>(null)
  const [settings, setSettings] = useState<AuthSettings | null>(null)
  const [settingsError, setSettingsError] = useState<AuthFailure | null>(null)
  const userId = user?.id

  useEffect(() => backend.onUser(setUser), [backend])
  useEffect(() => {
    backend.settings().then(setSettings, (error) => setSettingsError(toAuthFailure(error)))
  }, [backend])

  // Se lee en un efecto y no dentro de onAuthStateChange: supabase-js se bloquea si lo llamas ahí.
  useEffect(() => {
    setProfile(null)
    setProfileError(null)
    if (!userId) return
    let active = true
    backend.fetchProfile(userId).then(
      (next) => active && setProfile(next),
      (error) => active && setProfileError(toAuthFailure(error)),
    )
    return () => {
      active = false
    }
  }, [backend, userId])

  const refreshProfile = useCallback(async () => {
    if (!userId) return
    try {
      setProfile(await backend.fetchProfile(userId))
      setProfileError(null)
    } catch (error) {
      setProfileError(toAuthFailure(error))
    }
  }, [backend, userId])

  const value = useMemo(
    () => ({ backend, user, profile, profileError, settings, settingsError, refreshProfile }),
    [backend, user, profile, profileError, settings, settingsError, refreshProfile],
  )
  return <AuthContext value={value}>{children}</AuthContext>
}

export const isFullyVerified = (profile: Profile | null) => !!profile && ((profile.email_verified && profile.phone_verified) || profile.manually_verified)
