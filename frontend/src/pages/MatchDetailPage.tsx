import { Link, useParams } from 'react-router-dom'
import { ChevronLeft, Trophy } from 'lucide-react'
import { useApiQuery } from '../api/hooks'
import { Avatar } from '../components/common/Avatar'
import { PageHeading } from '../components/common/PageHeading'
import { SignInGate } from '../components/common/SignInGate'
import { EmptyState, QueryState } from '../components/common/States'
import { endpoint } from '../config/api'
import { MODE_LABEL } from '../config/constants'
import { ROUTES } from '../config/routes'
import { useGameName } from '../hooks/useCatalog'
import { useAuth } from '../stores/auth'
import type { ActionLog, MatchDetail, Move, Result } from '../types'
import { formatDateTime, formatDuration, outcomeFor } from '../utils/format'

function describeMove(move: Move | undefined): string {
  if (!move) return '—'
  if (move.kind === 'word' && move.text) return move.text.trim().toUpperCase()
  if (move.board) return `${move.kind} (custom board)`
  if (move.value === undefined || move.value < 0) return move.kind
  return `${move.kind} ${move.value}`
}

function ActionTable({ actions, result }: Readonly<{ actions: ActionLog[]; result: Result }>) {
  const nameOf = (id: string) => result.players.find((player) => player.id === id)?.name ?? 'Player'
  if (actions.length === 0) return <EmptyState>No player actions were recorded for this match.</EmptyState>
  return (
    <div className="panel scroll">
      <table>
        <thead>
          <tr>
            <th scope="col">#</th>
            <th scope="col">Player</th>
            <th scope="col">Action</th>
            <th scope="col">Time</th>
          </tr>
        </thead>
        <tbody>
          {actions.map((action, index) => (
            <tr key={action.id ?? `${action.version}-${index}`}>
              <td>{index + 1}</td>
              <td>{nameOf(action.actor)}</td>
              <td>{describeMove(action.action ?? action.move)}</td>
              <td>{new Date(action.time).toLocaleTimeString()}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Summary({ detail, me }: Readonly<{ detail: MatchDetail; me: string }>) {
  const { result } = detail
  const gameName = useGameName(result.game)
  const outcome = outcomeFor(result, me)
  return (
    <>
      <PageHeading label="MATCH DETAILS" title={gameName} sub={`${outcome} · ${MODE_LABEL[result.mode]}`} />
      <section className="panel" aria-label="Summary">
        <ol className="finalScores">
          {result.players.map((player, index) => (
            <li key={player.id} className={result.winners.includes(player.id) ? 'winner' : ''}>
              <Avatar name={player.name} avatar={player.avatar} size="sm" />
              <b>{player.name}</b>
              {result.winners.includes(player.id) && <Trophy size={15} aria-label="Winner" />}
              {result.xp?.[player.id] !== undefined && (
                <small className="muted">+{result.xp[player.id]} XP</small>
              )}
              <strong>{result.scores[index] ?? 0}</strong>
            </li>
          ))}
        </ol>
        <p className="muted small">
          {formatDateTime(result.started)} · {formatDuration(detail.durationSeconds)} · ended by{' '}
          {result.reason}
        </p>
      </section>
      <h2 className="subheading">Action log</h2>
      <ActionTable actions={detail.actions} result={result} />
    </>
  )
}

function MatchDetailContent({ id, me }: Readonly<{ id: string; me: string }>) {
  const detail = useApiQuery<MatchDetail>(endpoint.match(id))
  if (detail.data?.result) return <Summary detail={detail.data} me={me} />
  return (
    <QueryState
      isLoading={detail.isLoading}
      isError={detail.isError}
      errorMessage="This match could not be found."
      onRetry={() => detail.refetch()}
    />
  )
}

export default function MatchDetailPage() {
  const { id = '' } = useParams()
  const user = useAuth((s) => s.user)
  return (
    <>
      <Link className="backLink" to={ROUTES.history}>
        <ChevronLeft size={16} aria-hidden /> Match history
      </Link>
      {user ? <MatchDetailContent id={id} me={user.id} /> : <SignInGate />}
    </>
  )
}
