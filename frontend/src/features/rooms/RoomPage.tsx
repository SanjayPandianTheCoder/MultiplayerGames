import { useCallback, useEffect } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { SignInGate } from '../../components/common/SignInGate'
import { EmptyState, ErrorState, Skeleton } from '../../components/common/States'
import { QUERY_KEYS } from '../../config/api'
import { ROUTES, paths } from '../../config/routes'
import { useGames } from '../../hooks/useCatalog'
import { useAuth } from '../../stores/auth'
import { useGameSession } from '../../stores/session'
import type { Game, TimedSnapshot } from '../../types'
import { MatchmakingScreen } from '../matchmaking/MatchmakingScreen'
import { MatchView } from './components/MatchView'
import { WaitingLobby } from './components/WaitingLobby'
import { useRoom } from './hooks/useRoom'
import { useRoomCommands } from './hooks/useRoomCommands'
import { useRoomNotices } from './hooks/useRoomNotices'

/** Hide navigation (mobile) and the social rail (desktop) while a match is in progress. */
function usePlayingFlag(snapshot: TimedSnapshot | undefined) {
  const playing = !!snapshot?.game && !snapshot.result && snapshot.room.status === 'Playing'
  useEffect(() => {
    useGameSession.setState({ playing })
  }, [playing])
  useEffect(() => () => useGameSession.setState({ playing: false }), [])
}

interface RoomViewProps {
  snapshot: TimedSnapshot
  game: Game | undefined
  me: string
  refresh: () => Promise<void>
}

function RoomView({ snapshot, game, me, refresh }: Readonly<RoomViewProps>) {
  const navigate = useNavigate()
  const client = useQueryClient()
  const { room } = snapshot
  const commands = useRoomCommands(room.id, refresh)
  const apply = useCallback(
    (next: TimedSnapshot) => client.setQueryData(QUERY_KEYS.room(room.id), next),
    [client, room.id],
  )

  if (room.status === 'Closed') {
    return (
      <EmptyState>
        This room has closed. <Link to={ROUTES.lobby}>Open the lobby</Link>
      </EmptyState>
    )
  }
  if (room.status === 'Waiting' && room.mode === 'Quick') {
    const cancel = async () => {
      if (await commands.leave()) navigate(paths.game(room.game))
    }
    return <MatchmakingScreen room={room} game={game} onCancel={cancel} />
  }
  if (room.status === 'Waiting') {
    return (
      <WaitingLobby
        snapshot={snapshot}
        game={game}
        me={me}
        commands={commands}
        onLeft={() => navigate(ROUTES.lobby)}
      />
    )
  }
  return <MatchView snapshot={snapshot} game={game} me={me} commands={commands} apply={apply} />
}

function RoomScreen({ code, me }: Readonly<{ code: string; me: string }>) {
  const { snapshot, error, loading, refresh } = useRoom(code)
  const { data: games } = useGames()
  useRoomNotices(code, me, snapshot)
  usePlayingFlag(snapshot)
  if (snapshot) {
    const game = games?.find((entry) => entry.id === snapshot.room.game)
    return <RoomView snapshot={snapshot} game={game} me={me} refresh={refresh} />
  }
  if (error && !loading) {
    return <ErrorState message={error} onRetry={() => refresh().catch(() => undefined)} />
  }
  return <Skeleton label="Connecting to room" />
}

export default function RoomPage() {
  const { code = '' } = useParams()
  const user = useAuth((s) => s.user)
  const ready = useAuth((s) => s.ready)
  if (!ready) return <Skeleton label="Loading" />
  if (!user) return <SignInGate message="Sign in to enter this room." />
  return <RoomScreen key={code} code={code.toUpperCase()} me={user.id} />
}
