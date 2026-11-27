import { useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '../../../api/client'
import { QUERY_KEYS, endpoint } from '../../../config/api'
import { HUB_EVENTS } from '../../../config/hub'
import { LIMITS } from '../../../config/timing'
import { useHubEvent } from '../../../signalr/events'
import { usePreferences } from '../../../stores/preferences'
import type { ChatMessage } from '../../../types'

/** Room chat: persisted history over REST plus live messages from the hub, minus muted players. */
export function useChat(code: string) {
  const client = useQueryClient()
  const muted = usePreferences((s) => s.muted)
  const enabled = usePreferences((s) => s.chat)
  const key = QUERY_KEYS.chat(code)
  const { data } = useQuery<ChatMessage[]>({
    queryKey: key,
    queryFn: async () => (await api.get<ChatMessage[]>(endpoint.roomChat(code))).data ?? [],
    enabled,
  })

  useHubEvent(
    HUB_EVENTS.chatMessageReceived,
    (message) => {
      if (message.room !== code) return
      client.setQueryData<ChatMessage[]>(QUERY_KEYS.chat(code), (current = []) => {
        if (current.some((item) => item.id === message.id)) return current
        return [...current, message].slice(-LIMITS.chatHistory)
      })
    },
    enabled,
  )

  return {
    enabled,
    messages: (data ?? []).filter((message) => !muted.includes(message.user)),
  }
}
