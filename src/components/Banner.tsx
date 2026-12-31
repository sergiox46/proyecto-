import { Megaphone } from 'lucide-react'

/** Aviso general que escribe el creador. Sin texto no ocupa lugar. */
export function Banner({ texto }: { texto: string }) {
  if (!texto) return null
  return (
    <p className="flex items-start gap-3 rounded-2xl border border-acento2/40 bg-acento2/10 px-4 py-3 text-sm">
      <Megaphone size={18} aria-hidden className="mt-0.5 shrink-0 text-acento2" />
      <span className="min-w-0 break-words">{texto}</span>
    </p>
  )
}
