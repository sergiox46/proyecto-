import { useEffect, useState } from 'react'
import { RESEND_SECONDS } from '../config'

/**
 * La pausa entre envíos se guarda como hora de fin, por contacto. Así el contador sigue
 * siendo correcto si el usuario recarga, cambia de pantalla o deja la app en segundo plano.
 */
const keyFor = (contact: string) => `canchaya:resend:${contact}`

export function startCooldown(contact: string, seconds = RESEND_SECONDS) {
  sessionStorage.setItem(keyFor(contact), String(Date.now() + seconds * 1000))
}
export function clearCooldown(contact: string) {
  sessionStorage.removeItem(keyFor(contact))
}
export function remainingCooldown(contact: string): number {
  const until = Number(sessionStorage.getItem(keyFor(contact)))
  return until ? Math.max(0, Math.ceil((until - Date.now()) / 1000)) : 0
}

export function useCooldown(contact: string): number {
  const [seconds, setSeconds] = useState(() => remainingCooldown(contact))
  useEffect(() => {
    const tick = () => setSeconds(remainingCooldown(contact))
    tick()
    const timer = setInterval(tick, 500)
    return () => clearInterval(timer)
  }, [contact])
  return seconds
}
