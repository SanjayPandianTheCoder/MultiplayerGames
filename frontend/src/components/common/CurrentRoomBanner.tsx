import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { toast } from 'sonner'
import { DoorOpen, Flag, Radio } from 'lucide-react'
import { showError } from '../../api/client'
import { invalidatePaths } from '../../api/queryClient'
import { roomOperation, type RoomOperation } from '../../api/rooms'
import { ENDPOINTS } from '../../config/api'
import { MODE_LABEL } from '../../config/constants'
import { paths } from '../../config/routes'
import { useCurrentRoom } from '../../features/rooms/hooks/useCurrentRoom'
import type { CurrentRoom } from '../../types'
import { ConfirmDialog } from './Dialogs'

interface ExitAction {
  op: RoomOperation
  label: string
  title: string
  description: string
  done: string
}

function statusText(room: CurrentRoom): string {
  switch (room.status) {
    case 'Playing':
      return 'Match in progress'
    case 'Completed':
      return 'Rematch requested'
    default:
      return room.mode === 'Quick'
        ? 'Searching for opponents…'
        : `Waiting for players · ${room.players}/${room.capacity}`
  }
}

function exitAction(room: CurrentRoom): ExitAction {
  if (room.status === 'Playing') {
    return {
      op: 'surrender',
      label: 'Surrender',
      title: 'Surrender this match?',
      description: `You will forfeit the ${room.gameName} match in room ${room.code} and be free to start another game.`,
      done: 'You surrendered the match.',
    }
  }
  if (room.status === 'Completed') {
    return {
      op: 'leave',
      label: 'Cancel rematch',
      title: 'Cancel the rematch?',
      description: `Leaving room ${room.code} closes the pending rematch for everyone in it.`,
      done: `You left room ${room.code}.`,
    }
  }
  const handover = room.isHost && room.players > 1 ? ' Host duties pass to the next player.' : ''
  return {
    op: 'leave',
    label: room.mode === 'Quick' ? 'Stop searching' : 'Leave',
    title: `Leave room ${room.code}?`,
    description: `You will leave this ${room.gameName} room.${handover}`,
    done: `You left room ${room.code}.`,
  }
}

/**
 * Always-visible reminder of the room the player is held in, with a way back in and a way out.
 * Hidden on that room's own page, where the room screen already offers these controls.
 */
export function CurrentRoomBanner() {
  const { pathname } = useLocation()
  const { room } = useCurrentRoom()
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)

  // Joining, leaving or finishing a match usually happens on another page; re-check whenever the route changes.
  useEffect(() => {
    invalidatePaths(ENDPOINTS.currentRoom).catch(() => undefined)
  }, [pathname])

  if (!room || pathname === paths.room(room.code)) return null
  const action = exitAction(room)

  const exit = async () => {
    setBusy(true)
    try {
      await roomOperation(room.code, action.op)
      toast.success(action.done)
    } catch (error) {
      showError(error)
    } finally {
      setBusy(false)
      await invalidatePaths(ENDPOINTS.currentRoom).catch(() => undefined)
    }
  }

  return (
    <section className="currentRoom" aria-label="Your current room">
      <Radio size={16} aria-hidden className="live" />
      <div className="roomInfo">
        <b>
          {room.gameName} · Room {room.code}
        </b>
        <span>
          {statusText(room)} · {MODE_LABEL[room.mode]}
          {room.isHost ? ' · You are host' : ''}
        </span>
      </div>
      <div className="actions">
        <Link className="button primary small" to={paths.room(room.code)}>
          <DoorOpen size={15} aria-hidden /> Open room
        </Link>
        <button type="button" className="small" disabled={busy} onClick={() => setConfirming(true)}>
          {room.status === 'Playing' && <Flag size={15} aria-hidden />}
          {action.label}
        </button>
      </div>
      <ConfirmDialog
        open={confirming}
        title={action.title}
        description={action.description}
        confirmLabel={action.label}
        danger
        onConfirm={() => {
          exit().catch(showError)
        }}
        onClose={() => setConfirming(false)}
      />
    </section>
  )
}
