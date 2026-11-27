import { useCallback, useEffect, useRef, useState } from 'react'
import { turnText } from '../../shared/turn'
import { useMovePreviews } from '../../shared/useMovePreviews'
import type { GameScreenProps } from '../../types'
import { DROP_KIND, type DropBoard } from '../types'

const AIM_INTERVAL_MS = 100

/**
 * Streams the column the player is aiming at: at most one update per interval, skipping repeats, and always
 * sending the latest column. `scope` changes whenever the grid does, so the same column can be re-sent.
 */
function useAimStream(preview: GameScreenProps['preview'], scope: string) {
  const stream = useRef({
    timer: 0,
    last: 0,
    sent: null as number | null,
    scope,
    next: null as number | null,
  })
  useEffect(() => () => window.clearTimeout(stream.current.timer), [])
  return useCallback(
    (column: number | null) => {
      const s = stream.current
      if (s.scope !== scope) {
        s.scope = scope
        s.sent = null
      }
      s.next = column
      if (s.timer) return
      const flush = () => {
        s.timer = 0
        if (s.next === s.sent) return
        s.sent = s.next
        s.last = performance.now()
        preview(s.next === null ? null : { kind: DROP_KIND, value: s.next })
      }
      const wait = s.last + AIM_INTERVAL_MS - performance.now()
      if (wait > 0) s.timer = window.setTimeout(flush, wait)
      else flush()
    },
    [preview, scope],
  )
}

interface RivalAim {
  column: number
  /** The grid this aim was made on; once the grid changes the aim is stale. */
  scope: string
}

/** Shared state for the desktop and mobile Drop Four presentations. */
export function useDropFour({ view, seats, readOnly, busy, send, room, preview }: GameScreenProps) {
  const board = view.board as DropBoard
  const mySeat = view.seat
  const myTurn = view.turn === mySeat && !readOnly
  const bestOf = view.settings.bestOf
  const scope = `${view.round}:${board.lastCell}`
  const [aim, setAim] = useState<number | null>(null)
  const [rival, setRival] = useState<RivalAim | null>(null)
  const streamAim = useAimStream(preview, scope)

  useMovePreviews(
    room,
    (event) => {
      if (event.round !== view.round || event.seat === mySeat || event.seat !== view.turn) return
      const column = event.move?.kind === DROP_KIND ? event.move.value : undefined
      setRival(typeof column === 'number' ? { column, scope } : null)
    },
    !readOnly,
  )
  // A disc landed (or the round changed) since the rival aimed: drop the stale ghost.
  if (rival && rival.scope !== scope) setRival(null)

  const canDrop = (column: number) => myTurn && !busy && !board.columnsFull[column]

  const aimAt = useCallback(
    (column: number | null) => {
      setAim(column)
      if (myTurn) streamAim(column)
    },
    [myTurn, streamAim],
  )

  const drop = (column: number) => {
    if (canDrop(column)) send({ kind: DROP_KIND, value: column })
  }

  return {
    board,
    mySeat,
    myTurn,
    round: view.round,
    scores: view.scores,
    aim: myTurn ? aim : null,
    rivalAim: rival?.column ?? null,
    rivalSeat: 1 - mySeat,
    canDrop,
    aimAt,
    drop,
    status: turnText(view.turn, mySeat, seats, readOnly),
    seriesLabel: bestOf > 1 ? `Best of ${bestOf} · Round ${view.round}` : 'Single match',
  }
}

export type DropFourModel = ReturnType<typeof useDropFour>
