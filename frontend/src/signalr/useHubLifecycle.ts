import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { showError } from '../api/client'
import { invalidatePaths } from '../api/queryClient'
import { joinRoomByCode } from '../api/rooms'
import { ENDPOINTS } from '../config/api'
import { HUB_EVENTS, HUB_METHODS, type HubEventName } from '../config/hub'
import { paths } from '../config/routes'
import { TIMING } from '../config/timing'
import { useAuth } from '../stores/auth'
import { useNetwork } from '../stores/network'
import { playSound } from '../services/sound'
import { invokeHub, isHubConnected, startHub, stopHub } from './connection'
import { useHubEvent, useHubEvents } from './events'

function ignore(): void {
  // Background refreshes are best-effort; the next event or poll retries.
}

/** Membership and lifecycle changes that can alter which room the player is held in, or its status. */
const CURRENT_ROOM_EVENTS: HubEventName[] = [
  HUB_EVENTS.playerJoined,
  HUB_EVENTS.playerLeft,
  HUB_EVENTS.hostChanged,
  HUB_EVENTS.gameStarted,
  HUB_EVENTS.gameEnded,
  HUB_EVENTS.matchFound,
  HUB_EVENTS.rematchRequested,
  HUB_EVENTS.rematchStarted,
]

/** Keep one hub connection alive while signed in, retrying until it connects. */
function useConnection(userId: string | undefined): void {
  useEffect(() => {
    if (!userId) return undefined
    let disposed = false
    const connect = async () => {
      if (disposed) return
      try {
        await startHub()
      } catch {
        useNetwork.setState({ status: 'Reconnecting' })
      }
    }
    connect().catch(ignore)
    const timer = window.setInterval(() => {
      connect().catch(ignore)
    }, TIMING.hubRetryMs)
    return () => {
      disposed = true
      window.clearInterval(timer)
      stopHub().catch(ignore)
    }
  }, [userId])
}

/** Report Away while the tab is hidden. */
function useAwaySignal(userId: string | undefined): void {
  useEffect(() => {
    if (!userId) return undefined
    const report = () => {
      if (isHubConnected()) invokeHub(HUB_METHODS.setAway, document.hidden).catch(ignore)
    }
    document.addEventListener('visibilitychange', report)
    return () => document.removeEventListener('visibilitychange', report)
  }, [userId])
}

/** Global (non-room) hub events: invitations, matchmaking, notifications, presence and catalog changes. */
function useGlobalEvents(enabled: boolean): void {
  const navigate = useNavigate()

  const joinInvited = async (code: string) => {
    try {
      await joinRoomByCode(code)
      navigate(paths.room(code))
    } catch (error) {
      showError(error)
    }
  }

  useHubEvent(
    HUB_EVENTS.invitationReceived,
    (event) => {
      playSound('notify')
      invalidatePaths(ENDPOINTS.notifications).catch(ignore)
      toast(`${event.from.name} invited you to play`, {
        description: `Room ${event.room}`,
        action: { label: 'Join', onClick: () => joinInvited(event.room) },
      })
    },
    enabled,
  )

  useHubEvent(
    HUB_EVENTS.matchFound,
    (event) => {
      playSound('notify')
      toast.success('Match found!')
      if (!window.location.pathname.endsWith(event.room)) navigate(paths.room(event.room))
    },
    enabled,
  )

  // GameActionRejected needs no toast: the failed SubmitGameAction call is already reported by its caller,
  // and a rejection that the same-phase retry recovers from should stay silent.

  useHubEvent(
    HUB_EVENTS.notificationReceived,
    (event) => {
      // Matchmaking notices mean the queue was dissolved, so the current room changed too.
      invalidatePaths(ENDPOINTS.notifications, ENDPOINTS.friends, ENDPOINTS.currentRoom).catch(ignore)
      if (event?.text) toast(event.text)
    },
    enabled,
  )

  useHubEvents(CURRENT_ROOM_EVENTS, () => invalidatePaths(ENDPOINTS.currentRoom).catch(ignore), enabled)

  useHubEvent(
    HUB_EVENTS.presenceChanged,
    () => invalidatePaths(ENDPOINTS.friends, ENDPOINTS.pulse).catch(ignore),
    enabled,
  )

  useHubEvent(
    HUB_EVENTS.catalogUpdated,
    () => invalidatePaths(ENDPOINTS.games, ENDPOINTS.activity).catch(ignore),
    enabled,
  )
}

/** Mount once at the application root, above any layout switch, so viewport changes never reconnect. */
export function useHubLifecycle(): void {
  const userId = useAuth((s) => s.user?.id)
  useConnection(userId)
  useAwaySignal(userId)
  useGlobalEvents(!!userId)
}
