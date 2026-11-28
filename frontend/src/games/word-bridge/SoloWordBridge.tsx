import { useEffect, useRef, useState } from 'react'
import { api, errorMessage } from '../../api/client'
import { useApiQuery } from '../../api/hooks'
import { ModePicker, SoloResult, SoloShell } from '../solo/components'
import { saveDaily, submitScore } from '../solo/records'
import { BridgeForm, BridgeGraph, Chain } from './BridgeGraph'
import { pathWords, wordCount, type BridgeBoard } from './types'

const GAME = 'word-bridge'
const PATH = `/games/${GAME}`
const STORAGE_KEY = 'gamearena.word-bridge.daily'
const MODES = [
  { value: 'daily', label: 'Daily' },
  { value: 'practice', label: 'Practice' },
] as const
type Mode = (typeof MODES)[number]['value']

/** A puzzle as served by GET daily / POST practice. */
export interface BridgePuzzle {
  puzzle: number
  date: string | null
  start: string
  target: string
  par: number
  maxWords: number
  board: BridgeBoard
}

interface Evaluated {
  board: BridgeBoard
  bridge: string[] | null
}

function readDaily(puzzle: BridgePuzzle): string[] {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null')
    if (saved?.day === puzzle.date && saved.puzzle === puzzle.puzzle && Array.isArray(saved.words)) {
      return saved.words.filter((word: unknown) => typeof word === 'string')
    }
  } catch {
    // The game still works when browser storage is unavailable.
  }
  return []
}

function writeDaily(puzzle: BridgePuzzle, words: string[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ day: puzzle.date, puzzle: puzzle.puzzle, words }))
  } catch {
    // Saving is optional.
  }
}

export function PuzzleBoard({
  mode,
  puzzle,
  refresh,
}: Readonly<{ mode: Mode; puzzle: BridgePuzzle; refresh: () => void }>) {
  const [board, setBoard] = useState(puzzle.board)
  const [bridge, setBridge] = useState<string[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [newBest, setNewBest] = useState(false)
  const pending = useRef(false)
  const words = board.nodes.slice(2).map((node) => node.word)

  async function evaluate(next: string[]): Promise<Evaluated | null> {
    pending.current = true
    setBusy(true)
    setError('')
    try {
      const { data } = await api.post<Evaluated>(`${PATH}/board`, { puzzle: puzzle.puzzle, words: next })
      setBoard(data.board)
      setBridge(data.bridge)
      return data
    } catch (reason) {
      setError(errorMessage(reason))
      return null
    } finally {
      pending.current = false
      setBusy(false)
    }
  }

  // Restore today's progress from this device.
  useEffect(() => {
    if (mode !== 'daily') return
    const saved = readDaily(puzzle)
    if (saved.length > 0) void evaluate(saved)
    // Only on mount: each puzzle gets its own keyed board.
  }, [])

  async function add(word: string) {
    if (pending.current || board.connected) return
    const next = [...words, word]
    const result = await evaluate(next)
    if (!result) return
    if (mode === 'daily') writeDaily(puzzle, next)
    if (result.board.connected) {
      setNewBest(submitScore(GAME, mode, next.length))
      if (mode === 'daily' && puzzle.date) saveDaily(GAME, puzzle.date, { won: true, score: next.length })
    }
  }

  const used = wordCount(board)
  return (
    <div className="wbSolo">
      <p className="wbRound">
        Join <b>{puzzle.start}</b> to <b>{puzzle.target}</b> · the shortest bridge uses {puzzle.par} words
      </p>
      <BridgeGraph board={board} />
      {board.connected ? (
        <SoloResult
          title="Bridge complete"
          newBest={newBest}
          onAgain={mode === 'practice' ? refresh : undefined}
          againLabel="New puzzle"
        >
          <p>You connected them with {used === 1 ? '1 word' : `${used} words`}.</p>
          <Chain words={pathWords(board)} label="Your bridge" />
          {bridge && (
            <>
              <p className="muted">One of the shortest bridges:</p>
              <Chain words={[puzzle.start, ...bridge, puzzle.target]} label="Shortest bridge" />
            </>
          )}
        </SoloResult>
      ) : (
        <>
          <BridgeForm
            board={board}
            maxWords={puzzle.maxWords}
            enabled={used < puzzle.maxWords}
            busy={busy}
            onAdd={add}
          />
          <p className="wbHint muted">
            {used === 0
              ? 'Each word links to every word on the board that is close in meaning. Every word you add counts.'
              : `${used} of ${puzzle.maxWords} words · closest to ${puzzle.target}: ${board.progress.toFixed(1)} (links at 55)`}
          </p>
        </>
      )}
      {error && (
        <p role="alert" className="wbProblem">
          {error}
        </p>
      )}
    </div>
  )
}

export default function SoloWordBridge() {
  const [mode, setMode] = useState<Mode>('daily')
  const daily = useApiQuery<BridgePuzzle>(`${PATH}/daily`, { enabled: mode === 'daily' })
  const [practice, setPractice] = useState<BridgePuzzle>()
  const [run, setRun] = useState(0)
  const [starting, setStarting] = useState(false)
  const [error, setError] = useState('')

  async function startPractice() {
    setStarting(true)
    setError('')
    try {
      setPractice((await api.post<BridgePuzzle>(`${PATH}/practice`)).data)
      setRun((value) => value + 1)
    } catch (reason) {
      setError(errorMessage(reason))
    } finally {
      setStarting(false)
    }
  }

  const changeMode = (next: Mode) => {
    setMode(next)
    if (next === 'practice' && !practice) void startPractice()
  }

  let dailyContent = <p role="status">Loading daily puzzle…</p>
  if (daily.data) {
    dailyContent = (
      <PuzzleBoard
        key={`${daily.data.date}-${daily.data.puzzle}`}
        mode="daily"
        puzzle={daily.data}
        refresh={() => void daily.refetch()}
      />
    )
  } else if (daily.isError) {
    dailyContent = (
      <p role="alert">
        Could not load the daily puzzle. <button onClick={() => void daily.refetch()}>Retry</button>
      </p>
    )
  }

  return (
    <SoloShell
      game={GAME}
      title="Word Bridge"
      sub="Join two distant words with a chain of words close in meaning. Fewer words is better."
      actions={
        <ModePicker
          label="Game mode"
          value={mode}
          options={MODES}
          onChange={changeMode}
          disabled={starting}
        />
      }
    >
      <div hidden={mode !== 'daily'}>{mode === 'daily' || daily.data ? dailyContent : null}</div>
      <div hidden={mode !== 'practice'}>
        {starting && <p role="status">Starting practice…</p>}
        {error && (
          <p role="alert">
            {error} <button onClick={() => void startPractice()}>Retry</button>
          </p>
        )}
        {practice && !starting && (
          <PuzzleBoard key={run} mode="practice" puzzle={practice} refresh={() => void startPractice()} />
        )}
      </div>
    </SoloShell>
  )
}
