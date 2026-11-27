import { HubConnectionBuilder, HubConnectionState, LogLevel, type HubConnection } from '@microsoft/signalr'
import { refreshSession } from '../api/client'
import { invalidateAll } from '../api/queryClient'
import { env } from '../config/env'
import type { HubMethod } from '../config/hub'
import { TIMING } from '../config/timing'
import { useAuth } from '../stores/auth'
import { useNetwork } from '../stores/network'

const MS_PER_SECOND = 1000

let connection: HubConnection | null = null

function tokenExpiry(token: string): number {
  try {
    const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    const { exp } = JSON.parse(atob(payload)) as { exp?: number }
    return (exp ?? 0) * MS_PER_SECOND
  } catch {
    // A malformed token is treated as expired so a refresh is attempted.
    return 0
  }
}

async function accessToken(): Promise<string> {
  const token = useAuth.getState().token
  if (token && tokenExpiry(token) < Date.now() + TIMING.tokenRefreshMarginMs) await refreshSession()
  return useAuth.getState().token
}

function build(): HubConnection {
  const hub = new HubConnectionBuilder()
    .withUrl(env.hubUrl, { accessTokenFactory: accessToken })
    .withAutomaticReconnect(env.reconnectDelays)
    .configureLogging(LogLevel.Warning)
    .build()
  hub.onreconnecting(() => useNetwork.setState({ status: 'Reconnecting' }))
  hub.onreconnected(() => {
    useNetwork.setState({ status: 'Connected' })
    invalidateAll().catch(() => undefined)
  })
  hub.onclose(() => useNetwork.setState({ status: 'Disconnected' }))
  return hub
}

/** The single SignalR connection for this browser tab, created on first use. */
export function getHub(): HubConnection {
  connection ??= build()
  return connection
}

export function isHubConnected(): boolean {
  return connection?.state === HubConnectionState.Connected
}

export async function startHub(): Promise<void> {
  const hub = getHub()
  if (hub.state !== HubConnectionState.Disconnected) return
  useNetwork.setState({ status: 'Connecting' })
  await hub.start()
  useNetwork.setState({ status: 'Connected' })
}

export async function stopHub(): Promise<void> {
  if (connection && connection.state !== HubConnectionState.Disconnected) await connection.stop()
  useNetwork.setState({ status: 'Idle' })
}

export function invokeHub<T = void>(method: HubMethod, ...args: unknown[]): Promise<T> {
  return getHub().invoke<T>(method, ...args)
}

/** Fire-and-forget: resolves once the message is sent, without waiting for (or reporting) the server's result. */
export function sendHub(method: HubMethod, ...args: unknown[]): Promise<void> {
  return getHub().send(method, ...args)
}
