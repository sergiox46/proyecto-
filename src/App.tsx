import { motion, MotionConfig } from 'framer-motion'
import { House, UserRound } from 'lucide-react'
import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, NavLink, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import { AuthProvider, isFullyVerified, useAuth } from './auth/AuthProvider'
import type { AuthBackend } from './auth/types'
import { Button, FailureNotice, FullScreenSpinner, spring } from './components/ui'
import { VerifiedGate } from './components/VerifiedGate'
import { isDemo } from './config'
import { AuthCallback } from './pages/AuthCallback'
import { Home } from './pages/Home'
import { Login } from './pages/Login'
import { ProfilePage } from './pages/ProfilePage'
import { Register } from './pages/Register'
import { Verify } from './pages/Verify'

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
                <Route path="/" element={<Home />} />
                <Route path="/perfil" element={<ProfilePage />} />
              </Route>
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
  return <Navigate to={isFullyVerified(profile) ? '/' : '/verificar'} replace />
}

function SignedIn() {
  const { backend, user, profile, profileError, refreshProfile } = useAuth()
  if (user === undefined) return <FullScreenSpinner />
  if (!user) return <Navigate to="/login" replace />
  if (profile) {
    return (
      <VerifiedGate>
        <Outlet />
      </VerifiedGate>
    )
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

function Tabs() {
  const { pathname } = useLocation()
  const tabs = [
    { to: '/', label: 'Inicio', Icon: House },
    { to: '/perfil', label: 'Perfil', Icon: UserRound },
  ]
  return (
    <>
      <motion.div key={pathname} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.22 }}>
        <Outlet />
      </motion.div>
      <nav aria-label="Principal" className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)]">
        <ul className="mx-auto flex max-w-md">
          {tabs.map(({ to, label, Icon }) => (
            <li key={to} className="relative flex-1">
              {pathname === to && (
                <motion.span layoutId="tab" transition={spring} className="absolute inset-x-10 top-0 h-1 rounded-b-full bg-bib" />
              )}
              <NavLink to={to} className="flex min-h-16 flex-col items-center justify-center gap-1 text-sm font-medium text-muted aria-[current=page]:text-ink">
                <Icon aria-hidden className="size-6" />
                {label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </>
  )
}
