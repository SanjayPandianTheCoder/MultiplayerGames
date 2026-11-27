import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useApiQuery, withQuery } from '../api/hooks'
import { PageHeading } from '../components/common/PageHeading'
import { SignInGate } from '../components/common/SignInGate'
import { EmptyState, QueryState } from '../components/common/States'
import { ENDPOINTS } from '../config/api'
import { MODE_LABEL } from '../config/constants'
import { paths } from '../config/routes'
import { LIMITS } from '../config/timing'
import { useGames } from '../hooks/useCatalog'
import { useAuth } from '../stores/auth'
import type { Game, Outcome, Paged, Result, RoomMode } from '../types'
import { formatDateTime, formatDuration, outcomeFor, resultDurationSeconds, scoreLine } from '../utils/format'

const OUTCOMES: Outcome[] = ['Victory', 'Defeat', 'Draw', 'Cancelled']
const MODES: RoomMode[] = ['Quick', 'Private', 'Public']

interface HistoryFilters {
  game: string
  result: string
  mode: string
  from: string
  to: string
}

const EMPTY_FILTERS: HistoryFilters = { game: '', result: '', mode: '', from: '', to: '' }

interface FilterBarProps {
  games: Game[]
  value: HistoryFilters
  onChange: (value: HistoryFilters) => void
}

function HistoryFilterBar({ games, value, onChange }: Readonly<FilterBarProps>) {
  const set = (patch: Partial<HistoryFilters>) => onChange({ ...value, ...patch })
  return (
    <div className="filters">
      <select aria-label="Game filter" value={value.game} onChange={(e) => set({ game: e.target.value })}>
        <option value="">All games</option>
        {games.map((game) => (
          <option key={game.id} value={game.id}>
            {game.name}
          </option>
        ))}
      </select>
      <select
        aria-label="Result filter"
        value={value.result}
        onChange={(e) => set({ result: e.target.value })}
      >
        <option value="">All results</option>
        {OUTCOMES.map((outcome) => (
          <option key={outcome}>{outcome}</option>
        ))}
      </select>
      <select aria-label="Mode filter" value={value.mode} onChange={(e) => set({ mode: e.target.value })}>
        <option value="">All modes</option>
        {MODES.map((mode) => (
          <option key={mode} value={mode}>
            {MODE_LABEL[mode]}
          </option>
        ))}
      </select>
      <label className="inline">
        From
        <input type="date" value={value.from} onChange={(e) => set({ from: e.target.value })} />
      </label>
      <label className="inline">
        Until
        <input type="date" value={value.to} onChange={(e) => set({ to: e.target.value })} />
      </label>
    </div>
  )
}

function MatchRow({ result, me, gameName }: Readonly<{ result: Result; me: string; gameName: string }>) {
  const outcome = outcomeFor(result, me)
  return (
    <article className="panel matchRow" aria-label={`${gameName} ${outcome}`}>
      <div className="row">
        <h3>{gameName}</h3>
        <span className={`outcomeTag ${outcome.toLowerCase()}`}>{outcome}</span>
      </div>
      <p>{scoreLine(result.players, result.scores)}</p>
      <p className="muted small">
        {MODE_LABEL[result.mode]} · {formatDateTime(result.completed)} ·{' '}
        {formatDuration(resultDurationSeconds(result))}
      </p>
      <Link to={paths.match(result.id)}>Match details</Link>
    </article>
  )
}

interface PagerProps {
  page: number
  total: number
  pageSize: number
  onPage: (page: number) => void
}

function Pager({ page, total, pageSize, onPage }: Readonly<PagerProps>) {
  const pages = Math.max(1, Math.ceil(total / Math.max(1, pageSize)))
  if (pages <= 1) return null
  return (
    <nav className="pager" aria-label="History pages">
      <button type="button" disabled={page === 0} onClick={() => onPage(page - 1)} aria-label="Previous page">
        <ChevronLeft aria-hidden />
      </button>
      <span>
        Page {page + 1} of {pages}
      </span>
      <button
        type="button"
        disabled={page + 1 >= pages}
        onClick={() => onPage(page + 1)}
        aria-label="Next page"
      >
        <ChevronRight aria-hidden />
      </button>
    </nav>
  )
}

function HistoryList({ me }: Readonly<{ me: string }>) {
  const { data: games } = useGames()
  const [filters, setFilters] = useState(EMPTY_FILTERS)
  const [page, setPage] = useState(0)
  const history = useApiQuery<Paged<Result>>(withQuery(ENDPOINTS.history, { ...filters, page }))
  const items = history.data?.items ?? []
  const changeFilters = (next: HistoryFilters) => {
    setFilters(next)
    setPage(0)
  }
  const nameOf = (id: string) => games?.find((game) => game.id === id)?.name ?? id
  return (
    <>
      <HistoryFilterBar games={games ?? []} value={filters} onChange={changeFilters} />
      <QueryState
        isLoading={history.isLoading}
        isError={history.isError}
        errorMessage="Match history could not be loaded."
        onRetry={() => history.refetch()}
        variant="rows"
      />
      {history.isSuccess && items.length === 0 && <EmptyState>No matches to display.</EmptyState>}
      <div className="matchList">
        {items.map((result) => (
          <MatchRow key={result.id} result={result} me={me} gameName={nameOf(result.game)} />
        ))}
      </div>
      <Pager
        page={page}
        total={history.data?.total ?? 0}
        pageSize={history.data?.pageSize ?? LIMITS.historyPageSize}
        onPage={setPage}
      />
    </>
  )
}

export default function HistoryPage() {
  const user = useAuth((s) => s.user)
  return (
    <>
      <PageHeading label="PLAYER RECORD" title="Match history" />
      {user ? <HistoryList me={user.id} /> : <SignInGate message="Sign in to see your matches." />}
    </>
  )
}
