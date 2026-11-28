import type { GameView, Move, Seat } from '../types'

/** A participant in seat order (index matches GameView.players / scores / turn). */
export interface GameSeat extends Seat {
  seat: number
  online: boolean
  eliminated: boolean
}

/** Props every game client receives. Game modules narrow `view.board` to their own projection type. */
export interface GameScreenProps {
  view: GameView<unknown>
  seats: GameSeat[]
  me: string
  secondsLeft: number
  busy: boolean
  /** True once the match is over: the board is shown for reference only. */
  readOnly: boolean
  /** Submit a move. Fire-and-forget: the room layer handles retries, errors and the refreshed snapshot. */
  send: (move: Move, followUp?: Move) => void
  /** Room code, for filtering room-scoped hub events such as move previews. */
  room: string
  /** Session identity for games that stream state directly. */
  session?: string | null
  /**
   * Stream a move still in progress (e.g. a stroke being drawn) to the other players, who receive it as
   * `MovePreviewed`. Best effort and unpersisted; `null` withdraws it. Only moves the engine marks as
   * previewable are relayed. Callers should throttle it.
   */
  preview: (move: Move | null) => void
}
