import { useState } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { AuthFailure } from '../auth/errors'
import { must, useAction, useData } from '../lib/data'
import { uploadPublic } from '../lib/media'
import { db } from '../lib/supabase'
import { Card, Empty, FilePick, Load, Section, Select, Toggle } from './blocks'
import { Button, FailureNotice, Field } from './ui'

/** El admin gestiona todos los banners; el anfitrión, solo los suyos y solo en el feed (RLS). */
export function BannerManager({ admin }: { admin?: boolean }) {
  const { user } = useAuth()
  const { busy, failure, run } = useAction()
  const [image, setImage] = useState<string | null>(null)
  const list = useData('banner-manager', () => {
    const query = db.from('banners').select('*').order('created_at', { ascending: false })
    return must(admin ? query : query.eq('owner_id', user!.id))
  })
  return (
    <Section title="Banners">
      <Load from={list}>
        {(rows) => (
          <>
            {rows.length === 0 && <Empty>No hay banners.</Empty>}
            {rows.map((row) => (
              <Card key={row.id} className="space-y-3">
                <img src={row.image_url} alt="" loading="lazy" className="h-24 w-full rounded-xl object-cover" />
                <Toggle label={row.title || 'Sin título'} hint={row.placement === 'feed' ? 'En el inicio' : 'En los perfiles de cancha'} checked={row.active}
                  onChange={(active) => void run('toggle', async () => { await must(db.from('banners').update({ active }).eq('id', row.id)); await list.reload() })} />
                <Button variant="quiet" onClick={() => run('delete', async () => { await must(db.from('banners').delete().eq('id', row.id)); await list.reload() })}>Eliminar</Button>
              </Card>
            ))}
          </>
        )}
      </Load>
      <form
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault()
          const element = event.currentTarget
          const form = new FormData(element)
          void run('create', async () => {
            if (!image) throw new AuthFailure('Sube la imagen del banner.', 'missing_image')
            await must(db.from('banners').insert({ image_url: image, title: String(form.get('title')), redirect_url: String(form.get('url')), placement: String(form.get('placement') ?? 'feed') }))
            element.reset()
            setImage(null)
            await list.reload()
          })
        }}
      >
        {image && <img src={image} alt="Vista previa" className="h-24 w-full rounded-xl object-cover" />}
        <FilePick label={image ? 'Cambiar imagen' : 'Subir imagen del banner'} busy={busy === 'image'} onFiles={([file]) => run('image', async () => setImage(await uploadPublic(user!.id, file, 1200)))} />
        <Field label="Título" name="title" required maxLength={80} />
        <Field label="Enlace al tocarlo" name="url" type="url" pattern="https://.*" placeholder="https://" required />
        {admin && <Select label="Dónde aparece" name="placement" options={[{ value: 'feed', label: 'En el inicio' }, { value: 'field', label: 'En los perfiles de cancha' }]} />}
        <FailureNotice failure={failure} />
        <Button type="submit" variant="secondary" className="w-full" busy={busy === 'create'}>Agregar banner</Button>
      </form>
    </Section>
  )
}
