import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { PageHeading } from '../../components/common/PageHeading'
import { EmptyState, QueryState } from '../../components/common/States'
import { Toggle } from '../../components/common/Toggle'
import { GLOBAL_LEADERBOARD } from '../../config/api'
import { useGames } from '../../hooks/useCatalog'
import { useAuth } from '../../stores/auth'
import { LeaderboardTable } from './LeaderboardTable'
import { PERIODS, useLeaderboard, type Period } from './useLeaderboard'

export default function RankingsPage() {
  const user = useAuth((s) => s.user)
  const [params] = useSearchParams()
  const { data: games } = useGames()
  const [game, setGame] = useState(params.get('game') ?? GLOBAL_LEADERBOARD)
  const [period, setPeriod] = useState<Period>('All time')
  const [friendsOnly, setFriendsOnly] = useState(false)
  const board = useLeaderboard(game, period, friendsOnly && !!user)
  const rows = board.data ?? []
  return (
    <>
      <PageHeading
        label="COMPETITION"
        title="Leaderboards"
        sub="Ranked by experience earned in completed matches."
      />
      <div className="filters">
        <select aria-label="Game" value={game} onChange={(event) => setGame(event.target.value)}>
          <option value={GLOBAL_LEADERBOARD}>All games</option>
          {games
            ?.filter((entry) => !entry.solo)
            .map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.name}
              </option>
            ))}
        </select>
        <div className="segmented" role="radiogroup" aria-label="Time period">
          {PERIODS.map((item) => (
            <button
              type="button"
              key={item}
              role="radio"
              aria-checked={period === item}
              className={period === item ? 'active' : ''}
              onClick={() => setPeriod(item)}
            >
              {item}
            </button>
          ))}
        </div>
        {user && <Toggle label="Friends only" checked={friendsOnly} onChange={setFriendsOnly} />}
      </div>
      <QueryState
        isLoading={board.isLoading}
        isError={board.isError}
        errorMessage="Rankings could not be loaded."
        onRetry={() => board.refetch()}
        variant="rows"
      />
      {board.isSuccess && rows.length === 0 && (
        <EmptyState>Complete a match to earn a spot in the rankings.</EmptyState>
      )}
      {rows.length > 0 && <LeaderboardTable rows={rows} highlight={user?.id} />}
    </>
  )
}
