import { Suspense } from 'react'
import { useParams } from 'react-router-dom'
import { useApiQuery } from '../../api/hooks'
import { ErrorState, QueryState, Skeleton } from '../../components/common/States'
import { endpoint } from '../../config/api'
import type { Game } from '../../types'
import { SOLO_GAMES, hasSoloMode } from './registry'

/**
 * `/games/:slug/solo`. The catalog still decides availability, so an administrator can pause or hide a solo
 * game like any other. Guests can play: solo games need no account.
 */
export default function SoloPage() {
  const { slug = '' } = useParams()
  const Screen = hasSoloMode(slug) ? SOLO_GAMES[slug] : undefined
  const game = useApiQuery<Game>(Screen ? endpoint.game(slug) : null)
  if (!Screen) return <ErrorState message="This game has no solo mode." />
  if (!game.data) {
    return (
      <QueryState
        isLoading={game.isLoading}
        isError={game.isError}
        errorMessage="This game is not available."
        onRetry={() => game.refetch()}
      />
    )
  }
  if (!game.data.available) return <ErrorState message={`${game.data.name} is not available right now.`} />
  return (
    <Suspense fallback={<Skeleton label="Loading game" />}>
      <Screen />
    </Suspense>
  )
}
