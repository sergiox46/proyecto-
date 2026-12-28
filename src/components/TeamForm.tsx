import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { must, useAction, useData } from '../lib/data'
import { options, SPORTS } from '../lib/domain'
import { uploadPublic } from '../lib/media'
import { db } from '../lib/supabase'
import { Avatar } from './Avatar'
import { FilePick, Select } from './blocks'
import { Sheet } from './Sheet'
import { Button, FailureNotice, Field } from './ui'

/** Crea equipo + chat grupal en un paso. `preselected`: amigos elegidos desde un chat. */
export function TeamForm({ onClose, preselected = [] }: { onClose: () => void; preselected?: string[] }) {
  const { user } = useAuth()
  const navigate = useNavigate()
  const { busy, failure, run } = useAction()
  const [name, setName] = useState('')
  const [sport, setSport] = useState('football')
  const [crest, setCrest] = useState<string | null>(null)
  const [members, setMembers] = useState<string[]>(preselected)
  const friends = useData('team-friends', async () => (await must(db.rpc('my_friends'))).filter((row) => row.status === 'accepted'))
  return (
    <Sheet title="Crear equipo" onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault()
          void run('create', async () => {
            const id = await must(db.rpc('create_team', { p_name: name.trim(), p_sport: sport, p_crest_url: crest ?? undefined, p_members: members }))
            onClose()
            navigate(`/equipo/${id}`)
          })
        }}
      >
        <Field label="Nombre" maxLength={40} required minLength={2} value={name} onChange={(event) => setName(event.target.value)} />
        <Select label="Deporte" value={sport} onChange={(event) => setSport(event.target.value)} options={options(SPORTS)} />
        <div className="flex items-center gap-3">
          <Avatar name={name || 'Equipo'} url={crest} size={56} />
          <div className="flex-1">
            <FilePick label={crest ? 'Cambiar escudo' : 'Subir escudo'} busy={busy === 'crest'} onFiles={([file]) => run('crest', async () => setCrest(await uploadPublic(user!.id, file, 400)))} />
          </div>
        </div>
        {!!friends.data?.length && (
          <fieldset>
            <legend className="mb-1 text-sm font-medium">Suma a tus amigos</legend>
            {friends.data.map((friend) => (
              <label key={friend.id} className="flex min-h-12 items-center gap-3">
                <input
                  type="checkbox"
                  className="size-5 accent-bib"
                  checked={members.includes(friend.id)}
                  onChange={(event) => setMembers(event.target.checked ? [...members, friend.id] : members.filter((id) => id !== friend.id))}
                />
                <Avatar name={friend.full_name} url={friend.avatar_url} size={32} />
                {friend.full_name ?? `@${friend.username}`}
              </label>
            ))}
          </fieldset>
        )}
        <FailureNotice failure={failure} />
        <Button type="submit" className="w-full" busy={busy === 'create'} disabled={!!busy || name.trim().length < 2}>
          Crear equipo y chat
        </Button>
      </form>
    </Sheet>
  )
}
