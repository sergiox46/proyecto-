import { motion, useAnimationControls } from 'framer-motion'
import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { toAuthFailure, type AuthFailure } from '../auth/errors'
import type { Contact } from '../auth/types'
import { isDemo, isLocalSupabase, OTP_LENGTH } from '../config'
import { formatContact } from '../lib/contact'
import { clearCooldown, startCooldown, useCooldown } from '../lib/cooldown'
import { Button, FailureNotice } from './ui'

/** Pantalla del código: entrada, comprobación y reenvío con contador. Sirve para correo y SMS. */
export function CodeStep({
  contact,
  verify,
  resend,
  onVerified,
  onChange,
}: {
  contact: Contact
  verify: (code: string) => Promise<void>
  resend: () => Promise<unknown>
  onVerified?: () => void | Promise<void>
  /** Volver atrás para corregir el correo o el número. */
  onChange: () => void
}) {
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState<'verify' | 'resend' | null>(null)
  const [failure, setFailure] = useState<AuthFailure | null>(null)
  const [resent, setResent] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const shake = useAnimationControls()
  const seconds = useCooldown(contact.value)
  const id = useId()
  const isEmail = contact.channel === 'email'

  useEffect(() => input.current?.focus(), [])

  async function submit(value: string) {
    if (busy || value.length !== OTP_LENGTH) return
    setBusy('verify')
    setFailure(null)
    setResent(false)
    try {
      await verify(value)
      clearCooldown(contact.value)
      await onVerified?.()
    } catch (error) {
      const next = toAuthFailure(error, contact.channel)
      setFailure(next)
      // Si falló la red, el código sigue siendo bueno: no obligamos a escribirlo otra vez.
      if (next.code === 'otp_expired') setCode('')
      void shake.start({ x: [0, -8, 8, -5, 5, 0], transition: { duration: 0.35 } })
      input.current?.focus()
    } finally {
      setBusy(null)
    }
  }

  async function handleResend() {
    setBusy('resend')
    setFailure(null)
    setResent(false)
    try {
      await resend()
      startCooldown(contact.value)
      setCode('')
      setResent(true)
      input.current?.focus()
    } catch (error) {
      const next = toAuthFailure(error, contact.channel)
      if (next.extra.retryAfter) startCooldown(contact.value, next.extra.retryAfter)
      setFailure(next)
    } finally {
      setBusy(null)
    }
  }

  return (
    <form
      className="space-y-5"
      onSubmit={(event: FormEvent) => {
        event.preventDefault()
        void submit(code)
      }}
    >
      <p className="text-muted">
        Escribe el código de {OTP_LENGTH} dígitos que enviamos a{' '}
        <strong className="font-semibold break-words text-ink">{formatContact(contact.channel, contact.value)}</strong>.{' '}
        <button type="button" onClick={onChange} className="py-1 font-semibold text-ink underline underline-offset-4">
          {isEmail ? 'Cambiar correo' : 'Cambiar número'}
        </button>
      </p>

      <motion.div animate={shake} className="relative">
        <label htmlFor={id} className="sr-only">
          Código de verificación
        </label>
        {/* Un solo input real: así funcionan pegar, el autocompletado de SMS y los lectores de pantalla. */}
        <input
          ref={input}
          id={id}
          value={code}
          onChange={(event) => {
            const next = event.target.value.replace(/\D/g, '').slice(0, OTP_LENGTH)
            setCode(next)
            if (next.length === OTP_LENGTH) void submit(next)
          }}
          readOnly={busy === 'verify'}
          inputMode="numeric"
          autoComplete="one-time-code"
          aria-invalid={failure?.code === 'otp_expired'}
          className="peer absolute inset-0 z-10 w-full cursor-pointer opacity-0"
        />
        <div
          aria-hidden
          className="group grid gap-2"
          style={{ gridTemplateColumns: `repeat(${OTP_LENGTH}, minmax(0, 1fr))` }}
          data-invalid={failure?.code === 'otp_expired' || undefined}
        >
          {Array.from({ length: OTP_LENGTH }, (_, index) => {
            const active = index === Math.min(code.length, OTP_LENGTH - 1)
            return (
              <span
                key={index}
                className={`grid h-16 place-items-center rounded-xl border-2 bg-raised font-display text-3xl font-semibold tabular-nums transition-colors group-data-invalid:border-danger ${active ? 'border-bib' : 'border-line'}`}
              >
                {code[index] && (
                  <motion.span initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}>
                    {code[index]}
                  </motion.span>
                )}
              </span>
            )
          })}
        </div>
      </motion.div>

      <FailureNotice failure={failure} />
      <p role="status" className="text-sm font-medium text-ok empty:hidden">
        {resent ? 'Enviamos un código nuevo. El anterior ya no sirve.' : ''}
      </p>

      <Button type="submit" className="w-full" busy={busy === 'verify'} disabled={code.length !== OTP_LENGTH || !!busy}>
        Verificar
      </Button>
      <Button
        variant="secondary"
        className="w-full tabular-nums"
        busy={busy === 'resend'}
        disabled={seconds > 0 || !!busy}
        onClick={handleResend}
      >
        {seconds > 0 ? `Reenviar código en ${seconds} s` : 'Reenviar código'}
      </Button>

      {!isDemo && (
        <details className="text-sm text-muted">
          <summary className="cursor-pointer py-2 font-medium text-ink">¿No te llega el código?</summary>
          <ul className="list-disc space-y-1.5 pl-5">
            {isEmail ? (
              <>
                <li>Busca en spam y en la pestaña Promociones.</li>
                <li>Comprueba que el correo esté bien escrito.</li>
              </>
            ) : (
              <>
                <li>Comprueba el país y el número.</li>
                <li>Asegúrate de tener señal; el SMS puede tardar un par de minutos.</li>
              </>
            )}
            {import.meta.env.DEV && isEmail && isLocalSupabase && (
              <li>
                Desarrollo local: abre la bandeja en{' '}
                <a className="text-ink underline" href="http://127.0.0.1:54324" target="_blank" rel="noreferrer">
                  127.0.0.1:54324
                </a>
                .
              </li>
            )}
            {import.meta.env.DEV && isEmail && (
              <li>
                Desarrollo: si el correo trae un enlace en vez de un código, falta {'{{ .Token }}'} en las plantillas de
                Authentication &gt; Emails.
              </li>
            )}
          </ul>
        </details>
      )}
    </form>
  )
}
