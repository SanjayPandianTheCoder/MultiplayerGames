import { useState, type CSSProperties, type FormEvent } from 'react'
import { Rocket, Send } from 'lucide-react'
import {
  MAX_ANSWER_LENGTH,
  MILESTONES,
  altitudeKm,
  climb,
  formatKm,
  milestoneFraction,
  passed,
  percent,
  tierKey,
  type OrbitShare,
} from './types'
import './rare-orbit.css'

/**
 * The climb so far: a vertical sky-to-space track on wide screens, a horizontal strip on narrow ones. Milestones
 * sit at their real (log-scale) distances.
 */
export function AltitudeTrack({ points, maxPoints }: Readonly<{ points: number; maxPoints: number }>) {
  const fraction = climb(points, maxPoints)
  const reached = passed(fraction)
  const label = `Altitude ${formatKm(altitudeKm(fraction))}${reached ? `, past ${reached.name}` : ''}`
  return (
    <figure className="roTrack" aria-label={label}>
      <div className="roSky" aria-hidden>
        {MILESTONES.map((m) => (
          <span
            key={m.name}
            className={milestoneFraction(m.km) <= fraction ? 'roMilestone passed' : 'roMilestone'}
            style={{ '--at': milestoneFraction(m.km) } as CSSProperties}
          >
            <span>{m.name}</span>
          </span>
        ))}
        <span className="roRocket" style={{ '--at': fraction } as CSSProperties}>
          <Rocket size={22} />
        </span>
      </div>
      <figcaption>
        <b>{points}</b> pts · {formatKm(altitudeKm(fraction))}
      </figcaption>
    </figure>
  )
}

export function TierBadge({ tier, points }: Readonly<{ tier: string | null; points: number }>) {
  return (
    <span className={`roTier ${tierKey(tier)}`}>
      {tier ?? 'No points'}
      {tier && <b> +{points}</b>}
    </span>
  )
}

export function TopAnswers({
  top,
  label = 'Most common answers',
}: Readonly<{ top: OrbitShare[]; label?: string }>) {
  if (top.length === 0) return null
  return (
    <div className="roTop">
      <p className="muted">{label}</p>
      <ol>
        {top.map((item) => (
          <li key={item.answer}>
            {item.answer} <small>{percent(item.share)}</small>
          </li>
        ))}
      </ol>
    </div>
  )
}

/** One answer per prompt: trims, checks length and hands it over. */
export function AnswerForm({
  enabled,
  busy,
  onAnswer,
}: Readonly<{ enabled: boolean; busy: boolean; onAnswer: (text: string) => void }>) {
  const [text, setText] = useState('')

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const answer = text.trim()
    if (!enabled || busy || !answer) return
    setText('')
    onAnswer(answer.slice(0, MAX_ANSWER_LENGTH))
  }

  return (
    <form className="roForm" onSubmit={submit}>
      <label className="srOnly" htmlFor="rare-orbit-answer">
        Your answer
      </label>
      <input
        id="rare-orbit-answer"
        type="text"
        placeholder="One answer: rarer climbs higher"
        maxLength={MAX_ANSWER_LENGTH}
        autoComplete="off"
        spellCheck={false}
        autoFocus
        value={text}
        disabled={!enabled}
        onChange={(event) => setText(event.target.value)}
      />
      <button type="submit" className="primary" disabled={!enabled || busy || !text.trim()}>
        <Send size={16} aria-hidden /> Launch
      </button>
    </form>
  )
}
