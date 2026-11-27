import { useState } from 'react'
import { Check, LogOut, Play } from 'lucide-react'
import { ConfirmDialog } from '../../../components/common/Dialogs'
import type { Game, Room } from '../../../types'

/** Why the host cannot start yet, or null when the match may start (mirrors the server rules). */
export function startBlocker(room: Room, game: Game | undefined): string | null {
  const min = game?.min ?? room.capacity
  const max = game?.max ?? room.capacity
  if (room.players.length < min) return `Waiting for at least ${min} players.`
  if (room.players.length > max) return `At most ${max} players can play.`
  if (room.players.some((player) => !player.ready)) return 'Every player must be ready.'
  if (game && !game.available) return 'This game is not accepting new matches right now.'
  return null
}

function lobbyHint(blocker: string | null, isHost: boolean): string {
  if (blocker) return blocker
  if (isHost) return 'Everyone is ready. Start when you like.'
  return 'Waiting for the host to start.'
}

interface LobbyControlsProps {
  room: Room
  game: Game | undefined
  me: string
  onReady: (ready: boolean) => unknown
  onStart: () => unknown
  onLeave: () => unknown
}

export function LobbyControls({ room, game, me, onReady, onStart, onLeave }: Readonly<LobbyControlsProps>) {
  const [confirmLeave, setConfirmLeave] = useState(false)
  const seat = room.players.find((player) => player.id === me)
  const ready = seat?.ready ?? false
  const isHost = room.host === me
  const blocker = startBlocker(room, game)
  return (
    <section className="panel lobbyControls" aria-label="Lobby controls">
      <div className="actions">
        <button
          type="button"
          className={ready ? 'active' : ''}
          aria-pressed={ready}
          onClick={() => onReady(!ready)}
        >
          <Check aria-hidden />
          {ready ? 'Not ready' : 'Ready up'}
        </button>
        {isHost && (
          <button type="button" className="primary" disabled={blocker !== null} onClick={onStart}>
            <Play aria-hidden />
            Start game
          </button>
        )}
        <button type="button" className="ghost" onClick={() => setConfirmLeave(true)}>
          <LogOut aria-hidden />
          Leave room
        </button>
      </div>
      <p className="muted small" aria-live="polite">
        {lobbyHint(blocker, isHost)}
      </p>
      <ConfirmDialog
        open={confirmLeave}
        title="Leave room"
        description="You will give up your seat in this room."
        confirmLabel="Leave room"
        danger
        onConfirm={onLeave}
        onClose={() => setConfirmLeave(false)}
      />
    </section>
  )
}
