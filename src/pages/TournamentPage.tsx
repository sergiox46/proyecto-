import { AnimatePresence } from 'framer-motion'
import { Trophy } from 'lucide-react'
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { Badge, Card, Empty, Load, Page, Section, Select, Toggle } from '../components/blocks'
import { Sheet } from '../components/Sheet'
import { useGuard } from '../components/VerifiedGate'
import { Button, FailureNotice, Field } from '../components/ui'
import { must, useAction, useData } from '../lib/data'
import { formatDay, label, money, SPORTS, standings } from '../lib/domain'
import { db, type Row } from '../lib/supabase'

type Match = Row<'tournament_matches'>

export function TournamentPage() {
  const { id = '' } = useParams()
  const { user } = useAuth()
  const navigate = useNavigate()
  const guard = useGuard()
  const { busy, failure, run } = useAction()
  const [team, setTeam] = useState('')
  const [scoring, setScoring] = useState<Match | null>(null)
  const page = useData(`tournament:${id}`, async () => {
    const [tournament, entries, matches, mine, chat] = await Promise.all([
      must(db.from('tournaments').select('*, fields(name)').eq('id', id).single()),
      must(db.from('tournament_teams').select('team_id, paid, teams(name)').eq('tournament_id', id).order('registered_at')),
      must(db.from('tournament_matches').select('*').eq('tournament_id', id).order('round').order('position')),
      must(db.from('teams').select('id, name, sport').eq('captain_id', user!.id)),
      db.from('conversations').select('id').eq('tournament_id', id).maybeSingle().then(({ data }) => data?.id),
    ])
    return { tournament, entries, matches, mine, chat, names: new Map(entries.map((row) => [row.team_id, row.teams?.name ?? 'Equipo'])) }
  })
  const act = (name: string, action: () => PromiseLike<{ data: unknown; error: unknown }>) => run(name, async () => { await must(action()); await page.reload() })

  return (
    <Load from={page}>
      {({ tournament: t, entries, matches, mine, chat, names }) => {
        const organizer = t.organizer_id === user!.id
        const eligible = mine.filter((row) => row.sport === t.sport && !names.has(row.id))
        const rounds = [...new Set(matches.map((match) => match.round))]
        const name = (teamId: string | null, match: Match) => (teamId ? names.get(teamId) : match.played_at ? 'Descansa' : 'Por definir')
        return (
          <Page title={t.name} back>
            {t.champion_team_id && (
              <div className="turf-stripes flex items-center gap-4 rounded-2xl p-5 text-chalk">
                <Trophy aria-hidden className="size-10 text-amber" />
                <p>Campeón<strong className="block font-display text-3xl leading-none">{names.get(t.champion_team_id)}</strong></p>
              </div>
            )}
            <Card className="space-y-1.5">
              <p>{label(SPORTS, t.sport)}, {t.format === 'league' ? 'todos contra todos' : 'eliminación directa'}</p>
              <p className="text-muted">Del {formatDay(t.start_date)} al {formatDay(t.end_date)}{t.fields && `, en ${t.fields.name}`}</p>
              <p>{t.entry_fee ? `Inscripción: ${money(t.entry_fee)}` : 'Inscripción gratis'}{t.prize && `. Premio: ${t.prize}`}</p>
              {t.description && <p>{t.description}</p>}
            </Card>
            {chat && <Button variant="secondary" className="w-full" onClick={() => navigate(`/chats/${chat}`)}>Chat del torneo</Button>}
            <FailureNotice failure={failure} />

            {t.status === 'open' && (
              <Section title={`Equipos (${entries.length} de ${t.max_teams})`}>
                {eligible.length > 0 ? (
                  <div className="space-y-3">
                    <Select label="Tu equipo" value={team || eligible[0].id} onChange={(event) => setTeam(event.target.value)} options={eligible.map((row) => ({ value: row.id, label: row.name }))} />
                    <Button className="w-full" busy={busy === 'join'} onClick={() => guard('inscribirte', () => void act('join', () => db.rpc('join_tournament', { p_tournament: id, p_team: team || eligible[0].id })))}>Inscribir equipo</Button>
                    {t.entry_fee > 0 && <p className="text-sm text-muted">Coordina el pago con el organizador por el chat del torneo. Tu cupo se confirma cuando lo registre.</p>}
                  </div>
                ) : !organizer && !mine.some((row) => names.has(row.id)) && <p className="text-muted">Necesitas ser capitán de un equipo de {label(SPORTS, t.sport).toLowerCase()} para inscribirte.</p>}
                <ul className="divide-y divide-line">
                  {entries.map((row) => (
                    <li key={row.team_id} className="py-1">
                      {organizer && t.entry_fee > 0 ? (
                        <Toggle label={row.teams?.name ?? ''} hint={row.paid ? 'Inscripción pagada' : 'Pago pendiente'} checked={row.paid} onChange={(paid) => void act('pay', () => db.rpc('set_tournament_payment', { p_tournament: id, p_team: row.team_id, p_paid: paid }))} />
                      ) : (
                        <span className="flex min-h-11 items-center justify-between">{row.teams?.name}<Badge tone={row.paid ? 'ok' : 'warn'}>{row.paid ? 'Confirmado' : 'Pago pendiente'}</Badge></span>
                      )}
                    </li>
                  ))}
                </ul>
                {organizer && (
                  <div className="grid grid-cols-2 gap-3">
                    <Button variant="secondary" busy={busy === 'cancel'} onClick={() => act('cancel', () => db.rpc('cancel_tournament', { p_tournament: id }))}>Cancelar torneo</Button>
                    <Button busy={busy === 'start'} disabled={entries.filter((row) => row.paid).length < 2} onClick={() => act('start', () => db.rpc('start_tournament', { p_tournament: id }))}>Iniciar</Button>
                  </div>
                )}
              </Section>
            )}

            {matches.length > 0 && t.format === 'league' && (
              <Section title="Posiciones">
                <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
                  <table className="w-full text-center tabular-nums">
                    <thead className="text-sm text-muted">
                      <tr><th scope="col" className="p-3 text-left">Equipo</th>{[['PJ', 'Partidos jugados'], ['G', 'Ganados'], ['E', 'Empatados'], ['P', 'Perdidos'], ['DG', 'Diferencia de gol'], ['Pts', 'Puntos']].map(([short, long]) => <th key={short} scope="col" className="p-2"><abbr title={long} className="no-underline">{short}</abbr></th>)}</tr>
                    </thead>
                    <tbody>
                      {standings(entries.map((row) => row.team_id), matches).map((row) => (
                        <tr key={row.id} className="border-t border-line">
                          <th scope="row" className="p-3 text-left font-medium">{names.get(row.id)}</th>
                          <td>{row.played}</td><td>{row.won}</td><td>{row.drawn}</td><td>{row.lost}</td><td>{row.goalsFor - row.goalsAgainst}</td><td className="font-bold">{row.points}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Section>
            )}
            {matches.length > 0 && (
              <Section title={t.format === 'league' ? 'Partidos' : 'Llaves'}>
                <div className="-mx-5 flex gap-4 overflow-x-auto px-5 pb-2">
                  {rounds.map((round) => (
                    <section key={round} className="flex w-64 shrink-0 flex-col justify-around gap-3">
                      <h3 className="text-lg text-muted">{t.format === 'league' ? `Jornada ${round}` : round === rounds.length ? 'Final' : round === rounds.length - 1 ? 'Semifinal' : `Ronda ${round}`}</h3>
                      {matches.filter((match) => match.round === round).map((match) => {
                        const ready = match.home_team_id && match.away_team_id
                        const body = [[match.home_team_id, match.home_score, match.away_score], [match.away_team_id, match.away_score, match.home_score]].map(([teamId, score, rival], index) => (
                          <span key={index} className={`flex justify-between gap-2 ${score !== null && Number(score) > Number(rival) ? 'font-bold' : ''}`}>
                            <span className="truncate">{name(teamId as string | null, match)}</span><span className="tabular-nums">{score ?? ''}</span>
                          </span>
                        ))
                        return organizer && ready && t.status === 'in_progress' ? (
                          <button key={match.id} type="button" onClick={() => setScoring(match)} className="space-y-1.5 rounded-xl border-2 border-line bg-surface p-3 text-left">{body}<span className="block text-sm text-muted">{match.played_at ? 'Corregir resultado' : 'Anotar resultado'}</span></button>
                        ) : <div key={match.id} className="space-y-1.5 rounded-xl border border-line bg-surface p-3">{body}</div>
                      })}
                    </section>
                  ))}
                </div>
              </Section>
            )}
            {t.status !== 'open' && matches.length === 0 && <Empty>Este torneo no tiene partidos.</Empty>}
            <AnimatePresence>
              {scoring && (
                <Sheet title="Resultado" onClose={() => setScoring(null)}>
                  <form
                    className="space-y-4"
                    onSubmit={async (event) => {
                      event.preventDefault()
                      const form = new FormData(event.currentTarget)
                      if (await act('score', () => db.rpc('record_match_result', { p_match: scoring.id, p_home: Number(form.get('home')), p_away: Number(form.get('away')) }))) setScoring(null)
                    }}
                  >
                    <div className="grid grid-cols-2 gap-3">
                      <Field label={name(scoring.home_team_id, scoring) ?? ''} name="home" type="number" inputMode="numeric" min={0} max={999} required defaultValue={scoring.home_score ?? ''} />
                      <Field label={name(scoring.away_team_id, scoring) ?? ''} name="away" type="number" inputMode="numeric" min={0} max={999} required defaultValue={scoring.away_score ?? ''} />
                    </div>
                    {t.format === 'knockout' && <p className="text-sm text-muted">Si hubo empate, incluye los penales en el marcador.</p>}
                    <FailureNotice failure={failure} />
                    <Button type="submit" className="w-full" busy={busy === 'score'}>Guardar resultado</Button>
                  </form>
                </Sheet>
              )}
            </AnimatePresence>
          </Page>
        )
      }}
    </Load>
  )
}
