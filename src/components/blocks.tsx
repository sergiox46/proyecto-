import { motion } from 'framer-motion'
import { ArrowLeft, ImagePlus, LoaderCircle } from 'lucide-react'
import { useId, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import { useNavigate } from 'react-router-dom'
import type { AuthFailure } from '../auth/errors'
import type { Loaded } from '../lib/data'
import { Button, FailureNotice, inputClass } from './ui'

export function Page({ title, back, action, children }: { title: string; back?: boolean; action?: ReactNode; children: ReactNode }) {
  const navigate = useNavigate()
  return (
    <main className="safe-top mx-auto w-full max-w-md space-y-6 px-5 pb-28 lg:max-w-3xl">
      <header className="flex min-h-11 items-center gap-2">
        {back && (
          <button type="button" aria-label="Volver" onClick={() => (history.length > 1 ? navigate(-1) : navigate('/'))} className="-ml-2 grid size-11 shrink-0 place-items-center">
            <ArrowLeft aria-hidden className="size-6" />
          </button>
        )}
        <h1 className="min-w-0 flex-1 text-4xl leading-none break-words">{title}</h1>
        {action}
      </header>
      {children}
    </main>
  )
}

export const Card = ({ children, className = '' }: { children: ReactNode; className?: string }) => (
  <div className={`rounded-2xl border border-line bg-surface p-4 ${className}`}>{children}</div>
)
export const Section = ({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) => (
  <section className="space-y-3">
    <div className="flex items-center justify-between gap-3">
      <h2 className="text-2xl leading-none">{title}</h2>
      {action}
    </div>
    {children}
  </section>
)
export const Empty = ({ children, action }: { children: ReactNode; action?: ReactNode }) => (
  <div className="space-y-3 rounded-2xl border border-dashed border-line p-6 text-center text-muted">
    <p>{children}</p>
    {action}
  </div>
)

/** Muestra el estado de carga, el error con reintento o los datos. */
export function Load<T>({ from, children }: { from: Loaded<T>; children: (data: T) => ReactNode }) {
  if (from.data !== null) return <>{children(from.data)}</>
  if (from.failure) return <Retry failure={from.failure} onRetry={from.reload} />
  return (
    <div role="status" className="space-y-3">
      <span className="sr-only">Cargando</span>
      {[0, 1].map((n) => (
        <motion.div key={n} aria-hidden className="h-28 rounded-2xl bg-raised" animate={{ opacity: [1, 0.5, 1] }} transition={{ repeat: Infinity, duration: 1.4, delay: n * 0.2 }} />
      ))}
    </div>
  )
}
const Retry = ({ failure, onRetry }: { failure: AuthFailure; onRetry: () => void }) => (
  <Card className="space-y-3">
    <FailureNotice failure={failure} />
    <Button variant="secondary" className="w-full" onClick={onRetry}>
      Reintentar
    </Button>
  </Card>
)

export function Select({ label, options, ...props }: SelectHTMLAttributes<HTMLSelectElement> & { label: string; options: { value: string; label: string }[] }) {
  const id = useId()
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">
        {label}
      </label>
      <select id={id} className={inputClass} {...props}>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  )
}
export function TextArea({ label, hint, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string; hint?: string }) {
  const id = useId()
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">
        {label}
      </label>
      <textarea id={id} rows={3} aria-describedby={hint && `${id}-note`} className={`${inputClass} py-3`} {...props} />
      {hint && (
        <p id={`${id}-note`} className="mt-1.5 text-sm text-muted">
          {hint}
        </p>
      )}
    </div>
  )
}
export function Toggle({ label, hint, checked, disabled, onChange }: { label: string; hint?: string; checked: boolean; disabled?: boolean; onChange: (on: boolean) => void }) {
  return (
    <label className="flex min-h-12 cursor-pointer items-center justify-between gap-4 has-disabled:cursor-not-allowed has-disabled:opacity-60">
      <span>
        <span className="block font-medium">{label}</span>
        {hint && <span className="block text-sm text-muted">{hint}</span>}
      </span>
      <input type="checkbox" role="switch" checked={checked} disabled={disabled} onChange={(event) => onChange(event.target.checked)} className="peer sr-only" />
      <span aria-hidden className="flex h-7 w-12 shrink-0 rounded-full border border-line bg-raised p-0.5 transition-colors peer-checked:justify-end peer-checked:border-ok peer-checked:bg-ok peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-bib">
        <motion.span layout transition={{ duration: 0.15 }} className="aspect-square h-full rounded-full bg-surface shadow ring-1 ring-line" />
      </span>
    </label>
  )
}
export function FilePick({ label, busy, accept = 'image/jpeg,image/png,image/webp', multiple, onFiles }: { label: string; busy?: boolean; accept?: string; multiple?: boolean; onFiles: (files: File[]) => void }) {
  return (
    <label className="flex min-h-12 cursor-pointer items-center justify-center gap-2.5 rounded-xl border border-dashed border-muted px-4 font-semibold has-focus-visible:outline-3 has-focus-visible:outline-bib">
      {busy ? <LoaderCircle aria-hidden className="size-5 animate-spin" /> : <ImagePlus aria-hidden className="size-5" />}
      {label}
      <input
        type="file"
        accept={accept}
        multiple={multiple}
        disabled={busy}
        className="sr-only"
        onChange={(event) => {
          const files = [...(event.target.files ?? [])]
          event.target.value = ''
          if (files.length) onFiles(files)
        }}
      />
    </label>
  )
}
export const Badge = ({ tone = 'muted', children }: { tone?: 'ok' | 'warn' | 'danger' | 'muted'; children: ReactNode }) => (
  <span
    className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-sm font-medium ${{ ok: 'bg-ok/15 text-ok', warn: 'bg-bib/20 text-ink', danger: 'bg-danger/15 text-danger', muted: 'bg-raised text-muted' }[tone]}`}
  >
    {children}
  </span>
)

export function Chips<T extends string>({ label, value, onChange, items }: { label: string; value: T; onChange: (value: T) => void; items: Record<T, string> }) {
  return (
    <div role="group" aria-label={label} className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1">
      {(Object.entries(items) as [T, string][]).map(([key, text]) => (
        <button key={key} type="button" aria-pressed={value === key} onClick={() => onChange(key)} className={`min-h-11 shrink-0 rounded-xl border px-4 font-medium ${value === key ? 'border-ink bg-ink text-bg' : 'border-line bg-surface'}`}>
          {text}
        </button>
      ))}
    </div>
  )
}
export const Stat = ({ label, value }: { label: string; value: ReactNode }) => (
  <div className="flex flex-col-reverse justify-end rounded-2xl border border-line bg-surface p-4">
    <dt className="text-sm text-muted">{label}</dt>
    <dd className="font-display text-4xl leading-none font-semibold tabular-nums">{value}</dd>
  </div>
)
