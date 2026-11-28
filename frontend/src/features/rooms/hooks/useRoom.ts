import { useCallback, useEffect, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { errorMessage } from '../../../api/client'
import { QUERY_KEYS } from '../../../config/api'
import { ROOM_REFRESH_EVENTS } from '../../../config/hub'
import { TIMING } from '../../../config/timing'
import { useHubEvents } from '../../../signalr/events'
import { useNetwork } from '../../../stores/network'
import type { TimedSnapshot } from '../../../types'
import { fetchSnapshot, rejoin, requestSnapshot } from '../api'

function isForRoom(payload: unknown, code: string): payload is { room: string; drawingStream?: unknown } {
  if (typeof payload !== 'object' || payload === null) return false
  return (payload as { room?: unknown }).room === code
}

/** Coalesce bursts of room events (RoomUpdated + TurnChanged + TimerUpdated…) into one snapshot pull. */
function useCoalescedRefresh(refresh: () => Promise<void>) {
  const timer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(timer.current), [])
  return useCallback(() => {
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => {
      refresh().catch(() => undefined)
    }, TIMING.roomRefreshDebounceMs)
  }, [refresh])
}

export interface RoomState {
  snapshot: TimedSnapshot | undefined
  error: string | null
  loading: boolean
  refresh: () => Promise<void>
}

/** Live, personalised room snapshot: REST on entry, RejoinGame on (re)connect, pulls on room events. */
export function useRoom(code: string): RoomState {
  const client = useQueryClient()
  const status = useNetwork((s) => s.status)
  const [joinError, setJoinError] = useState<string | null>(null)
  const query = useQuery<TimedSnapshot>({
    queryKey: QUERY_KEYS.room(code),
    queryFn: () => fetchSnapshot(code),
    retry: false,
  })

  const refresh = useCallback(async () => {
    const snapshot = await requestSnapshot(code)
    client.setQueryData(QUERY_KEYS.room(code), snapshot)
  }, [client, code])

  useEffect(() => {
    if (status !== 'Connected') return undefined
    let cancelled = false
    rejoin(code)
      .then((snapshot) => {
        if (cancelled) return
        client.setQueryData(QUERY_KEYS.room(code), snapshot)
        setJoinError(null)
      })
      .catch((error: unknown) => {
        if (!cancelled) setJoinError(errorMessage(error))
      })
    return () => {
      cancelled = true
    }
  }, [client, code, status])

  const schedule = useCoalescedRefresh(refresh)
  useHubEvents(ROOM_REFRESH_EVENTS, (payload) => {
    if (isForRoom(payload, code) && payload.drawingStream !== true) schedule()
  })

  const failed = query.isError && !query.data
  return {
    snapshot: query.data,
    error: failed ? (joinError ?? errorMessage(query.error)) : null,
    loading: query.isLoading,
    refresh,
  }
}
