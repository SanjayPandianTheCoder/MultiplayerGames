import { useParams } from 'react-router-dom'
import { BookOpen, Clock3, Layers3, Users } from 'lucide-react'
import { useApiQuery } from '../api/hooks'
import { PageHeading } from '../components/common/PageHeading'
import { QueryState } from '../components/common/States'
import { endpoint } from '../config/api'
import { MODE_ACTIONS } from '../config/constants'
import { useActivity } from '../hooks/useCatalog'
import { useAuth } from '../stores/auth'
import type { Game } from '../types'
import { playerRange } from '../utils/format'
import { GameLeaderboard, PersonalStats } from './game-detail/GameStatsPanels'
import { MatchSetup } from './game-detail/MatchSetup'

function modeLabels(game: Game): string {
  return MODE_ACTIONS.filter((action) => !game.modes?.length || game.modes.includes(action.catalog))
    .map((action) => action.label)
    .join(' · ')
}

function GameFacts({ game, online }: Readonly<{ game: Game; online: number }>) {
  return (
    <ul className="facts">
      <li>
        <Users size={15} aria-hidden /> {playerRange(game.min, game.max)}
      </li>
      <li>
        <Clock3 size={15} aria-hidden /> About {game.minutes} min
      </li>
      <li>{online} playing now</li>
      <li>{modeLabels(game)}</li>
    </ul>
  )
}

function GameDetail({ game }: Readonly<{ game: Game }>) {
  const user = useAuth((s) => s.user)
  const { data: activity } = useActivity()
  return (
    <>
      <PageHeading label={game.category.toUpperCase()} title={game.name} sub={game.description} />
      <div className="detail">
        <div className="detailMedia">
          <img src={game.banner || game.art} alt={game.name} />
          <GameFacts game={game} online={activity?.[game.id]?.online ?? 0} />
        </div>
        <MatchSetup key={game.id} game={game} />
      </div>
      <div className="twoColumn">
        <section className="panel" aria-label="Rules">
          <h2>
            <Layers3 aria-hidden /> Rules
          </h2>
          <p>{game.rules}</p>
          {game.howToPlay && (
            <>
              <h3>
                <BookOpen size={16} aria-hidden /> How to play
              </h3>
              <p className="prewrap">{game.howToPlay}</p>
            </>
          )}
        </section>
        <div>
          {user && <PersonalStats game={game.id} />}
          <GameLeaderboard game={game.id} me={user?.id} />
        </div>
      </div>
    </>
  )
}

export default function GameDetailPage() {
  const { slug = '' } = useParams()
  const game = useApiQuery<Game>(endpoint.game(slug))
  if (game.data) return <GameDetail game={game.data} />
  return (
    <QueryState
      isLoading={game.isLoading}
      isError={game.isError}
      errorMessage="This game is not available."
      onRetry={() => game.refetch()}
    />
  )
}
