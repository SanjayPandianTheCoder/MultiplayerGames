import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { HUB_EVENTS, HUB_METHODS } from '../../config/hub'
import { requestSnapshot } from '../../features/rooms/api'
import { invokeHub, isHubConnected, sendHub } from '../../signalr/connection'
import { useHubEvent, type HubEventPayloads } from '../../signalr/events'
import { useNetwork } from '../../stores/network'
import type { Move } from '../../types'
import { newActionId } from '../../utils/id'
import {
  applyCanvasEdit,
  canvasFrame,
  MAX_DRAWING_QUEUE,
  type CanvasFrame,
  type CanvasSnapshot,
} from './drawingStream'

type Edit = HubEventPayloads[typeof HUB_EVENTS.drawingEdited]
interface PendingEdit {
  id: string
  move: Move
}
interface Receipt {
  edit: Edit | null
  rejected?: string | null
}

const RETRY_MS = 500

export function useDrawingStream(
  room: string,
  session: string | null | undefined,
  round: number,
  board: CanvasSnapshot,
  editing: boolean,
) {
  const connected = useNetwork((state) => state.status === 'Connected')
  const [frame, renderFrame] = useState(() => canvasFrame(board))
  const [pending, renderQueue] = useState<PendingEdit[]>([])
  const [, wake] = useState(0)
  const confirmed = useRef(frame)
  const queue = useRef<PendingEdit[]>([])
  const inFlight = useRef(false)
  const mounted = useRef(false)
  const mayEdit = useRef(editing)
  const retry = useRef<number | undefined>(undefined)
  const retryDelay = useRef(RETRY_MS)
  const syncRetry = useRef<number | undefined>(undefined)
  const syncInFlight = useRef<Promise<void> | null>(null)
  const gap = useRef(0)
  mayEdit.current = editing

  function replaceQueue(next: PendingEdit[]) {
    if (next.length === queue.current.length && next.every((entry, i) => entry === queue.current[i])) return
    queue.current = next
    if (mounted.current) renderQueue(next)
  }

  function forget(id: string) {
    replaceQueue(queue.current.filter((entry) => entry.id !== id))
  }

  function install(next: CanvasFrame) {
    if (!mounted.current || next.revision < confirmed.current.revision) return
    confirmed.current = next
    renderFrame(next)
    if (queue.current.length) {
      const edits = new Set(next.edits)
      replaceQueue(queue.current.filter((entry) => !edits.has(entry.id)))
    }
  }

  function reconcile(): Promise<void> {
    if (syncInFlight.current) return syncInFlight.current
    const pull = requestSnapshot(room)
      .then((snapshot) => {
        if (snapshot.room.session === session && snapshot.game?.round === round && snapshot.game.board) {
          install(canvasFrame(snapshot.game.board as CanvasSnapshot))
        } else gap.current = 0
      })
      .finally(() => {
        syncInFlight.current = null
      })
    syncInFlight.current = pull
    return pull
  }

  function repairGap() {
    if (!mounted.current || syncRetry.current !== undefined || !isHubConnected()) return
    syncRetry.current = window.setTimeout(() => {
      syncRetry.current = undefined
      if (gap.current <= confirmed.current.revision) return
      reconcile()
        .catch(() => undefined)
        .finally(() => {
          if (gap.current > confirmed.current.revision) repairGap()
        })
    }, RETRY_MS)
  }

  function commit(edit: Edit) {
    if (!mounted.current || edit.room !== room || edit.session !== session || edit.round !== round) return
    const current = confirmed.current
    if (edit.revision <= current.revision) {
      forget(edit.id)
      return
    }
    if (edit.revision !== current.revision + 1) {
      gap.current = Math.max(gap.current, edit.revision)
      repairGap()
      return
    }
    install({
      revision: edit.revision,
      strokes: applyCanvasEdit(current.strokes, edit.move),
      edits: [...current.edits.slice(-(MAX_DRAWING_QUEUE - 1)), edit.id],
    })
  }

  function preview(move: Move | null, id: string) {
    if (!session || !isHubConnected()) return
    sendHub(HUB_METHODS.streamMove, { room, session, round, id, move }).catch(() => undefined)
  }

  function enqueue(move: Move, id = newActionId()) {
    if (!session || !mayEdit.current || queue.current.length >= MAX_DRAWING_QUEUE) return
    replaceQueue([...queue.current, { id, move }])
  }

  async function sendNext() {
    const next = queue.current[0]
    if (
      !session ||
      !next ||
      !mounted.current ||
      !mayEdit.current ||
      !isHubConnected() ||
      inFlight.current ||
      retry.current !== undefined
    )
      return
    inFlight.current = true
    try {
      const receipt = await invokeHub<Receipt>(HUB_METHODS.submitDrawingEdit, {
        room,
        session,
        round,
        actionId: next.id,
        move: next.move,
      })
      if (!mounted.current) return
      retryDelay.current = RETRY_MS
      if (receipt.rejected) {
        forget(next.id)
        preview(null, next.id)
        toast.error(receipt.rejected, { id: 'scribble-drawing-rejected' })
        await reconcile().catch(() => undefined)
      } else if (receipt.edit) {
        commit(receipt.edit)
        if (receipt.edit.revision > confirmed.current.revision) {
          await reconcile()
          if (receipt.edit.revision > confirmed.current.revision)
            throw new Error('Waiting for the canvas to sync.')
          forget(next.id)
        }
      } else {
        // The server already accepted this ID, but the original acknowledgment was lost.
        await reconcile()
        forget(next.id)
      }
    } catch {
      if (mounted.current && mayEdit.current) {
        const delay = retryDelay.current
        retryDelay.current = Math.min(delay * 2, 4000)
        retry.current = window.setTimeout(() => {
          retry.current = undefined
          wake((tick) => tick + 1)
        }, delay)
      }
    } finally {
      inFlight.current = false
      if (mounted.current && queue.current.length && retry.current === undefined) wake((tick) => tick + 1)
    }
  }

  useHubEvent(HUB_EVENTS.drawingEdited, commit, !!session)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      window.clearTimeout(retry.current)
      window.clearTimeout(syncRetry.current)
      retry.current = undefined
      syncRetry.current = undefined
    }
  }, [])

  useEffect(() => {
    install(canvasFrame(board))
  }, [board.strokes, board.drawingRevision, board.drawingEdits])

  // Subscribe before catching up, so a stroke between the room snapshot and this lazy-loaded screen is covered.
  useEffect(() => {
    if (connected && session && !mayEdit.current) void reconcile().catch(() => undefined)
  }, [connected, session])

  useEffect(() => {
    if (!editing) replaceQueue([])
    if (connected && gap.current > confirmed.current.revision) repairGap()
    void sendNext()
  })

  return {
    strokes: editing
      ? pending.reduce((strokes, entry) => applyCanvasEdit(strokes, entry.move), frame.strokes)
      : frame.strokes,
    accepted: frame.edits,
    revision: frame.revision,
    connected,
    enqueue,
    preview,
    full: pending.length >= MAX_DRAWING_QUEUE,
    syncing: pending.length > 0 && (!connected || pending.length > 2),
  }
}
