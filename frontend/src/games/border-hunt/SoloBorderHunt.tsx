import { useRef, useState } from 'react'
import { api, errorMessage } from '../../api/client'
import { useApiQuery } from '../../api/hooks'
import { ModePicker, SoloResult, SoloShell } from '../solo/components'
import { saveDaily, submitScore } from '../solo/records'
import { ClueList, CountryMap, GuessForm, countryName, guessCount, type Clue } from './board'

const GAME = 'border-hunt'
const PATH = `/games/${GAME}`
const STORAGE_KEY = 'gamearena.border-hunt.daily'
const MODES = [
  { value: 'daily', label: 'Daily' },
  { value: 'practice', label: 'Practice' },
] as const
type Mode = (typeof MODES)[number]['value']
interface Round {
  round: string
}

function readDaily(day: string): Clue[] {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null')
    if (saved?.day === day && Array.isArray(saved.guesses)) {
      return saved.guesses.filter(
        (clue: Clue | null) =>
          clue &&
          typeof clue.code === 'string' &&
          Number.isFinite(clue.distanceKm) &&
          typeof clue.solved === 'boolean' &&
          typeof clue.sharesBorder === 'boolean',
      )
    }
  } catch {
    // The game still works when browser storage is unavailable.
  }
  return []
}

function RoundBoard({ mode, round, refresh }: Readonly<{ mode: Mode; round: string; refresh: () => void }>) {
  const [guesses, setGuesses] = useState<Clue[]>(() => (mode === 'daily' ? readDaily(round) : []))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [newBest, setNewBest] = useState(false)
  const pending = useRef(false)
  const answer = guesses.find((clue) => clue.solved)

  async function guess(code: string) {
    if (pending.current || answer) return
    pending.current = true
    setBusy(true)
    setError('')
    try {
      const { data } = await api.post<Clue>(`${PATH}/${mode}/guess`, { code, round })
      const next = [...guesses, data]
      setGuesses(next)
      if (mode === 'daily') {
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify({ day: round, guesses: next }))
        } catch {
          // Saving is optional.
        }
      }
      if (data.solved) {
        setNewBest(submitScore(GAME, mode, next.length))
        if (mode === 'daily') saveDaily(GAME, round, { won: true, score: next.length })
      }
    } catch (reason) {
      setError(errorMessage(reason))
    } finally {
      pending.current = false
      setBusy(false)
    }
  }

  return (
    <div className="bhBoard">
      <CountryMap guesses={guesses} target={answer?.code} />
      <div className="bhSide">
        {answer ? (
          <SoloResult
            title={countryName(answer.code)}
            newBest={newBest}
            onAgain={mode === 'practice' ? refresh : undefined}
            againLabel="New country"
          >
            <p>Found in {guessCount(guesses.length)}.</p>
          </SoloResult>
        ) : (
          <GuessForm guesses={guesses} disabled={busy} onGuess={guess} />
        )}
        {error && (
          <div role="alert" className="bhError">
            {error}{' '}
            <button type="button" onClick={refresh}>
              {mode === 'daily' ? 'Reload daily' : 'New country'}
            </button>
          </div>
        )}
        <ClueList guesses={guesses} />
      </div>
    </div>
  )
}

export default function SoloBorderHunt() {
  const [mode, setMode] = useState<Mode>('daily')
  const daily = useApiQuery<Round>(`${PATH}/daily`, { enabled: mode === 'daily', refetchInterval: 60_000 })
  const [practice, setPractice] = useState<Round>()
  const [starting, setStarting] = useState(false)
  const [error, setError] = useState('')

  async function startPractice() {
    setStarting(true)
    setError('')
    try {
      setPractice((await api.post<Round>(`${PATH}/practice`)).data)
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

  return (
    <SoloShell
      game={GAME}
      title="Border Hunt"
      sub="Guess the mystery country. Each guess shows how far its border is from the answer."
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
      <div hidden={mode !== 'daily'}>
        {mode === 'daily' || daily.data ? (
          daily.data ? (
            <RoundBoard
              key={daily.data.round}
              mode="daily"
              round={daily.data.round}
              refresh={() => void daily.refetch()}
            />
          ) : daily.isError ? (
            <p role="alert">
              Could not load the daily puzzle. <button onClick={() => void daily.refetch()}>Retry</button>
            </p>
          ) : (
            <p role="status">Loading daily puzzle…</p>
          )
        ) : null}
      </div>
      <div hidden={mode !== 'practice'}>
        {starting && <p role="status">Starting practice…</p>}
        {error && (
          <p role="alert">
            {error} <button onClick={() => void startPractice()}>Retry</button>
          </p>
        )}
        {practice && !starting && (
          <RoundBoard
            key={practice.round}
            mode="practice"
            round={practice.round}
            refresh={() => void startPractice()}
          />
        )}
      </div>
    </SoloShell>
  )
}
