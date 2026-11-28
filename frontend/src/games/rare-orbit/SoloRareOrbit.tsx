import { useEffect, useRef, useState } from 'react'
import { Copy, Play } from 'lucide-react'
import { api, errorMessage } from '../../api/client'
import { useApiQuery } from '../../api/hooks'
import { TimerPill } from '../../components/common/TimerPill'
import { useCountdown } from '../../hooks/useCountdown'
import { copyText } from '../../services/clipboard'
import { ModePicker, SoloResult, SoloShell } from '../solo/components'
import { saveDaily, submitScore } from '../solo/records'
import { AltitudeTrack, AnswerForm, TierBadge, TopAnswers } from './components'
import { percent, shareLine, tierKey, type OrbitResult, type OrbitRound } from './types'

const GAME = 'rare-orbit'
const PATH = `/games/${GAME}`
const STORAGE_KEY = 'gamearena.rare-orbit.daily'
const MODES = [
  { value: 'daily', label: 'Daily' },
  { value: 'practice', label: 'Practice' },
] as const
type Mode = (typeof MODES)[number]['value']

interface Answered {
  text: string
  result: OrbitResult
}

function readDaily(round: OrbitRound): Answered[] {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null')
    const ids = round.prompts.map((p) => p.id).join(',')
    if (saved?.day === round.date && saved.ids === ids && Array.isArray(saved.answers)) {
      return saved.answers.filter((a: Answered | null) => a && typeof a.text === 'string' && a.result)
    }
  } catch {
    // The game still works when browser storage is unavailable.
  }
  return []
}

function writeDaily(round: OrbitRound, answers: Answered[]) {
  try {
    const ids = round.prompts.map((p) => p.id).join(',')
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ day: round.date, ids, answers }))
  } catch {
    // Saving is optional.
  }
}

