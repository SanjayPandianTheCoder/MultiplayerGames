import { Link } from 'react-router-dom'
import { BarChart3, Trophy } from 'lucide-react'
import { useApiQuery } from '../../api/hooks'
import { endpoint } from '../../config/api'
import { paths } from '../../config/routes'
import { LIMITS } from '../../config/timing'
import { LeaderboardTable } from '../../features/leaderboard/LeaderboardTable'
import { useLeaderboard } from '../../features/leaderboard/useLeaderboard'
import type { PlayerStats } from '../../types'
import { winRate } from '../../utils/format'

export function PersonalStats({ game }: Readonly<{ game: string }>) {
  const { data } = useApiQuery<PlayerStats>(endpoint.gameStats(game))
  const stats = data ?? { played: 0, wins: 0, losses: 0, draws: 0, xp: 0 }
  const tiles = [
    { label: 'Played', value: stats.played },
    { label: 'Wins', value: stats.wins },
    { label: 'Losses', value: stats.losses },
    { label: 'Draws', value: stats.draws },
    { label: 'Win rate', value: winRate(stats.wins, stats.played) },
    { label: 'XP', value: stats.xp },
  ]
  return (
    <section className="panel" aria-label="Your statistics">
      <h2>
        <BarChart3 aria-hidden /> Your statistics
      </h2>
      <dl className="statTiles">
        {tiles.map((tile) => (
          <div key={tile.label}>
            <dt>{tile.label}</dt>
            <dd>{tile.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

export function GameLeaderboard({ game, me }: Readonly<{ game: string; me?: string }>) {
  const { data } = useLeaderboard(game)
  const rows = (data ?? []).slice(0, LIMITS.previewRows)
  return (
    <section className="panel" aria-label="Top players">
      <h2>
        <Trophy aria-hidden /> Top players
      </h2>
      {rows.length === 0 && <p className="muted">No completed matches yet. Be the first on the board.</p>}
      {rows.length > 0 && <LeaderboardTable rows={rows} highlight={me} compact />}
      <Link to={paths.rankingsForGame(game)}>Full leaderboard</Link>
    </section>
  )
}
