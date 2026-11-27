import { useState } from 'react'
import { Eye, EyeOff, KeyRound } from 'lucide-react'
import type { NumberGuessingModel } from '../hooks/useNumberGuessing'
import { DigitTiles } from './GuessLog'

const MASK = '••••'

/** The player's own locked secret (masked by default) and, after the match, both revealed secrets. */
export function SecretPanel({ model }: Readonly<{ model: NumberGuessingModel }>) {
  const [reveal, setReveal] = useState(false)
  if (model.revealed) {
    return (
      <div className="secretPanel revealed">
        <span className="secretLabel">
          <KeyRound size={15} aria-hidden /> Secrets revealed
        </span>
        <div className="secretPair">
          <span>
            <small className="muted">Yours</small>
            <DigitTiles value={String(model.revealed[model.mySeat] || '')} />
          </span>
          <span>
            <small className="muted">{model.opponent}</small>
            <DigitTiles value={String(model.revealed[model.theirSeat] || '')} />
          </span>
        </div>
      </div>
    )
  }
  if (!model.locked) return null
  return (
    <div className="secretPanel">
      <span className="secretLabel">
        <KeyRound size={15} aria-hidden /> Your secret
      </span>
      <DigitTiles value={reveal ? String(model.ownSecret) : MASK} className={reveal ? '' : 'masked'} />
      <button
        type="button"
        className="ghost iconButton"
        aria-label={reveal ? 'Hide your secret' : 'Show your secret'}
        aria-pressed={reveal}
        onClick={() => setReveal((value) => !value)}
      >
        {reveal ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
      </button>
    </div>
  )
}
