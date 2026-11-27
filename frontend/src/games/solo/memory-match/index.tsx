import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { RotateCcw } from 'lucide-react'
import { useReducedMotion } from '../../../hooks/useReducedMotion'
import { playSound } from '../../../services/sound'
import { ModePicker, SoloResult, SoloShell, StatRow } from '../components'
import { useStopwatch } from '../hooks'
import { formatScore } from '../meta'
import type { Random } from '../random'
import { submitScore } from '../records'
import { FACES } from './faces'
import {
  canFlip,
  flip,
  flipOutcome,
  hasStarted,
  hideMismatch,
  isBlocked,
  isComplete,
  isFaceUp,
  MISMATCH_DELAY_MS,
  moveFocus,
  newGame,
  pairsFound,
  SIZE_ORDER,
  SIZES,
  type BoardSize,
  type MemoryState,
} from './logic'
import './memory-match.css'

const SIZE_OPTIONS = SIZE_ORDER.map((value) => ({ value, label: SIZES[value].label }))
const DEFAULT_SIZE: BoardSize = 'medium'

function cardLabel(state: MemoryState, index: number): string {
  const position = `Card ${index + 1}`
  if (!isFaceUp(state, index)) return `${position}, face down`
  const face = FACES[state.cards[index]].name
  return state.matched[index] ? `${position}, ${face}, matched` : `${position}, ${face}`
}

interface MemoryMatchProps {
  /** Source of randomness for dealing; injectable so tests can deal a known board. */
  random?: Random
}

export function MemoryMatch({ random = Math.random }: Readonly<MemoryMatchProps>) {
  const [size, setSize] = useState<BoardSize>(DEFAULT_SIZE)
  const [round, setRound] = useState(0)
  const [game, setGame] = useState(() => newGame(DEFAULT_SIZE, FACES.length, random))
  const [focus, setFocus] = useState(0)
  const [newBest, setNewBest] = useState<boolean | null>(null)
  const [announcement, setAnnouncement] = useState('')
  const cardRefs = useRef<(HTMLButtonElement | null)[]>([])
  const reduced = useReducedMotion()

  const { pairs, columns } = SIZES[size]
  const complete = isComplete(game)
  const seconds = useStopwatch(hasStarted(game) && !complete, round)

  // A mismatched pair stays visible briefly, then flips back. Restarting or leaving cancels the timer.
  useEffect(() => {
    if (!isBlocked(game)) return
    const timer = window.setTimeout(() => setGame((current) => hideMismatch(current)), MISMATCH_DELAY_MS)
    return () => window.clearTimeout(timer)
  }, [game])

  function restart(nextSize: BoardSize = size) {
    setSize(nextSize)
    setGame(newGame(nextSize, FACES.length, random))
    setRound((r) => r + 1)
    setFocus(0)
    setNewBest(null)
    setAnnouncement('')
  }

  function handleFlip(index: number) {
    setFocus(index)
    const next = flip(game, index)
    const outcome = flipOutcome(game, next)
    if (outcome === 'ignored') return
    setGame(next)
    const face = FACES[next.cards[index]].name
    if (outcome === 'first') {
      setAnnouncement(`Card ${index + 1}, ${face}.`)
      playSound('move')
    } else if (outcome === 'mismatch') {
      const other = FACES[next.cards[next.open[0]]].name
      setAnnouncement(`No match: ${other} and ${face}.`)
      playSound('move')
    } else if (isComplete(next)) {
      setAnnouncement(`Match: ${face}. All pairs found.`)
      setNewBest(submitScore('memory-match', size, next.moves))
      playSound('win')
    } else {
      setAnnouncement(`Match: ${face}. ${pairsFound(next)} of ${pairs} pairs found.`)
      playSound('goal')
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const target = moveFocus(focus, event.key, columns, game.cards.length)
    if (target === null) return
    event.preventDefault()
    setFocus(target)
    cardRefs.current[target]?.focus()
  }

  const blocked = isBlocked(game)

  return (
    <SoloShell
      game="memory-match"
      title="Memory Match"
      sub="Flip two cards per turn and clear every pair in as few moves as you can."
      actions={
        <ModePicker
          label="Board size"
          options={SIZE_OPTIONS}
          value={size}
          onChange={(value) => restart(value)}
        />
      }
    >
      <section className="panel mmPanel" aria-label="Memory Match board">
        <StatRow
          stats={[
            { label: 'Pairs', value: `${pairsFound(game)}/${pairs}` },
            { label: 'Moves', value: game.moves },
            { label: 'Time', value: formatScore('time', seconds) },
          ]}
        />
        <div
          className={reduced ? 'mmGrid mmReduced' : 'mmGrid'}
          role="group"
          aria-label={`Cards, ${columns} per row`}
          style={{ '--mm-cols': columns } as CSSProperties}
          onKeyDown={handleKeyDown}
        >
          {game.cards.map((faceId, index) => {
            const face = FACES[faceId]
            const up = isFaceUp(game, index)
            const matched = game.matched[index]
            const missed = blocked && game.open.includes(index)
            const classes = ['mmCard', up && 'mmUp', matched && 'mmMatched', missed && 'mmMiss']
            return (
              <button
                key={`${round}-${index}`}
                ref={(node) => {
                  cardRefs.current[index] = node
                }}
                type="button"
                className={classes.filter(Boolean).join(' ')}
                tabIndex={index === focus ? 0 : -1}
                aria-label={cardLabel(game, index)}
                aria-disabled={!canFlip(game, index)}
                onClick={() => handleFlip(index)}
                onFocus={() => setFocus(index)}
              >
                <span className="mmInner" aria-hidden>
                  <span className="mmBack" />
                  <span className="mmFront" style={{ color: face.color }}>
                    <face.Icon />
                  </span>
                </span>
              </button>
            )
          })}
        </div>
        <p className="mmSrOnly" aria-live="polite">
          {announcement}
        </p>
        {complete ? (
          <SoloResult title="Board cleared!" newBest={newBest ?? false} onAgain={() => restart()}>
            <p>
              {pairs} pairs in {game.moves} moves and {formatScore('time', seconds)}.
            </p>
          </SoloResult>
        ) : (
          <div className="mmFooter">
            <p className="muted small">Arrow keys move between cards; Enter or Space flips.</p>
            <button type="button" className="ghost small" onClick={() => restart()}>
              <RotateCcw aria-hidden /> New board
            </button>
          </div>
        )}
      </section>
    </SoloShell>
  )
}

export default function MemoryMatchPage() {
  return <MemoryMatch />
}
