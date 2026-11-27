import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { HUB_EVENTS } from '../../../config/hub'
import { ROUTES } from '../../../config/routes'
import { playSound } from '../../../services/sound'
import { useHubEvent } from '../../../signalr/events'
import type { Snapshot } from '../../../types'

function nameOf(snapshot: Snapshot | undefined, id: string): string {
  return snapshot?.room.players.find((player) => player.id === id)?.name ?? 'A player'
}

/** Room-scoped toasts: disconnects, reconnects, rematch requests and being removed by the host. */
export function useRoomNotices(code: string, me: string, snapshot: Snapshot | undefined): void {
  const navigate = useNavigate()

  useHubEvent(HUB_EVENTS.playerDisconnected, (event) => {
    if (event.room !== code || event.playerId === me) return
    const grace = snapshot?.graceSeconds ?? 0
    toast.warning(`${nameOf(snapshot, event.playerId)} disconnected`, {
      description: grace > 0 ? `Waiting up to ${grace} seconds for them to return.` : undefined,
    })
  })

  useHubEvent(HUB_EVENTS.playerReconnected, (event) => {
    if (event.room !== code || event.playerId === me) return
    toast.success(`${nameOf(snapshot, event.playerId)} reconnected`)
  })

  useHubEvent(HUB_EVENTS.rematchRequested, (event) => {
    if (event.room !== code || event.playerId === me) return
    playSound('notify')
    toast(`${nameOf(snapshot, event.playerId)} wants a rematch`)
  })

  useHubEvent(HUB_EVENTS.playerLeft, (event) => {
    if (event.room !== code || event.playerId !== me) return
    toast.info('You are no longer in this room.')
    navigate(ROUTES.lobby)
  })
}
