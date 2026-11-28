import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Check, Heart, HeartCrack, Hourglass, Search, Send, Shuffle, Skull } from 'lucide-react'
import { TimerPill } from '../../components/common/TimerPill'
import { PlayerCard } from '../shared/PlayerCard'
import { RoundBanner } from '../shared/RoundBanner'
import type { GameScreenProps } from '../types'
import { ALPHABET, MAX_LENGTH, covered, normalizeWord, tiles, wordProblem, type LastWordView } from './types'
import './last-word.css'

function Lives({ lives, max }: Readonly<{ lives: number; max: number }>) {
  return (
    <span className="lwLives" aria-label={`${lives} of ${max} lives`}>
      {Array.from({ length: max }, (_, i) => (
        <Heart key={i} size={14} aria-hidden className={i < lives ? 'lwHeart full' : 'lwHeart lost'} />
      ))}
    </span>
  )
}

function status(game: LastWordView, seat: number): { icon: ReactNode; text: string } {
  if (!game.alive[seat]) return { icon: <Skull size={12} aria-hidden />, text: 'Out' }
  if (game.phase === 'pick') {
    return game.picked[seat]
      ? { icon: <Check size={12} aria-hidden />, text: 'Picked' }
      : { icon: <Hourglass size={12} aria-hidden />, text: 'Choosing' }
  }
  if (game.phase === 'find') {
    return game.answered[seat]
      ? { icon: <Check size={12} aria-hidden />, text: 'Found a word' }
      : { icon: <Search size={12} aria-hidden />, text: 'Searching' }
  }
  if (game.lostLife[seat]) return { icon: <HeartCrack size={12} aria-hidden />, text: 'Lost a life' }
  return { icon: <Check size={12} aria-hidden />, text: 'Safe' }
}

function LetterPicker({ enabled, onPick }: Readonly<{ enabled: boolean; onPick: (letter: string) => void }>) {
  // Typing a letter on a physical keyboard picks it too.
  useEffect(() => {
    if (!enabled) return undefined
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return
      // The target can be the window itself, which has no closest().
      if (event.target instanceof Element && event.target.closest('input, textarea, select')) return
      if (!/^[a-z]$/i.test(event.key)) return
      event.preventDefault()
      onPick(event.key.toLowerCase())
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [enabled, onPick])

  return (
    <fieldset className="lwKeys" aria-label="Pick a letter">
      {[...ALPHABET].map((letter) => (
        <button key={letter} type="button" disabled={!enabled} onClick={() => onPick(letter.toLowerCase())}>
          {letter}
        </button>
      ))}
    </fieldset>
  )
}

function WordForm({
  letters,
  enabled,
  busy,
  onWord,
}: Readonly<{ letters: string[]; enabled: boolean; busy: boolean; onWord: (word: string) => void }>) {
  const [text, setText] = useState('')
  const [problem, setProblem] = useState('')
  const lit = covered(text, letters)

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!enabled || busy) return
    const reason = wordProblem(text, letters)
    const word = normalizeWord(text)
    if (reason || !word) {
      setProblem(reason ?? '')
      return
    }
    setProblem('')
    setText('')
    onWord(word)
  }

  return (
    <>
      <LetterTiles letters={letters} lit={lit} />
      <form className="lwForm" onSubmit={submit}>
        <label className="srOnly" htmlFor="last-word-input">
          Your word
        </label>
        <input
          id="last-word-input"
          type="text"
          placeholder="A word with every letter"
          maxLength={MAX_LENGTH + 5}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          autoFocus
          value={text}
          disabled={!enabled}
          aria-describedby={problem ? 'last-word-problem' : undefined}
          onChange={(event) => {
            setText(event.target.value)
            setProblem('')
          }}
        />
        <button type="submit" className="primary" disabled={!enabled || busy || !text.trim()}>
          <Send size={16} aria-hidden /> Submit
        </button>
        {problem && (
          <p id="last-word-problem" className="lwProblem" role="alert">
            {problem}
          </p>
        )}
      </form>
    </>
  )
}

function LetterTiles({ letters, lit }: Readonly<{ letters: string[]; lit?: boolean[] }>) {
  return (
    <ol className="lwTiles" aria-label="Letters this round">
      {tiles(letters).map((tile, i) => (
        <li key={`${tile.seat}-${tile.letter}`} className={lit?.[i] ? 'lit' : undefined}>
          {tile.letter.toUpperCase()}
        </li>
      ))}
    </ol>
  )
}

