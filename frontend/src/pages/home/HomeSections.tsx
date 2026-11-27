import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUpRight, ChevronRight, Flame, KeyRound, Plus } from 'lucide-react'
import { useApiQuery } from '../../api/hooks'
import { Avatar } from '../../components/common/Avatar'
import { PresenceBadge, isOnlineStatus } from '../../components/common/PresenceBadge'
import { ENDPOINTS } from '../../config/api'
import { ROUTES, paths } from '../../config/routes'
import { LIMITS } from '../../config/timing'
import { useLeaderboard } from '../../features/leaderboard/useLeaderboard'
import type { Activity, Friend, Game, Paged, Result } from '../../types'
import { outcomeFor, scoreLine } from '../../utils/format'

interface SectionTitleProps {
  icon?: ReactNode
  title: string
  link?: { to: string; label: string }
}

export function SectionTitle({ icon, title, link }: Readonly<SectionTitleProps>) {
  return (
    <div className="sectionTitle">
      <h2>
        {icon}
        {title}
      </h2>
      {link && (
        <Link to={link.to}>
          {link.label} <ArrowUpRight size={15} aria-hidden />
        </Link>
      )}
    </div>
  )
}

export function RoomShortcuts() {
  return (
    <div className="roomShortcuts">
      <Link to={ROUTES.lobby}>
        <i aria-hidden>
          <KeyRound />
        </i>
        <div>
          <h3>Join a room</h3>
          <p>Enter a friend&apos;s room code</p>
        </div>
        <ChevronRight aria-hidden />
      </Link>
      <Link to={ROUTES.games}>
        <i aria-hidden>
          <Plus />
        </i>
        <div>
          <h3>Create a room</h3>
          <p>Choose a game and invite your crew</p>
        </div>
        <ChevronRight aria-hidden />
      </Link>
    </div>
  )
}

export function PopularGames({
  games,
  activity,
}: Readonly<{ games: Game[]; activity: Activity | null | undefined }>) {
  const ranked = [...games]
    .filter((game) => !game.comingSoon)
    .sort((a, b) => (activity?.[b.id]?.played ?? 0) - (activity?.[a.id]?.played ?? 0))
    .slice(0, LIMITS.previewRows)
  if (ranked.length === 0) return null
  return (
    <>
      <SectionTitle icon={<Flame aria-hidden />} title="Popular right now" />
      <ol className="panel popularList">
        {ranked.map((game, index) => (
          <li key={game.id}>
            <span className="rank">{index + 1}</span>
            <img src={game.art} alt="" loading="lazy" />
            <Link to={paths.game(game.id)}>{game.name}</Link>
            <small className="muted">
              {activity?.[game.id]?.played ?? 0} played · {activity?.[game.id]?.online ?? 0} online
            </small>
          </li>
        ))}
      </ol>
    </>
  )
}

export function FriendsOnline() {
  const { data } = useApiQuery<Friend[]>(ENDPOINTS.friends)
  const online = (data ?? []).filter((f) => f.edge.status === 'Friends' && isOnlineStatus(f.status))
  return (
    <>
      <SectionTitle title="Friends online" link={{ to: ROUTES.friends, label: 'All friends' }} />
      <div className="panel">
        {online.length === 0 && <p className="muted">None of your friends are online right now.</p>}
        <ul className="chipList">
          {online.map((friend) => (
            <li key={friend.player.id}>
              <Avatar name={friend.player.name} avatar={friend.player.avatar} size="sm" online />
              <b>{friend.player.name}</b>
              <PresenceBadge status={friend.status} />
            </li>
          ))}
        </ul>
      </div>
    </>
  )
}

export function RecentResults({ me, games }: Readonly<{ me: string; games: Game[] }>) {
  const { data } = useApiQuery<Paged<Result>>(ENDPOINTS.history)
  const items = (data?.items ?? []).slice(0, LIMITS.previewRows)
  if (items.length === 0) return null
  return (
    <>
      <SectionTitle title="Recent results" link={{ to: ROUTES.history, label: 'Match history' }} />
      <ul className="panel resultList">
        {items.map((result) => (
          <li key={result.id}>
            <span className={`outcomeTag ${outcomeFor(result, me).toLowerCase()}`}>
              {outcomeFor(result, me)}
            </span>
            <Link to={paths.match(result.id)}>
              {games.find((g) => g.id === result.game)?.name ?? result.game}
            </Link>
            <small className="muted">{scoreLine(result.players, result.scores)}</small>
          </li>
        ))}
      </ul>
    </>
  )
}

export function LeaderboardPreview() {
  const { data } = useLeaderboard()
  const rows = (data ?? []).slice(0, LIMITS.previewRows)
  return (
    <>
      <SectionTitle title="Leaderboard preview" link={{ to: ROUTES.rankings, label: 'View rankings' }} />
      <div className="panel">
        {rows.length === 0 && <p className="muted">The first completed matches will appear here.</p>}
        <ol className="previewRanks">
          {rows.map((row, index) => (
            <li key={row.id}>
              <b>#{index + 1}</b>
              <Avatar name={row.name} avatar={row.avatar} size="sm" />
              <span>{row.name}</span>
              <small>{row.xp} XP</small>
            </li>
          ))}
        </ol>
      </div>
    </>
  )
}
