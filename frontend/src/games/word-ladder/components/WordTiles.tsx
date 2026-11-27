import { WORD_LENGTH } from '../types'

interface WordTilesProps {
  word: string
  /** When given, letters that already match the target are tinted. */
  target?: string
  /** Letter positions that changed from the previous rung. */
  changed?: number[]
  size?: 'md' | 'sm'
  className?: string
}

/** A four-letter word as tiles. Purely visual: callers provide the accessible text. */
export function WordTiles({
  word,
  target,
  changed = [],
  size = 'md',
  className = '',
}: Readonly<WordTilesProps>) {
  return (
    <span className={`wordTiles ${size} ${className}`.trim()} aria-hidden>
      {Array.from({ length: WORD_LENGTH }, (_, index) => {
        const letter = word[index] ?? ''
        const classes = [
          letter ? '' : 'blank',
          target && letter && letter === target[index] ? 'inPlace' : '',
          changed.includes(index) ? 'changed' : '',
        ]
        return (
          <b key={index} className={classes.join(' ').trim()}>
            {letter}
          </b>
        )
      })}
    </span>
  )
}
