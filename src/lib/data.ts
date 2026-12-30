import { useCallback, useEffect, useRef, useState } from 'react'
import { AuthFailure, toAuthFailure } from '../auth/errors'

interface DbError {
  code?: string
  message: string
}

/** Nuestras funciones SQL lanzan mensajes en español para el usuario; los de Postgres se traducen. */
export function toFailure(error: unknown): AuthFailure {
  if (error instanceof AuthFailure) return error
  const { code = '', message = '' } = (error ?? {}) as DbError
  const raw = `${code} · ${message}`
  if (['22023', 'P0002', 'CY001', 'CY002', 'CY003'].includes(code)) return new AuthFailure(message, code)
  if (code === '42501') {
    const internal = /permission denied|row-level security/i.test(message)
    return new AuthFailure(internal ? 'No tienes permiso para hacer esto.' : message, code, { raw })
  }
  if (code === '23505') return new AuthFailure('Eso ya existe. Prueba con otro valor.', code, { raw })
  if (code === '23514' || code === '22P02') return new AuthFailure('Revisa los datos: hay un valor no permitido.', code, { raw })
  return toAuthFailure(error)
}

/** Espera una consulta de Supabase y devuelve los datos o lanza un error legible. */
export async function must<T>(query: PromiseLike<{ data: T; error: unknown }>): Promise<NonNullable<T>> {
  const { data, error } = await query
  if (error) throw toFailure(error)
  return data as NonNullable<T>
}

export interface Loaded<T> {
  data: T | null
  failure: AuthFailure | null
  reload: () => Promise<void>
}

/** Carga datos al montar y cuando cambia `key`. Al recargar conserva lo que ya se ve. */
export function useData<T>(key: string, loader: () => Promise<T>): Loaded<T> {
  const [state, setState] = useState<{ key: string; data: T | null; failure: AuthFailure | null }>({ key, data: null, failure: null })
  const latest = useRef(loader)
  latest.current = loader
  const current = useRef(key)
  current.current = key

  const reload = useCallback(async () => {
    try {
      const data = await latest.current()
      // Descarta respuestas de una búsqueda anterior que llegan tarde.
      if (current.current === key) setState({ key, data, failure: null })
    } catch (error) {
      if (current.current === key) setState((old) => ({ key, data: old.key === key ? old.data : null, failure: toFailure(error) }))
    }
  }, [key])
  useEffect(() => void reload(), [reload])

  const fresh = state.key === key
  return { data: fresh ? state.data : null, failure: fresh ? state.failure : null, reload }
}

/** Ejecuta una acción mostrando progreso y error. `busy` guarda qué acción está en curso. */
export function useAction() {
  const [busy, setBusy] = useState<string | null>(null)
  const [failure, setFailure] = useState<AuthFailure | null>(null)
  const run = useCallback(async (name: string, action: () => Promise<unknown>): Promise<boolean> => {
    setBusy(name)
    setFailure(null)
    try {
      await action()
      return true
    } catch (error) {
      setFailure(toFailure(error))
      return false
    } finally {
      setBusy(null)
    }
  }, [])
  return { busy, failure, run, setFailure }
}
