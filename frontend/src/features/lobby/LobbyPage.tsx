import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { KeyRound, Plus, Radio, Users } from 'lucide-react'
import { showError } from '../../api/client'
import { useApiQuery } from '../../api/hooks'
import { joinRoomByCode } from '../../api/rooms'
import { PageHeading } from '../../components/common/PageHeading'
import { EmptyState, QueryState } from '../../components/common/States'
import { ENDPOINTS } from '../../config/api'
import { MODE_LABEL } from '../../config/constants'
import { ROUTES, paths } from '../../config/routes'
import { LIMITS, TIMING } from '../../config/timing'
import { useGames } from '../../hooks/useCatalog'
import { useAuth } from '../../stores/auth'
import type { Game, Room } from '../../types'

function useJoin() {
  const navigate = useNavigate()
  const user = useAuth((s) => s.user)
  return async (code: string) => {
    if (!user) {
      navigate(paths.login(paths.lobbyWithCode(code)))
      return
    }
    try {
      const room = await joinRoomByCode(code)
      navigate(paths.room(room.id))
    } catch (error) {
      showError(error)
    }
  }
}

function JoinByCode({ onJoin }: Readonly<{ onJoin: (code: string) => Promise<void> }>) {
  const [params] = useSearchParams()
  const [code, setCode] = useState(params.get('code')?.toUpperCase() ?? '')
  const submit = (event: FormEvent) => {
    event.preventDefault()
    onJoin(code).catch(showError)
  }
  return (
    <form className="panel joinForm" onSubmit={submit}>
      <KeyRound aria-hidden />
      <input
        aria-label="Room code"
        placeholder="6-character room code"
        maxLength={LIMITS.roomCodeLength}
        value={code}
        autoCapitalize="characters"
        onChange={(event) => setCode(event.target.value.toUpperCase())}
      />
      <button className="primary" disabled={code.length !== LIMITS.roomCodeLength}>
        Join room
      </button>
    </form>
  )
}

function RoomRow({
  room,
  game,
  onJoin,
}: Readonly<{ room: Room; game?: Game; onJoin: (code: string) => void }>) {
  const host = room.players.find((player) => player.id === room.host)?.name ?? 'Host'
  return (
    <li className="panel roomRow">
      <img src={game?.art} alt="" className="roomThumb" loading="lazy" />
      <div>
        <b>{game?.name ?? room.game}</b>
        <p className="muted small">
          {room.id} · hosted by {host} · {MODE_LABEL[room.mode]}
        </p>
      </div>
      <span className="pill">
        <Users size={14} aria-hidden /> {room.players.length}/{room.capacity}
      </span>
      <button type="button" aria-label={`Join room ${room.id}`} onClick={() => onJoin(room.id)}>
        Join
      </button>
    </li>
  )
}

export default function LobbyPage() {
  const join = useJoin()
  const rooms = useApiQuery<Room[]>(ENDPOINTS.publicRooms, { refetchInterval: TIMING.publicRoomsRefreshMs })
  const { data: games } = useGames()
  const list = rooms.data ?? []
  return (
    <>
      <PageHeading
        label="MULTIPLAYER"
        title="Multiplayer lobby"
        sub="Join a friend's room by code or jump into an open public room."
      />
      <JoinByCode onJoin={join} />
      <div className="sectionTitle">
        <h2>
          <Radio aria-hidden />
          Public rooms
        </h2>
        <Link to={ROUTES.games}>
          <Plus size={16} aria-hidden />
          Create room
        </Link>
      </div>
      <QueryState
        isLoading={rooms.isLoading}
        isError={rooms.isError}
        errorMessage="Public rooms could not be loaded."
        onRetry={() => rooms.refetch()}
        variant="rows"
      />
      {rooms.isSuccess && list.length === 0 && (
        <EmptyState>No public rooms yet. Choose a game to open the first one.</EmptyState>
      )}
      <ul className="roomList">
        {list.map((room) => (
          <RoomRow
            key={room.id}
            room={room}
            game={games?.find((g) => g.id === room.game)}
            onJoin={(code) => {
              join(code).catch(showError)
            }}
          />
        ))}
      </ul>
    </>
  )
}
