import { TimerPill } from '../../components/common/TimerPill'
import type { GameScreenProps } from '../types'
import { ClueList, CountryMap, GuessForm, clueLabel, countryName, guessCount, type Clue } from './board'

interface RaceBoard {
  guesses: Clue[]
  solved: boolean
  target?: string | null
  players: { count: number; solved: boolean; guesses?: Clue[] | null }[]
}

export default function BorderHuntScreen({
  view,
  seats,
  secondsLeft,
  busy,
  readOnly,
  send,
}: Readonly<GameScreenProps>) {
  const board = view.board as RaceBoard | null
  if (!board) return null
  const found = board.guesses.find((clue) => clue.solved)
  return (
    <div className="bhBoard">
      <CountryMap guesses={board.guesses} target={board.target} />
      <div className="bhSide">
        {!readOnly && !board.target && <TimerPill seconds={secondsLeft} />}
        {board.target ? (
          <p className="bhLast">
            Mystery country <strong>{countryName(board.target)}</strong>
          </p>
        ) : found ? (
          <p role="status">
            You found {countryName(found.code)} in {guessCount(board.guesses.length)}.
          </p>
        ) : (
          <GuessForm
            guesses={board.guesses}
            disabled={busy || readOnly || secondsLeft <= 0 || view.eliminated.includes(view.seat)}
            onGuess={(code) => send({ kind: 'guess', text: code })}
          />
        )}
        <ClueList guesses={board.guesses} />
        <section className="bhClues" aria-label="Race progress">
          <h2>Players</h2>
          <ul>
            {board.players.map((player, index) => {
              const seat = seats.find((entry) => entry.seat === index)
              const progress = player.solved
                ? `Found · ${guessCount(player.count)}`
                : guessCount(player.count)
              return (
                <li key={view.players[index]}>
                  <span>{seat?.name ?? `Player ${index + 1}`}</span>
                  <strong>{seat?.eliminated ? 'Left' : progress}</strong>
                  {player.guesses && player.guesses.length > 0 && (
                    <details className="bhDetails">
                      <summary>View guesses</summary>
                      <ol>
                        {player.guesses.map((clue) => (
                          <li key={clue.code}>
                            {countryName(clue.code)} · {clueLabel(clue)}
                          </li>
                        ))}
                      </ol>
                    </details>
                  )}
                </li>
              )
            })}
          </ul>
        </section>
      </div>
    </div>
  )
}
