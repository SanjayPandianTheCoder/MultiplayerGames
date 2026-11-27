import { useEffect, useRef } from 'react'
import { motion } from 'framer-motion'
import { Trophy } from 'lucide-react'
import { useReducedMotion } from '../../../hooks/useReducedMotion'
import { CODE_LENGTH, type Guess } from '../types'

interface GuessLogProps {
  title: string
  guesses: Guess[]
  /** Name of the player who made these guesses, for screen-reader labels. */
  guesser: string
  empty: string
  variant?: 'mine' | 'theirs'
}

/** Filled dots for digits in place. Only the count is known, so dots never map to positions. */
export function InPlaceDots({ correct }: Readonly<{ correct: number }>) {
  return (
    <span className="inPlace" aria-hidden>
      {Array.from({ length: CODE_LENGTH }, (_, index) => (
        <i key={index} className={index < correct ? 'on' : ''} />
      ))}
    </span>
  )
}

export function DigitTiles({ value, className = '' }: Readonly<{ value: string; className?: string }>) {
  return (
    <span className={`digits ${className}`.trim()} aria-hidden>
      {Array.from({ length: CODE_LENGTH }, (_, index) => (
        <b key={index}>{value[index] ?? ''}</b>
      ))}
    </span>
  )
}

/** One player's guesses, newest at the bottom, each with its digits-in-place feedback. */
export function GuessLog({ title, guesses, guesser, empty, variant = 'mine' }: Readonly<GuessLogProps>) {
  const still = useReducedMotion()
  const list = useRef<HTMLOListElement>(null)
  useEffect(() => {
    const element = list.current
    if (element) element.scrollTop = element.scrollHeight
  }, [guesses.length])
  return (
    <section className={`guessLog ${variant}`} aria-label={title}>
      <h3>
        {title}
        <span className="muted">{guesses.length}</span>
      </h3>
      {guesses.length === 0 ? (
        <p className="muted small">{empty}</p>
      ) : (
        <ol ref={list}>
          {guesses.map((guess, index) => {
            const solved = guess.correct === CODE_LENGTH
            return (
              <motion.li
                key={`${index}-${guess.number}`}
                className={solved ? 'solved' : ''}
                aria-label={`${guesser} guessed ${guess.number} · ${guess.correct} places correct`}
                initial={still ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
              >
                <span className="guessIndex">{index + 1}</span>
                <DigitTiles value={String(guess.number)} />
                <InPlaceDots correct={guess.correct} />
                <span className="guessScore">
                  {solved ? <Trophy size={14} aria-hidden /> : null}
                  {guess.correct}/{CODE_LENGTH}
                </span>
              </motion.li>
            )
          })}
        </ol>
      )}
    </section>
  )
}
