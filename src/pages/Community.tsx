import { AnimatePresence } from 'framer-motion'
import { MessageCircle, UserPlus } from 'lucide-react'
import { useDeferredValue, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { Avatar } from '../components/Avatar'
import { Badge, Card, Empty, Load, Page, Section } from '../components/blocks'
import { TeamForm } from '../components/TeamForm'
import { useGuard } from '../components/VerifiedGate'
import { Button, FailureNotice, Field, Segmented } from '../components/ui'
import { must, useAction, useData } from '../lib/data'
import { formatDay, label, money, SPORTS } from '../lib/domain'
import { db } from '../lib/supabase'

type Tab = 'amigos' | 'equipos' | 'torneos'

export function Community() {
  const [params, setParams] = useSearchParams()
  const tab = (params.get('ver') as Tab) ?? 'amigos'
  return (
    <Page title="Comunidad">
      <Segmented label="Sección" value={tab} onChange={(next) => setParams({ ver: next }, { replace: true })} options={[{ value: 'amigos', label: 'Amigos' }, { value: 'equipos', label: 'Equipos' }, { value: 'torneos', label: 'Torneos' }]} />
      {tab === 'amigos' ? <Friends /> : tab === 'equipos' ? <Teams /> : <Tournaments />}
    </Page>
  )
}

function Friends() {
  const navigate = useNavigate()
  const { profile } = useAuth()
  const { busy, failure, run } = useAction()
  const [text, setText] = useState('')
  const query = useDeferredValue(text.trim().replace(/^@/, ''))
  const friends = useData('friends', () => must(db.rpc('my_friends')))
  const found = useData(`players:${query}`, async () => (query.length >= 2 ? must(db.rpc('search_players', { p_query: query })) : []))
  const known = new Set(friends.data?.map((row) => row.id))
  const act = (name: string, action: () => PromiseLike<{ data: unknown; error: unknown }>) => run(name, async () => { await must(action()); await friends.reload() })

  return (
    <>
      {!profile?.username && (
        <Card>
          Elige tu @usuario en el <Link to="/perfil" className="font-semibold underline underline-offset-4">perfil</Link> para que tus amigos te encuentren.
        </Card>
      )}
      <Field label="Buscar jugadores por @usuario" type="search" autoCapitalize="none" value={text} onChange={(event) => setText(event.target.value)} />
      <FailureNotice failure={failure} />
      {query.length >= 2 && (
        <Load from={found}>
          {(list) =>
            list.length ? (
              <ul className="divide-y divide-line">
                {list.map((player) => (
                  <li key={player.id} className="flex min-h-16 items-center gap-3">
                    <Avatar name={player.full_name} url={player.avatar_url} />
                    <span className="min-w-0 flex-1">
                      <strong className="block truncate">{player.full_name ?? player.username}</strong>
                      <span className="text-sm text-muted">@{player.username}, nivel {player.level}</span>
                    </span>
                    {known.has(player.id!) ? <Badge>En tu lista</Badge> : (
                      <Button variant="secondary" aria-label={`Agregar a @${player.username}`} busy={busy === player.id} onClick={() => act(player.id!, () => db.rpc('send_friend_request', { p_user: player.id! }))}>
                        <UserPlus aria-hidden className="size-5" />
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            ) : <p className="text-muted">Nadie usa ese nombre.</p>
          }
        </Load>
      )}
      <Load from={friends}>
        {(list) => {
          const incoming = list.filter((row) => row.status === 'pending' && row.incoming)
          const sent = list.filter((row) => row.status === 'pending' && !row.incoming)
          const accepted = list.filter((row) => row.status === 'accepted')
          return (
            <>
              {incoming.length > 0 && (
                <Section title="Quieren ser tus amigos">
                  {incoming.map((row) => (
                    <Card key={row.id} className="flex items-center gap-3">
                      <Avatar name={row.full_name} url={row.avatar_url} />
                      <strong className="min-w-0 flex-1 truncate">{row.full_name ?? row.username}</strong>
                      <Button variant="quiet" onClick={() => act(row.id, () => db.rpc('respond_friend_request', { p_id: row.friendship_id, p_accept: false }))}>Ignorar</Button>
                      <Button busy={busy === `ok${row.id}`} onClick={() => act(`ok${row.id}`, () => db.rpc('respond_friend_request', { p_id: row.friendship_id, p_accept: true }))}>Aceptar</Button>
                    </Card>
                  ))}
                </Section>
              )}
              <Section title="Tus amigos">
                {accepted.length === 0 && <Empty>Busca a alguien por su @usuario y envíale una solicitud.</Empty>}
                <ul className="divide-y divide-line">
                  {accepted.map((row) => (
                    <li key={row.id} className="flex min-h-16 items-center gap-3">
                      <span className="relative">
                        <Avatar name={row.full_name} url={row.avatar_url} />
                        {row.online && <span aria-hidden className="absolute right-0 bottom-0 size-3.5 rounded-full border-2 border-bg bg-ok" />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <strong className="block truncate">{row.full_name ?? row.username}</strong>
                        <span className="text-sm text-muted">{row.playing_at ? `Jugando en ${row.playing_at}` : row.online ? 'En línea' : `Nivel ${row.level}`}</span>
                      </span>
                      <Button variant="secondary" aria-label={`Escribir a ${row.full_name ?? row.username}`} busy={busy === row.id} onClick={() => run(row.id, async () => navigate(`/chats/${await must(db.rpc('open_direct_chat', { p_user: row.id }))}`))}>
                        <MessageCircle aria-hidden className="size-5" />
                      </Button>
                    </li>
                  ))}
                </ul>
              </Section>
              {sent.length > 0 && <p className="text-sm text-muted">Solicitudes enviadas: {sent.map((row) => `@${row.username ?? 'jugador'}`).join(', ')}</p>}
            </>
          )
        }}
      </Load>
    </>
  )
}

function Teams() {
  const { user } = useAuth()
  const guard = useGuard()
  const [creating, setCreating] = useState(false)
  const teams = useData('my-teams', async () =>
    (await must(db.from('team_members').select('teams(id, name, crest_url, sport, matches_played, streak_count, captain_id)').eq('user_id', user!.id))).map((row) => row.teams).filter((row) => row !== null),
  )
  return (
    <>
      <Button className="w-full" onClick={() => guard('crear un equipo', () => setCreating(true))}>Crear equipo</Button>
      <Load from={teams}>
        {(list) =>
          list.length ? (
            <div className="space-y-3">
              {list.map((team) => (
                <Link key={team.id} to={`/equipo/${team.id}`} className="flex items-center gap-4 rounded-2xl border border-line bg-surface p-4">
                  <Avatar name={team.name} url={team.crest_url} size={52} />
                  <span className="min-w-0 flex-1">
                    <strong className="block truncate font-display text-2xl leading-tight">{team.name}</strong>
                    <span className="text-sm text-muted">{label(SPORTS, team.sport)}, {team.matches_played} partidos</span>
                  </span>
                </Link>
              ))}
            </div>
          ) : <Empty>Crea tu equipo o pide a un capitán su enlace de invitación.</Empty>
        }
      </Load>
      <AnimatePresence>{creating && <TeamForm onClose={() => setCreating(false)} />}</AnimatePresence>
    </>
  )
}

const TOURNAMENT_STATUS = { open: 'Inscripciones abiertas', in_progress: 'En juego', completed: 'Terminado', cancelled: 'Cancelado' }
function Tournaments() {
  const list = useData('tournaments', () => must(db.from('tournaments').select('*, tournament_teams(count)').neq('status', 'cancelled').order('start_date', { ascending: false }).limit(50)))
  return (
    <Load from={list}>
      {(rows) =>
        rows.length ? (
          <div className="space-y-3">
            {rows.map((row) => (
              <Link key={row.id} to={`/torneo/${row.id}`} className="block space-y-1.5 rounded-2xl border border-line bg-surface p-4">
                <strong className="block font-display text-2xl leading-tight">{row.name}</strong>
                <span className="block text-muted">{label(SPORTS, row.sport)}, desde el {formatDay(row.start_date)}</span>
                <span className="flex flex-wrap items-center gap-2">
                  <Badge tone={row.status === 'open' ? 'ok' : 'muted'}>{label(TOURNAMENT_STATUS, row.status)}</Badge>
                  <span className="text-sm text-muted">{(row.tournament_teams as unknown as { count: number }[])[0]?.count ?? 0} de {row.max_teams} equipos, {row.entry_fee ? `inscripción ${money(row.entry_fee)}` : 'gratis'}</span>
                </span>
              </Link>
            ))}
          </div>
        ) : <Empty>Todavía no hay torneos. Los anuncian las canchas verificadas.</Empty>
      }
    </Load>
  )
}
