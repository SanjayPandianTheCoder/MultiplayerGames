import { Suspense } from 'react'
import { ErrorBoundary } from '../../../components/common/ErrorBoundary'
import { EmptyState, Skeleton } from '../../../components/common/States'
import { gameClient } from '../../../games'
import type { GameScreenProps } from '../../../games/types'
import { useViewport } from '../../../hooks/useViewport'

interface GameStageProps extends GameScreenProps {
  gameKey: string
}

/** Resolves the game's lazily loaded desktop or mobile client from the registry. */
export function GameStage({ gameKey, ...props }: Readonly<GameStageProps>) {
  const { isMobile } = useViewport()
  const client = gameClient(gameKey)
  if (!client) return <EmptyState>This game is not available in this version of the app.</EmptyState>
  const Screen = isMobile ? client.Mobile : client.Desktop
  return (
    <ErrorBoundary message="The game board could not be displayed.">
      <Suspense fallback={<Skeleton label="Loading game" />}>
        <Screen {...props} />
      </Suspense>
    </ErrorBoundary>
  )
}
