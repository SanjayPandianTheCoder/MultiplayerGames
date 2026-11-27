import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { Radio, X } from 'lucide-react'
import { useReducedMotion } from '../../hooks/useReducedMotion'
import type { Game, Room } from '../../types'
import { formatDuration } from '../../utils/format'

const RINGS = [0, 1, 2]
const RING_DURATION_S = 2.4
const MS_PER_SECOND = 1000
const TICK_MS = 1000

function useElapsedSeconds(since: string): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), TICK_MS)
    return () => window.clearInterval(timer)
  }, [])
  return Math.max(0, (now - Date.parse(since)) / MS_PER_SECOND)
}

interface MatchmakingScreenProps {
  room: Room
  game: Game | undefined
  onCancel: () => void
}

/** Animated quick-play queue. The match starts automatically when the server fills the room. */
export function MatchmakingScreen({ room, game, onCancel }: Readonly<MatchmakingScreenProps>) {
  const still = useReducedMotion()
  const elapsed = useElapsedSeconds(room.created)
  return (
    <section className="matchmaking" aria-live="polite">
      <div className="radar" aria-hidden>
        {!still &&
          RINGS.map((ring) => (
            <motion.span
              key={ring}
              className="ring"
              initial={{ scale: 0.3, opacity: 0.8 }}
              animate={{ scale: 1.6, opacity: 0 }}
              transition={{
                duration: RING_DURATION_S,
                repeat: Infinity,
                delay: (ring * RING_DURATION_S) / RINGS.length,
              }}
            />
          ))}
        <span className="radarCore">
          <Radio />
        </span>
      </div>
      <h1>Finding opponents…</h1>
      <p>
        {game?.name ?? room.game} · {room.players.length}/{room.capacity} players found ·{' '}
        {formatDuration(elapsed)}
      </p>
      <p className="muted small">Your match starts as soon as the queue fills.</p>
      <button type="button" onClick={onCancel}>
        <X aria-hidden />
        Cancel matchmaking
      </button>
    </section>
  )
}
