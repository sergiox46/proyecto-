import { X } from 'lucide-react'
import { lazy, Suspense, useState } from 'react'
import { useAuth } from '../../auth/AuthProvider'
import { AuthFailure } from '../../auth/errors'
import { FilePick, Section, Select, TextArea } from '../../components/blocks'
import { useGuard } from '../../components/VerifiedGate'
import { Button, FailureNotice, Field } from '../../components/ui'
import { must, useAction } from '../../lib/data'
import { options, SPORTS, SURFACES } from '../../lib/domain'
import { upload, uploadPublic } from '../../lib/media'
import { db } from '../../lib/supabase'

const FieldMap = lazy(() => import('../../components/FieldMap'))

export function PhotoEditor({ photos, onChange }: { photos: string[]; onChange: (photos: string[]) => unknown }) {
  const { user } = useAuth()
  const { busy, failure, run } = useAction()
  return (
    <Section title="Fotos reales">
      <ul className="grid grid-cols-3 gap-2">
        {photos.map((url, index) => (
          <li key={url} className="relative">
            <img src={url} alt={`Foto ${index + 1}`} loading="lazy" className="h-24 w-full rounded-xl object-cover" />
            <button type="button" aria-label={`Quitar foto ${index + 1}`} onClick={() => onChange(photos.filter((item) => item !== url))} className="absolute top-0 right-0 grid size-11 place-items-center"><span className="grid size-7 place-items-center rounded-full bg-surface"><X aria-hidden className="size-4" /></span></button>
          </li>
        ))}
      </ul>
      {photos.length < 10 && <FilePick label="Agregar fotos" multiple busy={!!busy} onFiles={(files) => run('photos', async () => { const urls: string[] = []; for (const file of files.slice(0, 10 - photos.length)) urls.push(await uploadPublic(user!.id, file)); await onChange([...photos, ...urls]) })} />}
      <FailureNotice failure={failure} />
    </Section>
  )
}

export function FieldForm({ onDone }: { onDone: () => Promise<void> }) {
  const { user } = useAuth()
  const guard = useGuard()
  const { busy, failure, run } = useAction()
  const [photos, setPhotos] = useState<string[]>([])
  const [position, setPosition] = useState<{ lat: number; lng: number } | null>(null)
  const [document, setDocument] = useState<{ path: string; name: string } | null>(null)
  return (
    <form className="space-y-6" onSubmit={(event) => {
      event.preventDefault()
      const form = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>
      guard('publicar una cancha', () => void run('send', async () => {
        if (photos.length < 2) throw new AuthFailure('Sube al menos 2 fotos reales del lugar.', 'photos')
        if (!position) throw new AuthFailure('Marca en el mapa el punto exacto de la cancha.', 'position')
        if (!document) throw new AuthFailure('Sube el documento que acredita la cancha.', 'document')
        const { evidence, payment, ...field } = form
        await must(db.rpc('register_field', { p_field: { ...field, ...position, photos_json: photos }, p_evidence_url: evidence, p_document_path: document.path, p_payment_instructions: payment }))
        await onDone()
      }))
    }}>
      <p className="text-muted">Para evitar estafas, un administrador revisa cada cancha antes de publicarla.</p>
      <Section title="La cancha">
        <Field label="Nombre" name="name" required minLength={3} maxLength={80} />
        <div className="grid grid-cols-2 gap-3">
          <Select label="Deporte" name="sport" options={options(SPORTS)} />
          <Select label="Superficie" name="surface_type" options={options(SURFACES)} />
        </div>
        <Field label="Precio por hora (USD)" name="price_per_hour" type="number" inputMode="decimal" step="0.01" min={0} required />
        <TextArea label="Descripción" name="description" maxLength={1000} />
      </Section>
      <PhotoEditor photos={photos} onChange={setPhotos} />
      <Section title="Ubicación exacta">
        <Field label="Ciudad" name="city" required minLength={2} />
        <Field label="Dirección" name="location" required minLength={5} maxLength={200} />
        <p className="text-sm text-muted">Toca el mapa donde está la entrada{position ? `. Marcado: ${position.lat.toFixed(5)}, ${position.lng.toFixed(5)}` : ' o usa tu ubicación si estás ahí.'}</p>
        <Suspense fallback={<div className="h-64 rounded-2xl bg-raised" />}><FieldMap className="h-64" pick={position} onPick={setPosition} /></Suspense>
        <Button variant="secondary" className="w-full" busy={busy === 'geo'} onClick={() => run('geo', () => new Promise<void>((resolve, reject) => navigator.geolocation.getCurrentPosition(({ coords }) => { setPosition({ lat: coords.latitude, lng: coords.longitude }); resolve() }, () => reject(new AuthFailure('No pudimos ubicarte. Márcalo en el mapa.', 'geo')), { timeout: 10_000, enableHighAccuracy: true })))}>Estoy en la cancha, usar mi ubicación</Button>
      </Section>
      <Section title="Verificación">
        <Field label="Enlace que demuestre que existe" name="evidence" type="url" pattern="https://.*" required placeholder="https://" hint="Google Maps, Instagram, Facebook o tu sitio web." />
        <FilePick label={document ? `Documento listo: ${document.name}` : 'Subir documento (RUC, permiso o contrato)'} accept="image/jpeg,image/png,image/webp,application/pdf" busy={busy === 'doc'} onFiles={([file]) => run('doc', async () => setDocument({ path: await upload('field-docs', user!.id, file), name: file.name }))} />
        <p className="text-sm text-muted">Solo lo ven los administradores que revisan tu cancha.</p>
        <TextArea label="Datos para recibir el anticipo" name="payment" required minLength={5} maxLength={1000} hint="Banco, tipo y número de cuenta, y titular. Nunca escribas aquí números de tarjeta." />
      </Section>
      <FailureNotice failure={failure} />
      <Button type="submit" className="w-full" busy={busy === 'send'} disabled={!!busy}>Enviar a verificación</Button>
    </form>
  )
}
