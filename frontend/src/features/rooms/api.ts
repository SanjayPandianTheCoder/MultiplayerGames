import { api } from '../../api/client'
import { endpoint } from '../../config/api'
import { HUB_METHODS } from '../../config/hub'
import { invokeHub, isHubConnected } from '../../signalr/connection'
import type { Snapshot, TimedSnapshot } from '../../types'

/** Attach the local clock offset so countdowns follow the server's clock, not the device's. */
export function stamp<B>(snapshot: Snapshot<B>): TimedSnapshot<B> {
  return { ...snapshot, clockOffset: Date.parse(snapshot.serverTime) - Date.now() }
}

export async function fetchSnapshot(code: string): Promise<TimedSnapshot> {
  const { data } = await api.get<Snapshot>(endpoint.room(code))
  return stamp(data)
}

/** Latest personalised snapshot over the hub when connected, otherwise over REST. */
export async function requestSnapshot(code: string): Promise<TimedSnapshot> {
  if (!isHubConnected()) return fetchSnapshot(code)
  return stamp(await invokeHub<Snapshot>(HUB_METHODS.requestGameState, code))
}

/** Re-subscribe after entering the page or reconnecting; join first if the visitor is not yet a member. */
export async function rejoin(code: string): Promise<TimedSnapshot> {
  try {
    return stamp(await invokeHub<Snapshot>(HUB_METHODS.rejoinGame, code))
  } catch {
    // Not a member yet (e.g. opened an invitation link): try joining the waiting room instead.
    return stamp(await invokeHub<Snapshot>(HUB_METHODS.joinRoom, code))
  }
}
