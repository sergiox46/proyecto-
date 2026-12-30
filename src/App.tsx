import { AnimatePresence, motion, MotionConfig } from 'framer-motion'
import { Bell, CalendarCheck, House, MessageCircle, Sparkles, UserRound, Users } from 'lucide-react'
import { lazy, Suspense, useEffect, useState } from 'react'
import { BrowserRouter, Navigate, NavLink, Outlet, Route, Routes, useLocation, useOutlet, Link } from 'react-router-dom'
import { AuthProvider, isFullyVerified, useAuth } from './auth/AuthProvider'
import type { AuthBackend } from './auth/types'
import { Button, FailureNotice, FullScreenSpinner, spring } from './components/ui'
import { Card, Page } from './components/blocks'
import { SportTabTransition } from './components/SportMotion'
import { VerifiedGate } from './components/VerifiedGate'
import { APP_NAME, isDemo } from './config'
import { emptyChat, type Chat } from './flash/chat'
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
const NoticesPage = lazy(() => import('./pages/Notices').then((m) => ({ default: m.Notices })))
const Community = lazy(() => import('./pages/Community').then((m) => ({ default: m.Community })))
const TeamPage = lazy(() => import('./pages/TeamPage').then((m) => ({ default: m.TeamPage })))
const JoinTeam = lazy(() => import('./pages/TeamPage').then((m) => ({ default: m.JoinTeam })))
const TournamentPage = lazy(() => import('./pages/TournamentPage').then((m) => ({ default: m.TournamentPage })))
const Chats = lazy(() => import('./pages/Chats').then((m) => ({ default: m.Chats })))
const ChatRoom = lazy(() => import('./pages/Chats').then((m) => ({ default: m.ChatRoom })))
const ProfilePage = lazy(() => import('./pages/ProfilePage').then((m) => ({ default: m.ProfilePage })))
const Host = lazy(() => import('./pages/host/Host').then((m) => ({ default: m.Host })))
const Admin = lazy(() => import('./pages/admin/Admin').then((m) => ({ default: m.Admin })))
const FlashSheet = lazy(() => import('./flash/FlashSheet').then((m) => ({ default: m.FlashSheet })))
const TestMode = lazy(() => import('./components/TestMode'))

export function App({ backend }: { backend: AuthBackend }) {
  return (
    <MotionConfig reducedMotion="user">
      <AuthProvider backend={backend}>
        <BrowserRouter>
          {isDemo && (
            <Suspense>
              <TestMode />
              <div data-topbar className="h-14" />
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
                  <Route path="/avisos" element={<NoticesPage />} />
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
  { to: '/', label: 'Inicio', Icon: House },
  { to: '/reservas', label: 'Reservas', Icon: CalendarCheck },
  { to: '/comunidad', label: 'Equipos', Icon: Users },
  { to: '/chats', label: 'Chat', Icon: MessageCircle },
  { to: '/perfil', label: 'Perfil', Icon: UserRound },
]
const Count = ({ value, name, className }: { value: number; name: string; className: string }) =>
  value > 0 && (
    <span className={`absolute grid h-5 min-w-5 place-items-center rounded-full bg-amber px-1 text-xs font-bold text-on-amber ${className}`}>
      {value > 99 ? '99+' : value}
      <span className="sr-only"> {name}</span>
    </span>
  )
const ChatCount = () => <Count value={useLive().unreadChats} name="mensajes sin leer" className="-top-1.5 left-3.5" />
function Notices() {
  const unread = useLive().notifications.filter((item) => !item.read_at).length
  return (
    <Link to="/avisos" aria-label={unread ? `Avisos, ${unread} sin leer` : 'Avisos'} className="relative grid size-11 place-items-center rounded-full">
      <Bell aria-hidden className="size-5" />
      <Count value={unread} name="avisos" className="top-0 right-0" />
    </Link>
  )
}
const Logo = () => (
  <svg aria-hidden viewBox="0 0 40 40" className="size-9 shrink-0">
    <rect width="40" height="40" rx="11" fill="#10b981" />
    <path d="M0 20h40" stroke="#03130d" strokeWidth="2" opacity=".55" />
    <circle cx="20" cy="20" r="10" fill="none" stroke="#03130d" strokeWidth="2" opacity=".55" />
    <circle cx="20" cy="20" r="5" fill="#fff" />
  </svg>
)

/** Marco de la app: cabecera compacta, contenido con transición y pestañas. */
function Tabs() {
  const { pathname } = useLocation()
  const outlet = useOutlet()
  const [flash, setFlash] = useState(false)
  const [chat, setChat] = useState<Chat>(emptyChat)
  useEffect(() => void window.scrollTo(0, 0), [pathname])
  const tab = TABS.find((item) => item.to === pathname)
  // En los paneles de gestión no estorba: el de administración tiene su propio Flash, tras la doble verificación.
  const withFlash = hasDatabase && pathname !== '/admin' && pathname !== '/anfitrion'
  return (
    <>
      {tab && (
        <header className="safe-top sticky top-[var(--top,0px)] z-20 border-b border-line bg-bg/90 pt-[env(safe-area-inset-top)]! backdrop-blur-md">
          <div className="mx-auto flex h-14 max-w-md items-center gap-2.5 px-5 lg:max-w-4xl">
            <Logo />
            <p className="min-w-0 flex-1 leading-none">
              <span className="block font-display text-2xl leading-none font-bold">{APP_NAME}</span>
              <span aria-hidden className="text-xs font-semibold text-ok">{tab.label}</span>
            </p>
            {hasDatabase && <Notices />}
            {withFlash && <Button variant="amber" onClick={() => setFlash(true)} className="min-h-10! px-3.5! text-sm"><Sparkles aria-hidden className="size-4" /> Flash</Button>}
          </div>
        </header>
      )}
      <div className={tab ? '[--inset-top:0px]' : ''}>
        <SportTabTransition tabKey={pathname} ball={!!tab}>
          <Suspense fallback={<FullScreenSpinner />}>{outlet}</Suspense>
        </SportTabTransition>
      </div>
      {!tab && withFlash && (
        <Button variant="amber" aria-label="Flash, tu asistente" onClick={() => setFlash(true)} className="fixed! right-4 bottom-[calc(env(safe-area-inset-bottom)+5rem)] z-10 size-12 rounded-full! px-0!">
          <Sparkles aria-hidden className="size-5" />
        </Button>
      )}
      <nav aria-label="Principal" className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl">
        <ul className="mx-auto flex max-w-md">
          {TABS.map(({ to, label, Icon }) => (
            <li key={to} className="relative flex-1">
              {pathname === to && <motion.span layoutId="tab" transition={spring} className="absolute inset-x-0 top-0 mx-auto h-1 w-8 rounded-full bg-gradient-to-r from-emerald-400 via-lime-300 to-cyan-300 shadow-[0_0_12px] shadow-emerald-400/60" />}
              <NavLink to={to} end className="group flex min-h-16 flex-col items-center justify-center gap-1 text-xs font-medium text-muted aria-[current=page]:text-ink">
                <span className="relative transition-transform group-aria-[current=page]:scale-110 group-aria-[current=page]:text-ok motion-reduce:transition-none">
                  <Icon aria-hidden className="size-6" />
                  {to === '/chats' && hasDatabase && <ChatCount />}
                </span>
                {label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
      <Suspense>
        <AnimatePresence>{flash && withFlash && <FlashSheet key="flash" mode="player" chat={chat} setChat={setChat} onClose={() => setFlash(false)} />}</AnimatePresence>
      </Suspense>
    </>
  )
}