/** Plays one round of prompts: start (signed token + timer), answer or time out, see the result, next. */
export function RoundBoard({
  mode,
  round,
  refresh,
}: Readonly<{ mode: Mode; round: OrbitRound; refresh: () => void }>) {
  const [answers, setAnswers] = useState<Answered[]>(() => (mode === 'daily' ? readDaily(round) : []))
  const [token, setToken] = useState<string | null>(null)
  const [deadline, setDeadline] = useState<string>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [newBest, setNewBest] = useState(false)
  const pending = useRef(false)
  const secondsLeft = useCountdown(deadline, 0)

  const index = answers.length
  const finished = index >= round.prompts.length
  const prompt = round.prompts[Math.min(index, round.prompts.length - 1)]
  const total = answers.reduce((sum, a) => sum + a.result.points, 0)
  const last = answers.at(-1)
  const showingResult = !token && last && !finished
  const maxPoints = round.prompts.length * 100

  async function start() {
    if (pending.current || finished) return
    pending.current = true
    setBusy(true)
    setError('')
    try {
      const { data } = await api.post<{ token: string; seconds: number }>(`${PATH}/start`, {
        prompt: prompt.id,
        daily: mode === 'daily',
      })
      setToken(data.token)
      setDeadline(new Date(Date.now() + data.seconds * 1000).toISOString())
    } catch (reason) {
      setError(errorMessage(reason))
    } finally {
      pending.current = false
      setBusy(false)
    }
  }

  async function answer(text: string) {
    if (pending.current || !token) return
    pending.current = true
    setBusy(true)
    setError('')
    try {
      const { data } = await api.post<OrbitResult>(`${PATH}/answer`, { token, text })
      const next = [...answers, { text, result: data }]
      setAnswers(next)
      setToken(null)
      setDeadline(undefined)
      if (mode === 'daily') writeDaily(round, next)
      if (next.length === round.prompts.length) {
        const score = next.reduce((sum, a) => sum + a.result.points, 0)
        setNewBest(submitScore(GAME, mode, score))
        if (mode === 'daily' && round.date) saveDaily(GAME, round.date, { won: true, score })
      }
    } catch (reason) {
      setError(errorMessage(reason))
      setToken(null)
      setDeadline(undefined)
    } finally {
      pending.current = false
      setBusy(false)
    }
  }

  // Out of time: submit a blank answer, which scores nothing but still shows the reveal.
  useEffect(() => {
    if (token && deadline && secondsLeft === 0) void answer('')
    // Only react to the clock running out.
  }, [secondsLeft, token, deadline])

  return (
    <div className="roLayout">
      <AltitudeTrack points={total} maxPoints={maxPoints} />
      <div className="roMain">
        {finished ? (
          <SoloResult
            title="Round complete"
            newBest={newBest}
            onAgain={mode === 'practice' ? refresh : undefined}
            againLabel="New prompts"
          >
            <p>
              You climbed <b>{total}</b> points.
            </p>
            <pre className="roShare">
              {shareLine(
                round.date,
                answers.map((a) => a.result),
                total,
              )}
            </pre>
            <button
              type="button"
              onClick={() =>
                void copyText(
                  shareLine(
                    round.date,
                    answers.map((a) => a.result),
                    total,
                  ),
                  'Result copied',
                )
              }
            >
              <Copy size={15} aria-hidden /> Copy result
            </button>
            <ol className="roSummary">
              {answers.map((a, i) => (
                <li key={round.prompts[i].id}>
                  <span>{round.prompts[i].text}</span>
                  <span>
                    {a.result.valid ? (
                      <b>{a.result.answer}</b>
                    ) : (
                      <span className="muted">{a.text ? `“${a.text}”` : 'No answer'}</span>
                    )}{' '}
                    <TierBadge tier={a.result.tier} points={a.result.points} />
                  </span>
                </li>
              ))}
            </ol>
          </SoloResult>
        ) : (
          <>
            <header className="roHeader">
              <p className="roRound">
                Prompt {index + 1} of {round.prompts.length} · {prompt.category} · {prompt.answerCount}{' '}
                correct answers
              </p>
              {token && <TimerPill seconds={secondsLeft} />}
            </header>
            {token ? (
              <>
                <h2 className="roPrompt">{prompt.text}</h2>
                <AnswerForm enabled={secondsLeft > 0} busy={busy} onAnswer={(text) => void answer(text)} />
              </>
            ) : (
              <>
                {showingResult && last && (
                  <div
                    className={`roMine ${tierKey(last.result.valid ? last.result.tier : null)}`}
                    role="status"
                  >
                    {last.result.valid ? (
                      <p className="roMineLine">
                        <b>{last.result.answer}</b>
                        <span className="muted">{percent(last.result.share)} of players</span>
                        <TierBadge tier={last.result.tier} points={last.result.points} />
                      </p>
                    ) : (
                      <>{last.text ? `“${last.text}” isn’t one of the accepted answers.` : 'Out of time.'}</>
                    )}
                    <TopAnswers top={last.result.top} />
                  </div>
                )}
                <p className="muted">
                  {index === 0
                    ? `${round.seconds} seconds per prompt, one answer each. Correct answers score more the rarer they are.`
                    : 'The prompt appears when you start, and so does the timer.'}
                </p>
                <button
                  type="button"
                  className="primary roStart"
                  onClick={() => void start()}
                  disabled={busy}
                >
                  <Play size={16} aria-hidden /> {index === 0 ? 'Start the first prompt' : 'Next prompt'}
                </button>
              </>
            )}
          </>
        )}
        {error && (
          <p role="alert" className="roError">
            {error}
          </p>
        )}
      </div>
    </div>
  )
}

export default function SoloRareOrbit() {
  const [mode, setMode] = useState<Mode>('daily')
  const daily = useApiQuery<OrbitRound>(`${PATH}/daily`, { enabled: mode === 'daily' })
  const [practice, setPractice] = useState<OrbitRound>()
  const [run, setRun] = useState(0)
  const [starting, setStarting] = useState(false)
  const [error, setError] = useState('')

  async function startPractice() {
    setStarting(true)
    setError('')
    try {
      setPractice((await api.post<OrbitRound>(`${PATH}/practice`)).data)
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

  let dailyContent = <p role="status">Loading today’s prompts…</p>
  if (daily.data) {
    dailyContent = (
      <RoundBoard
        key={daily.data.date}
        mode="daily"
        round={daily.data}
        refresh={() => void daily.refetch()}
      />
    )
  } else if (daily.isError) {
    dailyContent = (
      <p role="alert">
        Could not load the daily prompts. <button onClick={() => void daily.refetch()}>Retry</button>
      </p>
    )
  }

  return (
    <SoloShell
      game={GAME}
      title="Rare Orbit"
      sub="Seven open prompts. Any correct answer counts, but the rarer it is, the higher you launch."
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
        {starting && <p role="status">Picking prompts…</p>}
        {error && (
          <p role="alert">
            {error} <button onClick={() => void startPractice()}>Retry</button>
          </p>
        )}
        {practice && !starting && (
          <RoundBoard key={run} mode="practice" round={practice} refresh={() => void startPractice()} />
        )}
      </div>
    </SoloShell>
  )
}
