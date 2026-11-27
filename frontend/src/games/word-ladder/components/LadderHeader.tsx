import { ArrowRight } from 'lucide-react'
import { WORD_LENGTH } from '../types'
import type { WordLadderModel } from '../hooks/useWordLadder'
import { WordTiles } from './WordTiles'

/** Goal summary: start → target, letters already in place and moves taken together. */
export function LadderHeader({
  model,
  compact = false,
}: Readonly<{ model: WordLadderModel; compact?: boolean }>) {
  const start = model.chain[0] ?? ''
  return (
    <header className={compact ? 'ladderHeader compact' : 'ladderHeader'}>
      <h2>Reach {model.target.toUpperCase()} together</h2>
      <div className="ladderGoal" aria-hidden>
        <WordTiles word={start} size="sm" />
        <ArrowRight size={18} />
        <WordTiles word={model.target} size="sm" className="goal" />
      </div>
      <div className="ladderProgress">
        <span>
          <b>
            {model.inPlace}/{WORD_LENGTH}
          </b>{' '}
          letters in place
        </span>
        <meter min={0} max={WORD_LENGTH} value={model.inPlace} aria-label="Letters in place" />
        <span>
          <b>{model.moves}</b> {model.moves === 1 ? 'move' : 'moves'}
        </span>
      </div>
    </header>
  )
}
