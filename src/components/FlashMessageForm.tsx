import { useId, useState, type ReactNode } from 'react'
import type { AuthFailure } from '../auth/errors'
import { TextArea, Toggle } from './blocks'
import { Button, FailureNotice, Field } from './ui'

export interface FlashMessage {
  enabled: boolean
  days: number
  message: string
}
export const fillMessage = (message: string, values: { nombre: string; dias: number; cancha: string }) =>
  message.replaceAll('{dias}', String(values.dias)).replaceAll('{cancha}', values.cancha).replaceAll('{nombre}', values.nombre)

/** Editor de los mensajes automáticos: lo usan el panel de administración y el de anfitrión. */
export function FlashMessageForm({ value, field, disabled, busy, failure, saved, onSave }: { value: FlashMessage; field: string; disabled?: boolean; busy: boolean; failure: AuthFailure | null; saved: ReactNode; onSave: (value: FlashMessage) => void }) {
  const [days, setDays] = useState(String(value.days))
  const [message, setMessage] = useState(value.message)
  const id = useId()
  return (
    <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); onSave({ enabled: value.enabled, days: Number(days), message: message.trim() }) }}>
      <Toggle label="Enviar mensajes automáticos" checked={value.enabled} disabled={disabled || busy} onChange={(enabled) => onSave({ ...value, enabled })} />
      <Field label="Días sin reservar" type="number" inputMode="numeric" min={1} max={30} required disabled={disabled} value={days} onChange={(event) => setDays(event.target.value)} hint="Entre 1 y 30. Lo habitual es de 3 a 5." />
      <TextArea label="Mensaje" required minLength={5} maxLength={280} disabled={disabled} value={message} onChange={(event) => setMessage(event.target.value)} hint="Usa {nombre}, {dias} y {cancha}." />
      <figure className="rounded-2xl rounded-tl-md bg-raised p-3" aria-labelledby={id}>
        <figcaption id={id} className="text-sm text-muted">Así lo recibe el jugador</figcaption>
        <p className="break-words">{fillMessage(message, { nombre: 'Carla', dias: Number(days) || 3, cancha: field })}</p>
      </figure>
      <FailureNotice failure={failure} />
      {saved}
      <Button type="submit" variant="secondary" className="w-full" busy={busy} disabled={disabled}>Guardar mensaje</Button>
    </form>
  )
}
