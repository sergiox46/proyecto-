import { AnimatePresence, motion, type HTMLMotionProps } from 'framer-motion'
import { CircleAlert, LoaderCircle, Wrench } from 'lucide-react'
import { useId, type InputHTMLAttributes, type ReactNode } from 'react'
import type { AuthFailure } from '../auth/errors'
import { canSwitchToDemo, isDemo, setDemo, SHOW_DIAGNOSTICS } from '../config'
import { SportButton } from './SportMotion'

export const spring = { type: 'spring', stiffness: 420, damping: 36 } as const

export function Button({
  variant = 'primary',
  busy = false,
  children,
  className = '',
  disabled,
  ...props
}: HTMLMotionProps<'button'> & { variant?: 'primary' | 'amber' | 'secondary' | 'quiet'; busy?: boolean; children: ReactNode }) {
  const shared = { ...props, disabled: disabled || busy, 'aria-busy': busy || undefined }
  const content = (
    <>
      {busy && <LoaderCircle aria-hidden className="size-5 animate-spin" />}
      {children}
    </>
  )
  if (variant === 'primary' || variant === 'amber') return <SportButton variant={variant} className={className} {...shared}>{content}</SportButton>
  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.96 }}
      transition={spring}
      className={`flex min-h-12 items-center justify-center gap-2.5 rounded-xl px-4 font-semibold disabled:opacity-55 ${variant === 'secondary' ? 'border border-line bg-raised text-ink' : 'text-ink underline decoration-go decoration-2 underline-offset-4'} ${className}`}
      {...shared}
    >
      {content}
    </motion.button>
  )
}

export const inputClass =
  'min-h-12 w-full min-w-0 rounded-xl border border-line bg-raised px-4 text-base text-ink placeholder:text-muted aria-invalid:border-danger'

export function Field({
  label,
  hint,
  error,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string; error?: string | null }) {
  const id = useId()
  const note = error || hint
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">
        {label}
      </label>
      <input id={id} className={inputClass} aria-invalid={!!error} aria-describedby={note ? `${id}-note` : undefined} {...props} />
      {note && (
        <p id={`${id}-note`} className={`mt-1.5 text-sm ${error ? 'text-danger' : 'text-muted'}`}>
          {note}
        </p>
      )}
    </div>
  )
}

export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string
  options: { value: T; label: string }[]
  value: T
  onChange: (value: T) => void
}) {
  const id = useId()
  return (
    <div role="group" aria-label={label} className="flex rounded-xl bg-raised p-1">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
          className={`relative min-h-11 flex-1 rounded-lg font-semibold ${value === option.value ? 'text-ink' : 'text-muted'}`}
        >
          {value === option.value && (
            <motion.span layoutId={id} transition={spring} className="absolute inset-0 rounded-lg border border-line bg-surface" />
          )}
          <span className="relative">{option.label}</span>
        </button>
      ))}
    </div>
  )
}

/** Error para el usuario y, solo en desarrollo o staging, qué hay que configurar. */
export function FailureNotice({ failure }: { failure: AuthFailure | null }) {
  const dev = SHOW_DIAGNOSTICS ? failure?.extra.dev : undefined
  return (
    <div role="alert">
      <AnimatePresence initial={false} mode="popLayout">
        {failure && (
          <motion.div
            key={failure.message}
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="space-y-3"
          >
            <p className="flex gap-2.5 font-medium text-danger">
              <CircleAlert aria-hidden className="mt-0.5 size-5 shrink-0" />
              <span>{failure.message}</span>
            </p>
            {dev && (
              <div className="rounded-xl border border-dashed border-muted p-4 text-sm">
                <p className="mb-2 flex items-center gap-2 font-semibold">
                  <Wrench aria-hidden className="size-4 shrink-0" />
                  Para el desarrollador: {dev.title}
                </p>
                <ol className="list-decimal space-y-1.5 pl-5 text-muted">
                  {dev.steps.map((step) => (
                    <li key={step}>{step}</li>
                  ))}
                </ol>
                {failure.extra.raw && (
                  <code className="mt-3 block rounded-lg bg-raised p-2.5 text-xs break-words">{failure.extra.raw}</code>
                )}
                {canSwitchToDemo && !isDemo && (
                  <Button variant="secondary" className="mt-3 w-full" onClick={() => setDemo(true)}>
                    Seguir en modo de prueba
                  </Button>
                )}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

export function FullScreenSpinner() {
  return (
    <div role="status" className="grid min-h-dvh place-items-center">
      <LoaderCircle aria-hidden className="size-8 animate-spin text-muted" />
      <span className="sr-only">Cargando</span>
    </div>
  )
}
