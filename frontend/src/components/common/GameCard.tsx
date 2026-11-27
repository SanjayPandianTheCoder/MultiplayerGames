import { Link } from 'react-router-dom'
import { Clock3, Play, Users, Wifi } from 'lucide-react'
import { paths } from '../../config/routes'
import type { Activity, Game } from '../../types'
import { playerRange } from '../../utils/format'

function availabilityLabel(game: Game): string | null {
  if (game.comingSoon) return 'Coming soon'
  if (game.maintenance) return 'Maintenance'
  if (!game.available) return 'Unavailable'
  return null
}

interface GameCardProps {
  game: Game
  online?: number
}

export function GameCard({ game, online }: Readonly<GameCardProps>) {
  const status = availabilityLabel(game)
  return (
    <Link className="gameCard" to={paths.game(game.id)} aria-label={`${game.name} — view game`}>
      <div className="art">
        <img src={game.art} alt="" loading="lazy" decoding="async" />
        <span className="category">{game.category}</span>
        {status && <span className="statusTag">{status}</span>}
      </div>
      <div className="cardBody">
        <h3>{game.name}</h3>
        <p>{game.shortDescription || game.description}</p>
        <div className="cardMeta">
          <span>
            <Users size={14} aria-hidden />
            {playerRange(game.min, game.max)}
          </span>
          <span>
            <Clock3 size={14} aria-hidden />
            {game.minutes} min
          </span>
          {online !== undefined && (
            <span className="onlineCount">
              <Wifi size={14} aria-hidden />
              {online} online
            </span>
          )}
          <i className="playIcon" aria-hidden>
            <Play size={13} fill="currentColor" />
          </i>
        </div>
      </div>
    </Link>
  )
}

interface GamesGridProps {
  games: Game[]
  activity?: Activity | null
}

/** Multi-column grid on desktop; horizontally swipeable, scroll-snapping row on mobile (CSS). */
export function GamesGrid({ games, activity }: Readonly<GamesGridProps>) {
  return (
    <div className="cards">
      {games.map((game) => (
        <GameCard key={game.id} game={game} online={activity?.[game.id]?.online} />
      ))}
    </div>
  )
}
