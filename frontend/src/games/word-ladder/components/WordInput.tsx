import { CornerDownLeft, Undo2 } from 'lucide-react'
import { WORD_LENGTH } from '../types'
import type { WordLadderModel } from '../hooks/useWordLadder'

/** Only a complete word is judged; partial input stays neutral. */
function toneOf(model: WordLadderModel): '' | 'ok' | 'bad' {
  if (model.check.ok) return 'ok'
  return model.word.length === WORD_LENGTH ? 'bad' : ''
}

/** Next-word entry with live validation, plus the shared undo. Hidden once the puzzle is over. */
export function WordInput({ model, readOnly }: Readonly<{ model: WordLadderModel; readOnly: boolean }>) {
  if (readOnly) return null
  const message = model.check.message || (model.myTurn ? 'Type a word or pick one from the dictionary.' : '')
  const tone = toneOf(model)
  return (
    <form
      className={model.canType ? 'wordInput ready' : 'wordInput'}
      onSubmit={(event) => {
        event.preventDefault()
        model.play()
      }}
    >
      <div className="wordRow">
        <label className="wordField">
          <span>Next word</span>
          <input
            value={model.word}
            disabled={!model.canType}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={WORD_LENGTH}
            placeholder={model.myTurn ? model.current.toUpperCase() : `${model.partner}'s turn`}
            aria-invalid={tone === 'bad'}
            aria-describedby="wordHint"
            onChange={(event) => model.setWord(event.target.value)}
          />
        </label>
        <button type="submit" className="primary" disabled={!model.canPlay}>
          <CornerDownLeft size={16} aria-hidden />
          Play word
        </button>
      </div>
      <div className="wordFooter">
        <small id="wordHint" className={`wordHint ${tone}`.trim()}>
          {message}
        </small>
        <button type="button" className="ghost small" disabled={!model.canUndo} onClick={model.undo}>
          <Undo2 size={15} aria-hidden />
          Undo last step
        </button>
      </div>
    </form>
  )
}
