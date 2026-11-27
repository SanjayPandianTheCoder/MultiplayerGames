import { Link, useParams } from 'react-router-dom'
import { BookOpen, Clock3, Gamepad2, Layers3, Play, Users } from 'lucide-react'
import { useApiQuery } from '../api/hooks'
import { PageHeading } from '../components/common/PageHeading'
import { QueryState } from '../components/common/States'
import { endpoint } from '../config/api'
import { MODE_ACTIONS } from '../config/constants'
import { paths } from '../config/routes'
import { hasSoloMode } from '../games/solo/registry'
import { SoloBestsPanel } from '../games/solo/components'
import { useActivity } from '../hooks/useCatalog'
import { useAuth } from '../stores/auth'
import type { Game } from '../types'
import { playerRange } from '../utils/format'
import { GameLeaderboard, PersonalStats } from './game-detail/GameStatsPanels'
import { MatchSetup } from './game-detail/MatchSetup'

function modeLabels(game: Game): string {
  if (game.solo) return 'Play in your browser · no account needed'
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

/** Solo games skip rooms entirely: one button opens the game in the browser. */
function SoloSetup({ game }: Readonly<{ game: Game }>) {
  let reason: string | null = null
  if (game.comingSoon) reason = 'This game is coming soon.'
  else if (!game.available) reason = 'This game is paused right now.'
  return (
    <section className="panel" aria-label="Play">
      <h2>
        <Gamepad2 aria-hidden /> Play
      </h2>
      <p className="muted">{game.shortDescription}</p>
      {reason ? (
        <p className="warn">{reason}</p>
      ) : (
        <div className="actions">
          <Link className="button primary" to={paths.solo(game.id)}>
            <Play size={16} aria-hidden />
            Play now
          </Link>
        </div>
      )}
    </section>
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
        {game.solo ? <SoloSetup game={game} /> : <MatchSetup key={game.id} game={game} />}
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
        {game.solo ? (
          <SoloBestsPanel game={game.id} />
        ) : (
          <div>
            {user && <PersonalStats game={game.id} />}
            {hasSoloMode(game.id) && <SoloBestsPanel game={game.id} />}
            <GameLeaderboard game={game.id} me={user?.id} />
          </div>
        )}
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
