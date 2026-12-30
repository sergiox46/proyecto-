import { Crown, Share2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { Avatar } from '../components/Avatar'
import { Card, Empty, FilePick, Load, Page, Section, Select } from '../components/blocks'
import { useGuard } from '../components/VerifiedGate'
import { Button, FailureNotice } from '../components/ui'
import { must, useAction, useData } from '../lib/data'
import { formatDay, hhmm, label, SPORTS } from '../lib/domain'
import { clearInvite } from '../lib/invite'
import { uploadPublic } from '../lib/media'
import { db } from '../lib/supabase'

export function TeamPage() {
  const { id = '' } = useParams()
  const { user } = useAuth()
  const navigate = useNavigate()
  const { busy, failure, run } = useAction()
  const [copied, setCopied] = useState(false)
  const page = useData(`team:${id}`, async () => {
    const [team, members] = await Promise.all([
      must(db.from('teams').select('id, name, crest_url, sport, captain_id, matches_played, streak_count').eq('id', id).single()),
      must(db.from('team_members').select('user_id').eq('team_id', id).order('joined_at')),
    ])
    const isMember = members.some((row) => row.user_id === user!.id)
    const [cards, history, chat, friends] = await Promise.all([
      must(db.from('player_cards').select('*').in('id', members.map((row) => row.user_id))),
      isMember ? must(db.rpc('team_history', { p_team: id })) : [],
      isMember ? db.from('conversations').select('id').eq('team_id', id).maybeSingle().then(({ data }) => data?.id) : undefined,
      team.captain_id === user!.id ? must(db.rpc('my_friends')) : [],
    ])
    return { team, cards, history, chat, isMember, addable: friends.filter((row) => row.status === 'accepted' && !members.some((member) => member.user_id === row.id)) }
  })
  const act = (name: string, action: () => PromiseLike<{ data: unknown; error: unknown }>) => run(name, async () => { await must(action()); await page.reload() })
  const share = () =>
    run('share', async () => {
      const url = `${location.origin}/unirse/${await must(db.rpc('team_invite_code', { p_team: id }))}`
      if (navigator.share) await navigator.share({ title: 'Únete a mi equipo', url }).catch(() => {})
      else {
        await navigator.clipboard.writeText(url)
        setCopied(true)
      }
    })

  return (
    <Load from={page}>
      {({ team, cards, history, chat, isMember, addable }) => {
        const captain = team.captain_id === user!.id
        return (
          <Page title={team.name} back>
            <div className="flex items-center gap-5">
              <Avatar name={team.name} url={team.crest_url} size={88} />
              <dl className="grid flex-1 grid-cols-2 text-center">
                <div className="flex flex-col-reverse"><dt className="text-sm text-muted">Partidos</dt><dd className="font-display text-4xl font-semibold tabular-nums">{team.matches_played}</dd></div>
                <div className="flex flex-col-reverse"><dt className="text-sm text-muted">Semanas de racha</dt><dd className="font-display text-4xl font-semibold tabular-nums">{team.streak_count}</dd></div>
              </dl>
            </div>
            <p className="text-muted">{label(SPORTS, team.sport)}</p>
            {isMember && (
              <div className="grid grid-cols-2 gap-3">
                <Button onClick={() => chat && navigate(`/chats/${chat}`)}>Chat del equipo</Button>
                <Button variant="secondary" busy={busy === 'share'} onClick={share}><Share2 aria-hidden className="size-5" /> {copied ? 'Enlace copiado' : 'Invitar'}</Button>
              </div>
            )}
            <FailureNotice failure={failure} />
            <Section title="Plantilla">
              <ul className="divide-y divide-line rounded-2xl border border-line bg-surface px-4">
                {cards.map((player) => (
                  <li key={player.id} className="flex min-h-14 items-center gap-3">
                    <Avatar name={player.full_name} url={player.avatar_url} size={36} />
                    <span className="min-w-0 flex-1 truncate">{player.full_name ?? player.username ?? 'Jugador'}</span>
                    {player.id === team.captain_id ? (
                      <span className="flex items-center gap-1 text-sm text-muted"><Crown aria-hidden className="size-4" /> Capitán</span>
                    ) : captain && (
                      <Button variant="quiet" busy={busy === player.id} onClick={() => act(player.id!, () => db.rpc('remove_team_member', { p_team: id, p_user: player.id! }))}>Quitar</Button>
                    )}
                  </li>
                ))}
              </ul>
              {addable.length > 0 && (
                <Select label="Agregar a un amigo" value="" disabled={busy === 'add'} onChange={(event) => event.target.value && void act('add', () => db.rpc('add_team_member', { p_team: id, p_user: event.target.value }))}
                  options={[{ value: '', label: 'Elige un amigo' }, ...addable.map((row) => ({ value: row.id, label: row.full_name ?? `@${row.username}` }))]} />
              )}
            </Section>
            {isMember && (
              <Section title="Partidos">
                {history.length === 0 && <Empty>Al reservar, elige este equipo para llevar su historial.</Empty>}
                <ul className="divide-y divide-line">
                  {history.map((match) => (
                    <li key={match.id} className="flex justify-between gap-3 py-3">
                      <span>{match.field_name}</span>
                      <span className="shrink-0 text-muted">{formatDay(match.booking_date)}, {hhmm(match.start_time)}</span>
                    </li>
                  ))}
                </ul>
              </Section>
            )}
            {captain && (
              <Section title="Ajustes del capitán">
                <FilePick label="Cambiar escudo" busy={busy === 'crest'} onFiles={([file]) => run('crest', async () => { await must(db.from('teams').update({ crest_url: await uploadPublic(user!.id, file, 400) }).eq('id', id)); await page.reload() })} />
                <Button variant="secondary" className="w-full" busy={busy === 'reset'} onClick={() => act('reset', () => db.rpc('reset_team_invite', { p_team: id })).then(() => setCopied(false))}>Anular el enlace de invitación actual</Button>
              </Section>
            )}
            {isMember && (
              <Button variant="quiet" className="w-full" busy={busy === 'leave'} onClick={() => run('leave', async () => { await must(db.rpc('remove_team_member', { p_team: id, p_user: user!.id })); navigate('/comunidad?ver=equipos') })}>Salir del equipo</Button>
            )}
          </Page>
        )
      }}
    </Load>
  )
}

export function JoinTeam() {
  const { code = '' } = useParams()
  const navigate = useNavigate()
  const guard = useGuard()
  const { busy, failure, run } = useAction()
  useEffect(() => clearInvite(), [])
  return (
    <Page title="Te invitaron a un equipo">
      <Card className="space-y-4">
        <p>Al unirte entras a la plantilla y al chat del equipo.</p>
        <FailureNotice failure={failure} />
        <Button className="w-full" busy={busy === 'join'} onClick={() => guard('unirte a un equipo', () => void run('join', async () => navigate(`/equipo/${await must(db.rpc('join_team', { p_code: code }))}`, { replace: true })))}>Unirme</Button>
        <Button variant="secondary" className="w-full" onClick={() => navigate('/')}>Ahora no</Button>
      </Card>
    </Page>
  )
}