export default function LastWordScreen(props: Readonly<GameScreenProps>) {
  const { view, seats, secondsLeft, readOnly, busy, send } = props
  const game = view.board as LastWordView
  const name = (seat: number) => seats[seat]?.name ?? 'Player'
  const me = view.seat
  const alive = !!game.alive[me] && !view.eliminated.includes(me)
  const canAct = alive && !readOnly && secondsLeft > 0

  let title = 'Pick a letter'
  if (game.phase === 'pick' && game.myLetter) title = 'Waiting for the others to pick'
  if (game.phase === 'find')
    title = game.myWord ? 'Found one! Waiting for the others' : 'Find a word with every letter'
  if (game.phase === 'reveal') title = game.lostLife[me] ? 'You lost a life' : 'Round over'
  if (!alive && game.phase !== 'reveal') title = 'You’re out. Watch the others'

  return (
    <section className="lwGame" aria-label="Last Word Standing match">
      <RoundBanner text={`Round ${view.round}`} trigger={view.round} />
      <header className="lwHeader">
        <div>
          <p className="lwRound">Round {view.round}</p>
          <h2>{title}</h2>
        </div>
        {!readOnly && game.phase !== 'reveal' && <TimerPill seconds={secondsLeft} />}
      </header>

      <div className="lwPlayers" aria-label="Players">
        {seats.map((seat) => {
          const s = status(game, seat.seat)
          return (
            <PlayerCard
              key={seat.id}
              seat={seat}
              isMe={seat.seat === me}
              active={game.phase === 'find' && !!game.answered[seat.seat]}
              compact
              score={<Lives lives={game.lives[seat.seat] ?? 0} max={game.maxLives} />}
              badge={
                <small className={`lwStatus ${game.lostLife[seat.seat] ? 'hurt' : ''}`}>
                  {s.icon} {s.text}
                </small>
              }
            />
          )
        })}
      </div>

      {game.phase === 'pick' &&
        (game.myLetter ? (
          <p className="lwNote" role="status">
            You picked <b className="lwChip">{game.myLetter.toUpperCase()}</b>. The letters appear when
            everyone has picked.
          </p>
        ) : (
          alive && (
            <LetterPicker
              enabled={canAct && !busy}
              onPick={(letter) => send({ kind: 'letter', text: letter })}
            />
          )
        ))}

      {game.phase !== 'pick' && game.swaps.length > 0 && (
        <p className="lwNote">
          <Shuffle size={15} aria-hidden />{' '}
          {game.swaps
            .map((swap) => `${name(swap.seat)}'s ${swap.from.toUpperCase()} became ${swap.to.toUpperCase()}`)
            .join('; ')}{' '}
          (too few common words otherwise).
        </p>
      )}

      {game.phase === 'find' &&
        (alive && !game.myWord ? (
          <WordForm
            letters={game.letters}
            enabled={canAct}
            busy={busy}
            onWord={(word) => send({ kind: 'word', text: word })}
          />
        ) : (
          <>
            <LetterTiles letters={game.letters} />
            {game.myWord && (
              <p className="lwNote" role="status">
                Your word: <b>{game.myWord.toUpperCase()}</b>. Don’t worry about the others: the last one to
                find a word loses a life.
              </p>
            )}
          </>
        ))}

      {game.phase === 'reveal' && (
        <section className="lwReveal" aria-label="Round results">
          <LetterTiles letters={game.letters} />
          <table className="lwResults">
            <caption className="srOnly">Words this round</caption>
            <thead>
              <tr>
                <th scope="col">Player</th>
                <th scope="col">Word</th>
                <th scope="col">Result</th>
              </tr>
            </thead>
            <tbody>
              {seats
                .filter((seat) => game.letters[seat.seat]?.length === 1 || game.words[seat.seat])
                .map((seat) => (
                  <tr key={seat.id}>
                    <td>{name(seat.seat)}</td>
                    <td>{game.words[seat.seat]?.toUpperCase() ?? <span className="muted">No word</span>}</td>
                    <td className={game.lostLife[seat.seat] ? 'lwHurt' : undefined}>
                      {game.lostLife[seat.seat] ? (
                        <>
                          <HeartCrack size={14} aria-hidden /> −1 life
                        </>
                      ) : (
                        'Safe'
                      )}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
          {game.examples.length > 0 && (
            <p className="muted lwExamples">
              Other words that worked: {game.examples.map((w) => w.toUpperCase()).join(', ')}
            </p>
          )}
        </section>
      )}
    </section>
  )
}
