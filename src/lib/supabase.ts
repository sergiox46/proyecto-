import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { isDemo, supabaseConfig } from '../config'
import type { Database } from './database.types'

export type Db = SupabaseClient<Database>
export type Tables = Database['public']['Tables']
export type Row<T extends keyof Tables> = Tables[T]['Row']
export type Fn<T extends keyof Database['public']['Functions']> = Database['public']['Functions'][T]['Returns']

export const newClient = (url: string, key: string): Db =>
  createClient<Database>(url, key, {
    auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  })

const client = supabaseConfig && !isDemo ? newClient(supabaseConfig.url, supabaseConfig.key) : null
export const hasDatabase = !!client
/** Solo se usa dentro de rutas protegidas por hasDatabase (ver App.tsx). */
export const db = client as Db
