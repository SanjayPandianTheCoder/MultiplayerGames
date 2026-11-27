import { useState } from 'react'
import { CalendarDays, Delete, Flame, Shuffle } from 'lucide-react'
import { useReducedMotion } from '../../../hooks/useReducedMotion'
import { playSound } from '../../../services/sound'
import { ModePicker, SoloResult, SoloShell, StatRow } from '../components'
import { useGameKeys } from '../hooks'
import { todayKey, type Random } from '../random'
import { dailyStreak, saveDaily, submitScore, useDaily } from '../records'
import {
  MAX_GUESSES,
  WORD_LENGTH,
  backspace,
  dailyAnswer,
  describeGuess,
  letterMarks,
  newBoard,
  parseSummary,
  practiceAnswer,
  scoreGuess,
  status,
  submitGuess,
  summarize,
  typeLetter,
  type Board,
  type Mark,
} from './logic'
import './daily-five.css'

const GAME = 'daily-five'
const PROGRESS_KEY = 'gamearena.daily-five.progress'
const KEY_ROWS = ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'] as const

type Mode = 'daily' | 'practice'
const MODES = [
  { value: 'daily', label: 'Daily' },
  { value: 'practice', label: 'Practice' },
] as const

/** Guesses for today's daily, kept on this device so a reload doesn't restart the puzzle. */
function loadProgress(date: string): string[] {
  try {
    const saved = JSON.parse(localStorage.getItem(PROGRESS_KEY) ?? 'null') as {
      date?: string
      guesses?: unknown
    } | null
    if (saved?.date !== date || !Array.isArray(saved.guesses)) return []
    return saved.guesses.filter((g): g is string => typeof g === 'string' && g.length === WORD_LENGTH)
  } catch {
    return []
  }
}

function saveProgress(date: string, guesses: string[]) {
  try {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify({ date, guesses }))
  } catch {
    // Storage blocked: the puzzle still works, it just restarts on reload.
  }
}

