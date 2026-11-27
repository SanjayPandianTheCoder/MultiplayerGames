import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { HUB_EVENTS } from '../../../config/hub'
import { TIMING } from '../../../config/timing'
import { useReducedMotion } from '../../../hooks/useReducedMotion'
import { useHubEvent } from '../../../signalr/events'
import { usePreferences } from '../../../stores/preferences'
import { newActionId } from '../../../utils/id'

interface FloatingReaction {
  id: string
  emoji: string
  name: string
  left: number
}

const SPREAD_PERCENT = 70
const OFFSET_PERCENT = 15
const FLOAT_DISTANCE = -160
const MS_PER_SECOND = 1000

/** Emoji reactions float up over the board and fade out. */
export function ReactionLayer({ code }: Readonly<{ code: string }>) {
  const [items, setItems] = useState<FloatingReaction[]>([])
  const muted = usePreferences((s) => s.muted)
  const still = useReducedMotion()

  useHubEvent(HUB_EVENTS.reactionReceived, (event) => {
    if (event.room !== code || muted.includes(event.user)) return
    const item = {
      id: newActionId(),
      emoji: event.emoji,
      name: event.name,
      left: OFFSET_PERCENT + Math.random() * SPREAD_PERCENT,
    }
    setItems((current) => [...current, item])
    window.setTimeout(
      () => setItems((current) => current.filter((x) => x.id !== item.id)),
      TIMING.reactionLifetimeMs,
    )
  })

  return (
    <div className="reactionLayer" aria-live="polite">
      <AnimatePresence>
        {items.map((item) => (
          <motion.span
            key={item.id}
            className="reaction"
            style={{ left: `${item.left}%` }}
            initial={{ opacity: 0, y: 0, scale: 0.6 }}
            animate={{ opacity: 1, y: still ? 0 : FLOAT_DISTANCE, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: still ? 0 : TIMING.reactionLifetimeMs / MS_PER_SECOND }}
          >
            {item.emoji}
            <small>{item.name}</small>
          </motion.span>
        ))}
      </AnimatePresence>
    </div>
  )
}
