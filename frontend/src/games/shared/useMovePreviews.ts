import { HUB_EVENTS } from '../../config/hub'
import { useHubEvent, type HubEventPayloads } from '../../signalr/events'

export type MovePreviewEvent = HubEventPayloads[typeof HUB_EVENTS.movePreviewed]

/** Receives other players' moves still in progress (see `GameScreenProps.preview`) for one room. */
export function useMovePreviews(
  room: string,
  handler: (event: MovePreviewEvent) => void,
  enabled = true,
): void {
  useHubEvent(
    HUB_EVENTS.movePreviewed,
    (event) => {
      if (event.room === room) handler(event)
    },
    enabled,
  )
}
