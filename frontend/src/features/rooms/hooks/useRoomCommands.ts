import { useCallback, useMemo } from 'react'
import { api, showError } from '../../../api/client'
import { addBot, roomOperation, type RoomOperation } from '../../../api/rooms'
import { endpoint } from '../../../config/api'
import { HUB_METHODS, type HubMethod } from '../../../config/hub'
import { invokeHub, isHubConnected } from '../../../signalr/connection'
import type { BotLevel, Settings } from '../../../types'

interface CommandOptions {
  method: HubMethod
  args: unknown[]
  /** REST equivalent used while the realtime connection is down. */
  fallback?: () => Promise<void>
}

/** Lobby and match commands. Uses the hub when connected and falls back to REST where an endpoint exists. */
export function useRoomCommands(code: string, refresh: () => Promise<void>) {
  const run = useCallback(
    async ({ method, args, fallback }: CommandOptions): Promise<boolean> => {
      try {
        if (isHubConnected() || !fallback) await invokeHub(method, code, ...args)
        else await fallback()
      } catch (error) {
        showError(error)
        return false
      }
      // Best-effort: room events also trigger a refresh, and after leaving the snapshot is no longer ours.
      refresh().catch(() => undefined)
      return true
    },
    [code, refresh],
  )

  return useMemo(() => {
    const rest = (op: RoomOperation, target?: string) => () => roomOperation(code, op, target)
    return {
      setReady: (ready: boolean) =>
        run({ method: HUB_METHODS.setReady, args: [ready], fallback: rest(ready ? 'ready' : 'unready') }),
      start: () => run({ method: HUB_METHODS.startGame, args: [], fallback: rest('start') }),
      leave: () => run({ method: HUB_METHODS.leaveRoom, args: [], fallback: rest('leave') }),
      kick: (userId: string) =>
        run({ method: HUB_METHODS.kickPlayer, args: [userId], fallback: rest('kick', userId) }),
      addBot: (level: BotLevel) =>
        run({ method: HUB_METHODS.addBot, args: [level], fallback: () => addBot(code, level) }),
      transferHost: (userId: string) =>
        run({ method: HUB_METHODS.transferHost, args: [userId], fallback: rest('transfer', userId) }),
      updateSettings: (settings: Settings) =>
        run({
          method: HUB_METHODS.updateRoomSettings,
          args: [settings],
          fallback: async () => {
            await api.patch(`${endpoint.room(code)}/settings`, settings)
          },
        }),
      requestRematch: () => run({ method: HUB_METHODS.requestRematch, args: [], fallback: rest('rematch') }),
      acceptRematch: () => run({ method: HUB_METHODS.acceptRematch, args: [], fallback: rest('rematch') }),
      surrender: () => run({ method: HUB_METHODS.surrender, args: [], fallback: rest('surrender') }),
      invite: (userId: string) => run({ method: HUB_METHODS.invitePlayer, args: [userId] }),
      chat: (message: string) => run({ method: HUB_METHODS.sendChatMessage, args: [message] }),
      react: (emoji: string) => run({ method: HUB_METHODS.sendReaction, args: [emoji] }),
    }
  }, [code, run])
}

export type RoomCommands = ReturnType<typeof useRoomCommands>
