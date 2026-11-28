import { Delete } from 'lucide-react'
import { MAX_GUESSES, WORD_LENGTH, describeScoredGuess, type Mark, type ScoredGuess } from './logic'
import './daily-five.css'

const KEY_ROWS = ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'] as const
const spell = (letters: string) => (letters ? [...letters].join(' ') : 'nothing yet')

/** Prefixed state classes, so they can't pick up global rules such as `.empty` or `.active`. */
const MARK_CLASS: Record<Mark | 'filled' | 'empty', string> = {
  correct: 'd5Correct',
  present: 'd5Present',
  absent: 'd5Absent',
  filled: 'd5Filled',
  empty: 'd5Empty',
}

export function Tile({
  letter,
  mark,
  flip,
  index,
}: Readonly<{ letter?: string; mark?: Mark; flip?: boolean; index: number }>) {
  const classes = ['d5Tile', MARK_CLASS[mark ?? (letter ? 'filled' : 'empty')], flip ? 'd5Flip' : '']
  return (
    <span
      className={classes.join(' ').trim()}
      style={flip ? { animationDelay: `${index * 110}ms` } : undefined}
      aria-hidden
    >
      {letter}
    </span>
  )
}

export function GuessGrid({
  guesses,
  current,
  playing,
  animateRow = null,
  shake = 0,
}: Readonly<{
  guesses: readonly ScoredGuess[]
  current: string
  playing: boolean
  animateRow?: number | null
  shake?: number
}>) {
  return (
    <ol className="d5Grid" aria-label="Guesses">
      {Array.from({ length: MAX_GUESSES }, (_, row) => {
        const guess = guesses[row]
        if (guess !== undefined) {
          return (
            <li key={row} className="d5Row" aria-label={`Guess ${row + 1}, ${describeScoredGuess(guess)}`}>
              {[...guess.word].map((letter, i) => (
                <Tile key={i} index={i} letter={letter} mark={guess.marks[i]} flip={row === animateRow} />
              ))}
            </li>
          )
        }
        const typing = playing && row === guesses.length
        const letters = typing ? current : ''
        return (
          <li
            key={typing ? `typing-${shake}` : row}
            className={typing && shake > 0 ? 'd5Row d5Shaking' : 'd5Row'}
            aria-label={typing ? `Guess ${row + 1}, typing: ${spell(letters)}` : `Guess ${row + 1}, empty`}
          >
            {Array.from({ length: WORD_LENGTH }, (_, i) => (
              <Tile key={i} index={i} letter={letters[i]} />
            ))}
          </li>
        )
      })}
    </ol>
  )
}

export const KEY_STATE_TEXT: Record<Mark, string> = {
  correct: 'correct position',
  present: 'in the word',
  absent: 'not in the word',
}

export function Keyboard({
  marks,
  disabled,
  onKey,
}: Readonly<{ marks: Map<string, Mark>; disabled: boolean; onKey: (key: string) => void }>) {
  return (
    <div className="d5Keys" role="group" aria-label="Keyboard">
      {KEY_ROWS.map((row, r) => (
        <div key={row} className="d5KeyRow">
          {r === 2 && (
            <button type="button" className="d5Key d5Wide" disabled={disabled} onClick={() => onKey('Enter')}>
              Enter
            </button>
          )}
          {[...row].map((letter) => {
            const mark = marks.get(letter)
            return (
              <button
                type="button"
                key={letter}
                className={mark ? `d5Key ${MARK_CLASS[mark]}` : 'd5Key'}
                aria-label={mark ? `${letter}, ${KEY_STATE_TEXT[mark]}` : letter}
                disabled={disabled}
                onClick={() => onKey(letter)}
              >
                {letter}
              </button>
            )
          })}
          {r === 2 && (
            <button
              type="button"
              className="d5Key d5Wide"
              aria-label="Backspace"
              disabled={disabled}
              onClick={() => onKey('Backspace')}
            >
              <Delete aria-hidden />
            </button>
          )}
        </div>
      ))}
    </div>
  )
}
