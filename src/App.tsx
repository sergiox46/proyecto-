import { motion, MotionConfig } from 'framer-motion'
import { CalendarDays, Compass, MessageCircle, UserRound, Users } from 'lucide-react'
import { lazy, Suspense, useEffect } from 'react'
import { BrowserRouter, Navigate, NavLink, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import { AuthProvider, isFullyVerified, useAuth } from './auth/AuthProvider'
import type { AuthBackend } from './auth/types'
import { Button, FailureNotice, FullScreenSpinner, spring } from './components/ui'
import { Card, Page } from './components/blocks'
import { VerifiedGate } from './components/VerifiedGate'
import { isDemo } from './config'
import { AuthCallback } from './pages/AuthCallback'
import { hasDatabase } from './lib/supabase'
import { pendingInvite, rememberInvite } from './lib/invite'
import { LiveProvider, useLive } from './live/LiveProvider'
import { Login } from './pages/Login'
import { Register } from './pages/Register'
import { Verify } from './pages/Verify'

const Home = lazy(() => import('./pages/Home').then((m) => ({ default: m.Home })))
const FieldPage = lazy(() => import('./pages/FieldPage').then((m) => ({ default: m.FieldPage })))
const Bookings = lazy(() => import('./pages/Bookings').then((m) => ({ default: m.Bookings })))
const Notices = lazy(() => import('./pages/Notices').then((m) => ({ default: m.Notices })))
const Community = lazy(() => import('./pages/Community').then((m) => ({ default: m.Community })))
const TeamPage = lazy(() => import('./pages/TeamPage').then((m) => ({ default: m.TeamPage })))
const JoinTeam = lazy(() => import('./pages/TeamPage').then((m) => ({ default: m.JoinTeam })))
const TournamentPage = lazy(() => import('./pages/TournamentPage').then((m) => ({ default: m.TournamentPage })))
const Chats = lazy(() => import('./pages/Chats').then((m) => ({ default: m.Chats })))
const ChatRoom = lazy(() => import('./pages/Chats').then((m) => ({ default: m.ChatRoom })))
const ProfilePage = lazy(() => import('./pages/ProfilePage').then((m) => ({ default: m.ProfilePage })))
const Host = lazy(() => import('./pages/host/Host').then((m) => ({ default: m.Host })))
const Admin = lazy(() => import('./pages/admin/Admin').then((m) => ({ default: m.Admin })))
const TestMode = lazy(() => import('./components/TestMode'))

export function App({ backend }: { backend: AuthBackend }) {
  return (
    <MotionConfig reducedMotion="user">
      <AuthProvider backend={backend}>
        <BrowserRouter>
          {isDemo && (
            <Suspense>
              <TestMode />
              <div className="h-14" />
            </Suspense>
          )}
          <Routes>
            <Route path="/auth/callback" element={<AuthCallback />} />
            <Route element={<GuestOnly />}>
              <Route path="/login" element={<Login />} />
              <Route path="/registro" element={<Register />} />
            </Route>
            <Route element={<SignedIn />}>
              <Route path="/verificar" element={<Verify />} />
              <Route element={<Tabs />}>
                <Route path="/perfil" element={<ProfilePage />} />
                <Route element={<NeedsDatabase />}>
                  <Route path="/" element={<Home />} />
                  <Route path="/cancha/:id" element={<FieldPage />} />
                  <Route path="/reservas" element={<Bookings />} />
                  <Route path="/avisos" element={<Notices />} />
                  <Route path="/comunidad" element={<Community />} />
                  <Route path="/equipo/:id" element={<TeamPage />} />
                  <Route path="/unirse/:code" element={<JoinTeam />} />
                  <Route path="/torneo/:id" element={<TournamentPage />} />
                  <Route path="/chats" element={<Chats />} />
                  <Route path="/anfitrion" element={<Host />} />
                  <Route path="/admin" element={<Admin />} />
                </Route>
              </Route>
              {hasDatabase && <Route path="/chats/:id" element={<Suspense fallback={<FullScreenSpinner />}><ChatRoom /></Suspense>} />}
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </MotionConfig>
  )
}

/** Al entrar, quien no esté verificado pasa primero por la verificación. */
function GuestOnly() {
  const { user, profile, profileError } = useAuth()
  if (user === undefined) return <FullScreenSpinner />
  if (!user) return <Outlet />
  if (!profile && !profileError) return <FullScreenSpinner />
  return <Landing verified={isFullyVerified(profile)} />
}
function Landing({ verified }: { verified: boolean }) {
  const invite = verified ? pendingInvite() : null
  return <Navigate to={!verified ? '/verificar' : invite ? `/unirse/${invite}` : '/'} replace />
}

/** El modo de prueba solo cubre cuentas y códigos; lo demás necesita la base de datos. */
function NeedsDatabase() {
  if (hasDatabase) return <Outlet />
  return (
    <Page title="Conecta Supabase">
      <Card>El modo de prueba solo simula el registro y la verificación. Para ver canchas, reservas y chats, sigue los pasos del README y configura tu proyecto.</Card>
    </Page>
  )
}

function SignedIn() {
  const { pathname } = useLocation()
  useEffect(() => rememberInvite(pathname), [pathname])
  const { backend, user, profile, profileError, refreshProfile } = useAuth()
  if (user === undefined) return <FullScreenSpinner />
  if (!user) return <Navigate to="/login" replace />
  if (profile) {
    const page = (
      <VerifiedGate>
        <Outlet />
      </VerifiedGate>
    )
    return hasDatabase ? <LiveProvider>{page}</LiveProvider> : page
  }
  if (!profileError) return <FullScreenSpinner />
  return (
    <main className="safe-top mx-auto max-w-md space-y-5 px-5">
      <h1 className="text-4xl">No pudimos abrir tu perfil</h1>
      <FailureNotice failure={profileError} />
      <Button className="w-full" onClick={refreshProfile}>
        Reintentar
      </Button>
      <Button variant="secondary" className="w-full" onClick={() => backend.signOut()}>
        Cerrar sesión
      </Button>
    </main>
  )
}

const TABS = [
  { to: '/', label: 'Inicio', Icon: Compass },
  { to: '/reservas', label: 'Reservas', Icon: CalendarDays },
  { to: '/comunidad', label: 'Comunidad', Icon: Users },
  { to: '/chats', label: 'Chats', Icon: MessageCircle },
  { to: '/perfil', label: 'Perfil', Icon: UserRound },
]
function ChatCount() {
  const { unreadChats } = useLive()
  if (!unreadChats) return null
  return (
    <span className="absolute -top-1.5 left-3.5 grid h-5 min-w-5 place-items-center rounded-full bg-bib px-1 text-xs font-bold text-on-bib">
      {Math.min(unreadChats, 99)}
      <span className="sr-only"> mensajes sin leer</span>
    </span>
  )
}

function Tabs() {
  const { pathname } = useLocation()
  useEffect(() => void window.scrollTo(0, 0), [pathname])
  return (
    <>
      <motion.div key={pathname} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.22 }}>
        <Suspense fallback={<FullScreenSpinner />}>
          <Outlet />
        </Suspense>
      </motion.div>
      <nav aria-label="Principal" className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)]">
        <ul className="mx-auto flex max-w-md">
          {TABS.map(({ to, label, Icon }) => (
            <li key={to} className="relative flex-1">
              {pathname === to && <motion.span layoutId="tab" transition={spring} className="absolute inset-x-5 top-0 h-1 rounded-b-full bg-bib" />}
              <NavLink to={to} end className="flex min-h-16 flex-col items-center justify-center gap-1 text-xs font-medium text-muted aria-[current=page]:text-ink">
                <span className="relative">
                  <Icon aria-hidden className="size-6" />
                  {to === '/chats' && hasDatabase && <ChatCount />}
                </span>
                {label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </>
  )
}
