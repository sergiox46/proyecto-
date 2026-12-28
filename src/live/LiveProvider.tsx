import { AnimatePresence } from 'framer-motion'
import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { db, type Row } from '../lib/supabase'
import { Celebration } from './Celebration'

export interface Streak {
  enabled: boolean
  name: string
  current: number
  best: number
  rescued: boolean
  days_to_reward: number
  reward_tokens: number
}
interface Live {
  settings: Row<'platform_settings'> | null
  features: Row<'app_features_config'> | null
  streak: Streak | null
  notifications: Row<'notifications'>[]
  unreadChats: number
  /** Cambia con cada mensaje nuevo: las pantallas de chat lo usan para recargar. */
  chatVersion: number
  refresh: () => Promise<void>
  refreshChats: () => Promise<void>
  readAll: () => Promise<void>
}
const LiveContext = createContext<Live | null>(null)
export function useLive(): Live {
  const live = use(LiveContext)
  if (!live) throw new Error('useLive necesita <LiveProvider>')
  return live
}

export function LiveProvider({ children }: { children: ReactNode }) {
  const { user, refreshProfile } = useAuth()
  const userId = user!.id
  const [settings, setSettings] = useState<Live['settings']>(null)
  const [features, setFeatures] = useState<Live['features']>(null)
  const [streak, setStreak] = useState<Streak | null>(null)
  const [notifications, setNotifications] = useState<Live['notifications']>([])
  const [unreadChats, setUnreadChats] = useState(0)
  const [chatVersion, setChatVersion] = useState(0)

  const refresh = useCallback(async () => {
    const [platform, app, list] = await Promise.all([
      db.from('platform_settings').select('*').single(),
      db.from('app_features_config').select('*').single(),
      db.from('notifications').select('*').order('created_at', { ascending: false }).limit(50),
    ])
    if (platform.data) setSettings(platform.data)
    if (app.data) setFeatures(app.data)
    if (list.data) setNotifications(list.data)
  }, [])
  const refreshChats = useCallback(async () => {
    const { data } = await db.rpc('my_conversations')
    if (data) setUnreadChats(data.reduce((sum, chat) => sum + chat.unread, 0))
  }, [])

  useEffect(() => {
    const checkIn = async () => {
      const { data } = await db.rpc('daily_check_in')
      if (data) setStreak(data as unknown as Streak)
      await refresh()
    }
    const beat = () => {
      if (document.visibilityState === 'visible') void db.rpc('heartbeat').then()
    }
    // Al volver a la app puede ser otro día, o haber avisos que no llegaron con ella en segundo plano.
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return
      beat()
      void checkIn()
      void refreshChats()
    }
    void checkIn()
    void refreshChats()
    beat()
    const timer = setInterval(beat, 60_000)
    document.addEventListener('visibilitychange', onVisible)

    const channel = db
      .channel(`live:${userId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${userId}` }, ({ new: row }) => {
        const incoming = row as Row<'notifications'>
        setNotifications((list) => (list.some((item) => item.id === incoming.id) ? list : [incoming, ...list]))
        if (incoming.celebrate) void refreshProfile()
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, () => {
        setChatVersion((version) => version + 1)
        void refreshChats()
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'conversation_members' }, () => setChatVersion((version) => version + 1))
      .subscribe()
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
      void db.removeChannel(channel)
    }
  }, [userId, refresh, refreshChats, refreshProfile])

  const markRead = useCallback(async (ids: string[]) => {
    const read_at = new Date().toISOString()
    setNotifications((list) => list.map((item) => (ids.includes(item.id) ? { ...item, read_at } : item)))
    await db.from('notifications').update({ read_at }).in('id', ids)
  }, [])
  const readAll = useCallback(async () => {
    const ids = notifications.filter((item) => !item.read_at).map((item) => item.id)
    if (ids.length) await markRead(ids)
  }, [notifications, markRead])

  // Las celebraciones pendientes se muestran juntas en un solo modal, de la más antigua a la más nueva.
  const parties = useMemo(() => notifications.filter((item) => item.celebrate && !item.read_at).reverse(), [notifications])
  const value = useMemo(
    () => ({ settings, features, streak, notifications, unreadChats, chatVersion, refresh, refreshChats, readAll }),
    [settings, features, streak, notifications, unreadChats, chatVersion, refresh, refreshChats, readAll],
  )
  return (
    <LiveContext value={value}>
      {children}
      <AnimatePresence>
        {parties.length > 0 && <Celebration items={parties} onDone={() => void markRead(parties.map((item) => item.id))} />}
      </AnimatePresence>
    </LiveContext>
  )
}
