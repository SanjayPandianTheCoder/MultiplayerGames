import { useCallback, useRef, useState } from 'react'
import { showError } from '../../../api/client'
import { HUB_METHODS } from '../../../config/hub'
import { playSound } from '../../../services/sound'
import { invokeHub, isHubConnected, sendHub } from '../../../signalr/connection'
import type { Move, TimedSnapshot } from '../../../types'
import { newActionId } from '../../../utils/id'
import { requestSnapshot } from '../api'

interface GameCommand {
  room: string
  session: string
  version: number
  actionId: string
  move: Move
}

/**
 * Another player's simultaneous action can bump the version while ours is in flight. Retry once when the
 * game is still in the same phase (same session, round and turn); the server re-validates the move.
 */
function canRetry(before: TimedSnapshot, fresh: TimedSnapshot): boolean {
  if (!fresh.game || fresh.result || !before.game) return false
  if (fresh.room.session !== before.room.session) return false
  if (fresh.version === before.version) return false
  return fresh.game.round === before.game.round && fresh.game.turn === before.game.turn
}

/** Submits moves with a unique action id and the expected state version (optimistic concurrency). */
export function useGameActions(
  code: string,
  snapshot: TimedSnapshot | undefined,
  apply: (s: TimedSnapshot) => void,
) {
  const [busy, setBusy] = useState(false)
  const inFlight = useRef(false)

  const submit = useCallback(
    async (move: Move, followUp?: Move) => {
      const session = snapshot?.room.session
      if (inFlight.current || !snapshot || !session || snapshot.version === null) return
      inFlight.current = true
      setBusy(true)
      const baseCommand: Omit<GameCommand, 'actionId' | 'move'> = {
        room: code,
        session,
        version: snapshot.version,
      }
      try {
        for (const action of followUp ? [move, followUp] : [move]) {
          const command = { ...baseCommand, move: action, actionId: newActionId() }
          try {
            await invokeHub(HUB_METHODS.submitGameAction, command)
            if (action.kind !== 'stroke') playSound('move')
          } catch (error) {
            const fresh = await requestSnapshot(code)
            apply(fresh)
            if (!canRetry(snapshot, fresh) || fresh.version === null) throw error
            await invokeHub(HUB_METHODS.submitGameAction, { ...command, version: fresh.version })
          }
        }
        apply(await requestSnapshot(code))
      } finally {
        inFlight.current = false
        setBusy(false)
      }
    },
    [apply, code, snapshot],
  )

  const send = useCallback(
    (move: Move, followUp?: Move) => {
      submit(move, followUp).catch(showError)
    },
    [submit],
  )

  const session = snapshot?.room.session
  const preview = useCallback(
    (move: Move | null) => {
      if (!session || !isHubConnected()) return
      // Previews are superseded by the next one or by the submitted move, so failures are dropped.
      sendHub(HUB_METHODS.streamMove, { room: code, session, move }).catch(() => undefined)
    },
    [code, session],
  )

  return { send, preview, busy }
}
