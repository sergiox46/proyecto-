import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { APP_NAME } from '../config'
import { Ball } from './SportMotion'

/** Pantalla de entrada. Con `status` muestra un avance real y espera a que la quiten. */
export function CanchaSplash({ visible, status, onFinish }: { visible: boolean; status?: string; onFinish?: () => void }) {
  const reduced = useReducedMotion()
  useEffect(() => {
    if (!visible || !onFinish) return
    const timer = setTimeout(onFinish, reduced ? 400 : 1450)
    return () => clearTimeout(timer)
  }, [visible, reduced, onFinish])
  const rise = (delay: number) => ({ initial: { opacity: 0, y: reduced ? 0 : 12 }, animate: { opacity: 1, y: 0 }, transition: { delay: reduced ? 0 : delay, duration: 0.35 } })
  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          exit={reduced ? { opacity: 0 } : { opacity: 0, scale: 1.04 }}
          transition={{ duration: 0.35, ease: 'easeOut' }}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden bg-[#070b10] px-6 text-center text-white"
        >
          <div aria-hidden className="pointer-events-none absolute size-72 rounded-full bg-emerald-500/20 blur-3xl" />
          <motion.div
            aria-hidden
            initial={reduced ? { opacity: 0 } : { x: -180, rotate: -360, scale: 0.8 }}
            animate={reduced ? { opacity: 1 } : { x: 0, rotate: 0, scale: 1 }}
            transition={{ type: 'spring', stiffness: 170, damping: 16 }}
            className="relative mb-5 grid size-20 place-items-center rounded-3xl border border-emerald-300/40 bg-gradient-to-br from-emerald-400 via-teal-400 to-lime-300 shadow-2xl shadow-emerald-500/35"
          >
            <Ball className="size-13" />
          </motion.div>
          <motion.p {...rise(0.2)} className="relative font-semibold text-emerald-400">Bienvenido a</motion.p>
          <motion.p {...rise(0.32)} className="relative font-display text-6xl leading-none font-bold">{APP_NAME}</motion.p>
          <div aria-hidden className="relative mt-7 h-1.5 w-44 overflow-hidden rounded-full bg-white/10">
            <motion.div
              initial={{ x: '-100%' }}
              animate={{ x: status ? '-35%' : '0%' }}
              transition={{ duration: reduced ? 0.3 : 1.2, ease: 'easeInOut' }}
              className="size-full bg-gradient-to-r from-emerald-400 via-lime-300 to-amber-400"
            />
          </div>
          {status && <p role="status" className="relative mt-5 text-slate-300">{status}</p>}
          {onFinish && <button type="button" onClick={onFinish} className="relative mt-3 min-h-11 px-4 text-sm font-medium text-slate-300">Entrar ahora</button>}
        </motion.div>
      )}
    </AnimatePresence>
  )
}

/** Muestra la entrada una vez por visita, mientras la app carga detrás. */
export function Welcome({ children }: { children?: ReactNode }) {
  const [visible, setVisible] = useState(() => sessionStorage.getItem('canchaya:splash') !== 'done')
  const finish = useCallback(() => {
    sessionStorage.setItem('canchaya:splash', 'done')
    setVisible(false)
  }, [])
  return (
    <>
      <CanchaSplash visible={visible} onFinish={finish} />
      {children}
    </>
  )
}
