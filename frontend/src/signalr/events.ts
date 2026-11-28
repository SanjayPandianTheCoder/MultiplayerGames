import { useEffect, useRef } from 'react'
import { HUB_EVENTS, type HubEventName } from '../config/hub'
import type { ChatMessage, Move, PresenceStatus, ResultReason, Seat } from '../types'
import { getHub } from './connection'

export interface RoomEvent {
  room: string
}

export interface HubEventPayloads {
  [HUB_EVENTS.roomUpdated]: RoomEvent & { version: number }
  [HUB_EVENTS.playerJoined]: RoomEvent & { player: Seat }
  [HUB_EVENTS.playerLeft]: RoomEvent & { playerId: string }
  [HUB_EVENTS.playerReadyChanged]: RoomEvent & { playerId: string; ready: boolean }
  [HUB_EVENTS.hostChanged]: RoomEvent & { hostId: string }
  [HUB_EVENTS.gameStarted]: RoomEvent & { session: string }
  [HUB_EVENTS.gameStateUpdated]: RoomEvent & { session: string; version: number; drawingStream?: boolean }
  [HUB_EVENTS.turnChanged]: RoomEvent & { turn: number; round: number }
  [HUB_EVENTS.timerUpdated]: RoomEvent & { deadline: string; serverTime: string }
  [HUB_EVENTS.gameActionRejected]: RoomEvent & { actionId: string; reason: string }
  /** Another player's move still in progress. `move: null` withdraws their previous preview. */
  [HUB_EVENTS.movePreviewed]: RoomEvent & {
    session: string
    round: number
    seat: number
    move: Move | null
    id?: string | null
  }
  [HUB_EVENTS.drawingEdited]: RoomEvent & {
    session: string
    round: number
    revision: number
    id: string
    move: Move
  }
  [HUB_EVENTS.playerDisconnected]: RoomEvent & { playerId: string; graceUntil: string }
  [HUB_EVENTS.playerReconnected]: RoomEvent & { playerId: string }
  [HUB_EVENTS.gameEnded]: RoomEvent & { session: string; winners: string[]; reason: ResultReason }
  [HUB_EVENTS.matchFound]: RoomEvent & { game: string }
  [HUB_EVENTS.invitationReceived]: RoomEvent & { game: string; from: { id: string; name: string } }
  [HUB_EVENTS.rematchRequested]: RoomEvent & { playerId: string }
  [HUB_EVENTS.rematchStarted]: RoomEvent & { session: string }
  [HUB_EVENTS.chatMessageReceived]: ChatMessage
  [HUB_EVENTS.reactionReceived]: RoomEvent & { user: string; name: string; emoji: string }
  [HUB_EVENTS.notificationReceived]: { kind?: string; text?: string } | undefined
  [HUB_EVENTS.presenceChanged]: { userId: string; status: PresenceStatus } | undefined
  [HUB_EVENTS.catalogUpdated]: undefined
}

export type HubHandler<K extends HubEventName> = (payload: HubEventPayloads[K]) => void

/** Subscribe to a hub event for the lifetime of the component. The latest handler is always used. */
export function useHubEvent<K extends HubEventName>(name: K, handler: HubHandler<K>, enabled = true): void {
  const latest = useRef(handler)
  latest.current = handler
  useEffect(() => {
    if (!enabled) return undefined
    const hub = getHub()
    const listener = (payload: HubEventPayloads[K]) => latest.current(payload)
    hub.on(name, listener)
    return () => hub.off(name, listener)
  }, [name, enabled])
}

/** Subscribe one handler to several events (e.g. every room change that requires a snapshot refresh). */
export function useHubEvents(
  names: HubEventName[],
  handler: (payload: unknown) => void,
  enabled = true,
): void {
  const latest = useRef(handler)
  latest.current = handler
  const key = names.join('|')
  useEffect(() => {
    if (!enabled) return undefined
    const hub = getHub()
    const listener = (payload: unknown) => latest.current(payload)
    const list = key.split('|')
    list.forEach((name) => hub.on(name, listener))
    return () => list.forEach((name) => hub.off(name, listener))
  }, [key, enabled])
}
