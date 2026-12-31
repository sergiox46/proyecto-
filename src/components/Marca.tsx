/** El logo de la app. `index.html` pinta uno igual mientras carga. */
export function Logo({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="100 100 312 312" aria-hidden className={className} fill="none" stroke="var(--acento)" strokeWidth="20" strokeLinejoin="round" strokeLinecap="round">
      <path d="M172 136h168l56 240H116z" />
      <path d="M144 256h224" />
      <ellipse cx="256" cy="256" rx="50" ry="38" />
      <circle cx="256" cy="256" r="13" fill="var(--acento)" stroke="none" />
    </svg>
  )
}

/** Pantalla de arranque, mientras se comprueba la sesión. */
export function Arranque() {
  return (
    <div role="status" aria-label="Abriendo Cancha" className="grid h-dvh place-items-center bg-fondo">
      <Logo className="size-24 animate-pulse" />
    </div>
  )
}

export const IconoGoogle = () => (
  <svg viewBox="0 0 48 48" aria-hidden className="size-6 shrink-0">
    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
  </svg>
)

export const IconoFacebook = () => (
  <svg viewBox="0 0 24 24" aria-hidden className="size-6 shrink-0">
    <path fill="#1877F2" d="M24 12a12 12 0 1 0-13.88 11.85v-8.38H7.08V12h3.04V9.36c0-3 1.79-4.67 4.53-4.67 1.31 0 2.68.24 2.68.24v2.95h-1.5c-1.5 0-1.96.93-1.96 1.87V12h3.33l-.53 3.47h-2.8v8.38A12 12 0 0 0 24 12z" />
    <path fill="#fff" d="M16.67 15.47 17.2 12h-3.33V9.75c0-.95.46-1.87 1.96-1.87h1.5V4.93s-1.37-.24-2.68-.24c-2.74 0-4.53 1.66-4.53 4.67V12H7.08v3.47h3.04v8.38a12.1 12.1 0 0 0 3.75 0v-8.38z" />
  </svg>
)