const guessCount = (n: number) => `${n} ${n === 1 ? 'guess' : 'guesses'}`
const dayCount = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`

/** Prefixed state classes, so they can't pick up global rules such as `.empty` or `.active`. */
const MARK_CLASS: Record<Mark | 'filled' | 'empty', string> = {
  correct: 'd5Correct',
  present: 'd5Present',
  absent: 'd5Absent',
  filled: 'd5Filled',
  empty: 'd5Empty',
}

function Tile({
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

function GuessGrid({
  board,
  animateRow,
  shake,
}: Readonly<{ board: Board; animateRow: number | null; shake: number }>) {
  const playing = status(board) === 'playing'
  return (
    <ol className="d5Grid" aria-label="Guesses">
      {Array.from({ length: MAX_GUESSES }, (_, row) => {
        const guess = board.guesses[row]
        if (guess !== undefined) {
          const marks = scoreGuess(guess, board.answer)
          return (
            <li
              key={row}
              className="d5Row"
              aria-label={`Guess ${row + 1}, ${describeGuess(guess, board.answer)}`}
            >
              {[...guess].map((letter, i) => (
                <Tile key={i} index={i} letter={letter} mark={marks[i]} flip={row === animateRow} />
              ))}
            </li>
          )
        }
        const typing = playing && row === board.guesses.length
        const letters = typing ? board.current : ''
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

const spell = (letters: string) => (letters ? [...letters].join(' ') : 'nothing yet')

const describeMarks = (marks: Mark[]) =>
  marks.map((mark, i) => 'letter ' + (i + 1) + ' ' + KEY_STATE_TEXT[mark]).join(', ')

/** A finished daily shown from its saved summary, when the guesses themselves aren't on this device. */
function SummaryGrid({ detail }: Readonly<{ detail?: string }>) {
  const rows = parseSummary(detail)
  if (rows.length === 0) return null
  return (
    <ol className="d5Grid d5Summary" aria-label="Your guesses today">
      {rows.map((marks, row) => (
        <li key={row} className="d5Row" aria-label={`Guess ${row + 1}: ${describeMarks(marks)}`}>
          {marks.map((mark, i) => (
            <Tile key={i} index={i} mark={mark} />
          ))}
        </li>
      ))}
    </ol>
  )
}

const KEY_STATE_TEXT: Record<Mark, string> = {
  correct: 'correct position',
  present: 'in the word',
  absent: 'not in the word',
}

function Keyboard({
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

function dailyStats(date: string, streak: number) {
  return [
    {
      label: 'Puzzle',
      value: (
        <span className="d5Date">
          <CalendarDays size={15} aria-hidden /> {date}
        </span>
      ),
    },
    {
      label: 'Streak',
      value: (
        <span className="d5Date">
          <Flame size={15} aria-hidden /> {streak}
        </span>
      ),
    },
  ]
}

interface DailyFiveGameProps {
  /** UTC date of the daily puzzle; defaults to today. */
  date?: string
  /** Randomness for practice words. */
  random?: Random
}

export function DailyFiveGame({ date = todayKey(), random = Math.random }: Readonly<DailyFiveGameProps>) {
  const still = useReducedMotion()
  const entry = useDaily(GAME, date)
  const [mode, setMode] = useState<Mode>('daily')
  const [daily, setDaily] = useState(() => newBoard(dailyAnswer(date), loadProgress(date)))
  const [practice, setPractice] = useState(() => newBoard(practiceAnswer(random)))
  const [message, setMessage] = useState('')
  const [announcement, setAnnouncement] = useState('')
  const [newBest, setNewBest] = useState(false)
  const [animateRow, setAnimateRow] = useState<number | null>(null)
  const [shake, setShake] = useState(0)

  const board = mode === 'daily' ? daily : practice
  const setBoard = mode === 'daily' ? setDaily : setPractice
  const state = status(board)
  // A daily finished earlier (maybe on another visit) can't be replayed.
  const dailyLocked = mode === 'daily' && !!entry
  const canPlay = state === 'playing' && !dailyLocked

  function finish(next: Board) {
    const won = status(next) === 'won'
    const guesses = next.guesses.length
    if (mode === 'daily') {
      saveDaily(GAME, date, { won, score: guesses, detail: summarize(next.guesses, next.answer) })
      setNewBest(won && submitScore(GAME, 'daily', guesses))
    } else {
      setNewBest(won && submitScore(GAME, 'practice', guesses))
    }
    playSound(won ? 'win' : 'lose')
  }

  function press(key: string) {
    if (!canPlay) return
    if (key === 'Backspace') {
      setBoard(backspace(board))
      setMessage('')
      return
    }
    if (key !== 'Enter') {
      setBoard(typeLetter(board, key))
      setMessage('')
      return
    }
    const result = submitGuess(board)
    if (result.error) {
      setMessage(result.error)
      if (!still) setShake((n) => n + 1)
      return
    }
    const next = result.board
    setBoard(next)
    setMessage('')
    setAnimateRow(still ? null : next.guesses.length - 1)
    setAnnouncement(describeGuess(next.guesses.at(-1) ?? '', next.answer))
    if (mode === 'daily') saveProgress(date, next.guesses)
    if (status(next) === 'playing') playSound('move')
    else finish(next)
  }

  useGameKeys((event) => {
    const target = event.target instanceof Element ? event.target : null
    if (event.key === 'Enter') {
      // Let Enter activate other focused controls (mode picker, links); keyboard keys are ours.
      if (target?.closest('button, a') && !target.closest('.d5Keys')) return
      event.preventDefault()
      press('Enter')
    } else if (event.key === 'Backspace') {
      event.preventDefault()
      press('Backspace')
    } else if (/^[a-z]$/i.test(event.key)) {
      press(event.key.toUpperCase())
    }
  }, canPlay)

  function changeMode(next: Mode) {
    setMode(next)
    setMessage('')
    setNewBest(false)
    setAnimateRow(null)
  }

  function newPractice() {
    setPractice(newBoard(practiceAnswer(random, practice.answer)))
    setMessage('')
    setNewBest(false)
    setAnimateRow(null)
  }

  const streak = dailyStreak(GAME, date)
  const showSummary = dailyLocked && state === 'playing'
  const finished = state !== 'playing' || dailyLocked
  const won = mode === 'daily' && entry ? entry.won : state === 'won'
  const used = mode === 'daily' && entry ? entry.score : board.guesses.length

  return (
    <SoloShell
      game={GAME}
      title="Daily Five"
      sub="Find the hidden five-letter word in six guesses."
      actions={<ModePicker label="Mode" options={MODES} value={mode} onChange={changeMode} />}
    >
      <section className="panel d5Game" aria-label="Daily Five board">
        <StatRow
          stats={
            mode === 'daily'
              ? dailyStats(date, streak)
              : [{ label: 'Guesses left', value: MAX_GUESSES - board.guesses.length }]
          }
        />
        {mode === 'practice' && !finished && (
          <button type="button" className="ghost small d5NewWord" onClick={newPractice}>
            <Shuffle aria-hidden /> New word
          </button>
        )}

        {showSummary ? (
          <SummaryGrid detail={entry?.detail} />
        ) : (
          <GuessGrid board={board} animateRow={animateRow} shake={shake} />
        )}

        <p className="d5Message" aria-live="polite">
          {message}
        </p>
        <p className="srOnly" aria-live="polite">
          {announcement}
        </p>

        {finished ? (
          <SoloResult
            title={won ? 'Solved!' : 'Out of guesses'}
            newBest={newBest}
            onAgain={mode === 'daily' ? () => changeMode('practice') : newPractice}
            againLabel={mode === 'daily' ? 'Play practice' : 'New word'}
          >
            <p>
              {won ? (
                <>
                  You found <b className="d5Answer">{board.answer}</b> in {guessCount(used)}.
                </>
              ) : (
                <>
                  The word was <b className="d5Answer">{board.answer}</b>.
                </>
              )}
            </p>
            {mode === 'daily' && (
              <p className="muted small">
                Daily streak: {dayCount(streak)}. A new word arrives at midnight UTC.
              </p>
            )}
          </SoloResult>
        ) : (
          <Keyboard marks={letterMarks(board.guesses, board.answer)} disabled={!canPlay} onKey={press} />
        )}
      </section>
    </SoloShell>
  )
}

export default function DailyFivePage() {
  return <DailyFiveGame />
}
