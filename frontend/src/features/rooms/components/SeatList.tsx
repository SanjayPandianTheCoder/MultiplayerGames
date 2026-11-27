import { useState } from 'react'
import { Bot, Crown, UserMinus } from 'lucide-react'
import { Avatar } from '../../../components/common/Avatar'
import { ConfirmDialog } from '../../../components/common/Dialogs'
import type { BotLevel, Room, Seat, Snapshot } from '../../../types'
import { ModePicker } from '../../../games/solo/components'
import { isOnline } from '../seats'

export const BOT_LEVELS: BotLevel[] = ['Easy', 'Medium', 'Hard']

interface SeatRowProps {
  seat: Seat
  room: Room
  me: string
  online: boolean
  onTransfer: (id: string) => unknown
  onKick: (seat: Seat) => void
}

function SeatRow({ seat, room, me, online, onTransfer, onKick }: Readonly<SeatRowProps>) {
  const isHost = seat.id === room.host
  const canManage = room.host === me && seat.id !== me
  const bot = seat.bot
  return (
    <li className={bot ? 'seat bot' : 'seat'}>
      <Avatar name={seat.name} avatar={seat.avatar} online={online} />
      <div className="seatText">
        <b>
          {seat.name}
          {seat.id === me && <small> · you</small>}
        </b>
        <small>
          {isHost && (
            <span className="hostTag">
              <Crown size={12} aria-hidden /> Host
            </span>
          )}
          {bot && (
            <span className="botTag">
              <Bot size={12} aria-hidden /> Bot · {bot}
            </span>
          )}
          <span className={seat.ready ? 'readyTag on' : 'readyTag'}>
            {seat.ready ? 'Ready' : 'Not ready'}
          </span>
          {!online && <span className="warn">Disconnected</span>}
        </small>
      </div>
      {canManage && (
        <div className="seatActions">
          {!bot && (
            <button
              type="button"
              className="small"
              onClick={() => onTransfer(seat.id)}
              aria-label={`Make ${seat.name} host`}
            >
              <Crown aria-hidden />
              Make host
            </button>
          )}
          <button
            type="button"
            className="small"
            onClick={() => onKick(seat)}
            aria-label={`Remove ${seat.name}`}
          >
            <UserMinus aria-hidden />
            Remove
          </button>
        </div>
      )}
    </li>
  )
}

interface SeatListProps {
  snapshot: Snapshot
  me: string
  onTransfer: (id: string) => unknown
  onKick: (id: string) => unknown
  /** Present when the caller may fill open seats with computer players. */
  onAddBot?: (level: BotLevel) => unknown
}

/** Joined players plus open seats, with host-only management actions. */
export function SeatList({ snapshot, me, onTransfer, onKick, onAddBot }: Readonly<SeatListProps>) {
  const { room } = snapshot
  const [removing, setRemoving] = useState<Seat | null>(null)
  const [level, setLevel] = useState<BotLevel>('Medium')
  const openSeats = Array.from({ length: Math.max(0, room.capacity - room.players.length) }, (_, i) => i)
  const canAddBots = onAddBot !== undefined && openSeats.length > 0
  // Bots are removed straight away; people get a confirmation first.
  const remove = (seat: Seat) => (seat.bot ? onKick(seat.id) : setRemoving(seat))
  return (
    <section className="panel" aria-label="Players">
      <div className="seatsHeading">
        <h2>
          Players {room.players.length}/{room.capacity}
        </h2>
        {canAddBots && (
          <ModePicker
            label="Bot difficulty"
            className="botLevels"
            options={BOT_LEVELS.map((item) => ({ value: item, label: item }))}
            value={level}
            onChange={setLevel}
          />
        )}
      </div>
      <ul className="seats">
        {room.players.map((seat) => (
          <SeatRow
            key={seat.id}
            seat={seat}
            room={room}
            me={me}
            online={isOnline(snapshot, seat.id)}
            onTransfer={onTransfer}
            onKick={remove}
          />
        ))}
        {openSeats.map((slot) => (
          <li key={`open-${slot}`} className="seat open">
            <span className="avatar md" aria-hidden>
              +
            </span>
            <span className="muted seatText">Open seat</span>
            {canAddBots && (
              <button type="button" className="small" onClick={() => onAddBot(level)}>
                <Bot aria-hidden />
                Add {level.toLowerCase()} bot
              </button>
            )}
          </li>
        ))}
      </ul>
      <ConfirmDialog
        open={removing !== null}
        title="Remove player"
        description={`Remove ${removing?.name ?? 'this player'} from the room?`}
        confirmLabel="Remove"
        danger
        onConfirm={() => removing && onKick(removing.id)}
        onClose={() => setRemoving(null)}
      />
    </section>
  )
}
