import { Flame, Megaphone, Radio } from 'lucide-react'
import { useApiQuery } from '../api/hooks'
import { GamesGrid } from '../components/common/GameCard'
import { PageHeading } from '../components/common/PageHeading'
import { EmptyState, QueryState } from '../components/common/States'
import { ENDPOINTS } from '../config/api'
import { ROUTES } from '../config/routes'
import { useActivity, useGames } from '../hooks/useCatalog'
import { useAuth } from '../stores/auth'
import type { Game, Paged, Pulse, Result } from '../types'
import { FeaturedHero } from './home/FeaturedHero'
import {
  FriendsOnline,
  LeaderboardPreview,
  PopularGames,
  RecentResults,
  RoomShortcuts,
  SectionTitle,
} from './home/HomeSections'

function RecentlyPlayed({ games }: Readonly<{ games: Game[] }>) {
  const { data } = useApiQuery<Paged<Result>>(ENDPOINTS.history)
  const played = new Set((data?.items ?? []).map((result) => result.game))
  const recent = games.filter((game) => played.has(game.id))
  if (recent.length === 0) return null
  return (
    <>
      <SectionTitle title="Recently played" />
      <GamesGrid games={recent} />
    </>
  )
}

function SignedInSections({ me, games }: Readonly<{ me: string; games: Game[] }>) {
  return (
    <>
      <RecentlyPlayed games={games} />
      <div className="twoColumn">
        <div>
          <FriendsOnline />
        </div>
        <div>
          <RecentResults me={me} games={games} />
        </div>
      </div>
    </>
  )
}

export default function HomePage() {
  const user = useAuth((s) => s.user)
  const games = useGames()
  const { data: activity } = useActivity()
  const { data: pulse } = useApiQuery<Pulse>(ENDPOINTS.pulse)
  const catalog = games.data ?? []
  const playable = catalog.filter((game) => game.available)
  const comingSoon = catalog.filter((game) => game.comingSoon)
  return (
    <>
      <PageHeading
        label="MULTIPLAYER HUB"
        title="The Arcade"
        sub="Find your game. Challenge your friends. Play together."
      />
      {pulse?.announcement && (
        <output className="notice announcement">
          <Megaphone size={16} aria-hidden /> {pulse.announcement}
        </output>
      )}
      <QueryState
        isLoading={games.isLoading}
        isError={games.isError}
        errorMessage="The game catalog is unavailable."
        onRetry={() => games.refetch()}
        variant="cards"
      />
      <FeaturedHero games={catalog.filter((game) => game.featured)} />
      <SectionTitle
        icon={<Flame aria-hidden />}
        title="Play now"
        link={{ to: ROUTES.games, label: 'Explore all games' }}
      />
      {games.isSuccess && playable.length === 0 && (
        <EmptyState>No games are open for matches right now.</EmptyState>
      )}
      <GamesGrid games={playable} activity={activity} />
      <SectionTitle
        icon={<Radio aria-hidden />}
        title="Multiplayer lobby"
        link={{ to: ROUTES.lobby, label: 'Open lobby' }}
      />
      <RoomShortcuts />
      <PopularGames games={catalog} activity={activity} />
      {user && <SignedInSections me={user.id} games={catalog} />}
      {comingSoon.length > 0 && (
        <>
          <SectionTitle title="Coming soon" />
          <GamesGrid games={comingSoon} />
        </>
      )}
      <LeaderboardPreview />
    </>
  )
}
