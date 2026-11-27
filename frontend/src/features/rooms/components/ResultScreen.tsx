import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Bot, Clock3, Home, ListOrdered, Radio, RotateCcw, Sparkles, Trophy } from 'lucide-react'
import { Avatar } from '../../../components/common/Avatar'
import { ROUTES, paths } from '../../../config/routes'
import { useReducedMotion } from '../../../hooks/useReducedMotion'
import { playSound } from '../../../services/sound'
import type { Outcome, Result, Room } from '../../../types'
import { formatDuration, outcomeFor, resultDurationSeconds } from '../../../utils/format'

export type RematchState = 'request' | 'accept' | 'waiting' | 'unavailable'

/** Rematch button state derived from the completed room's ready flags (a ready flag = rematch requested). */
export function rematchState(room: Room, me: string): RematchState {
  if (room.status !== 'Completed') return 'unavailable'
  const mine = room.players.find((player) => player.id === me)
  if (!mine) return 'unavailable'
  if (mine.ready) return 'waiting'
  if (room.players.some((player) => player.ready)) return 'accept'
  return 'request'
}

const REMATCH_LABEL: Record<RematchState, string> = {
  request: 'Request rematch',
  accept: 'Accept rematch',
  waiting: 'Waiting for rematch',
  unavailable: 'Rematch unavailable',
}

const OUTCOME_TITLE: Record<Outcome, string> = {
  'Completed together': 'Ladder completed together!',
  Unfinished: 'Ladder unfinished',
  Victory: 'Victory!',
  Defeat: 'Defeat',
  Draw: 'Draw',
  Cancelled: 'Match cancelled',
}

interface ResultScreenProps {
  result: Result
  room: Room
  me: string
  onRequestRematch: () => unknown
  onAcceptRematch: () => unknown
  onPlayAgain: () => unknown
}

function ScoreTable({ result }: Readonly<{ result: Result }>) {
  return (
    <ol className="finalScores">
      {result.players.map((player, index) => (
        <li key={player.id} className={result.winners.includes(player.id) ? 'winner' : ''}>
          <Avatar name={player.name} avatar={player.avatar} size="sm" />
          <b>{player.name}</b>
          {result.winners.includes(player.id) && <Trophy size={15} aria-label="Winner" />}
          <strong>{result.scores[index] ?? 0}</strong>
        </li>
      ))}
    </ol>
  )
}

export function ResultScreen(props: Readonly<ResultScreenProps>) {
  const { result, room, me, onRequestRematch, onAcceptRematch, onPlayAgain } = props
  const still = useReducedMotion()
  const outcome = outcomeFor(result, me)
  const rematch = rematchState(room, me)
  const xp = result.xp?.[me]
  // Matches with computer players are unranked practice, so the server awards no XP or stats.
  const practice = result.players.some((player) => player.bot)
  const winners = result.players.filter((player) => result.winners.includes(player.id)).map((p) => p.name)

  useEffect(() => {
    if (outcome === 'Completed together' || outcome === 'Unfinished') return
    playSound(outcome === 'Victory' ? 'win' : 'lose')
  }, [outcome])

  return (
    <motion.section
      className={`panel resultScreen ${outcome.toLowerCase()}`}
      aria-label="Match result"
      initial={still ? false : { opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
    >
      <div className="eyebrow">MATCH COMPLETE</div>
      <h2 className="outcome">{OUTCOME_TITLE[outcome]}</h2>
      {winners.length > 0 && (
        <p>
          Winner{winners.length > 1 ? 's' : ''}: {winners.join(', ')}
        </p>
      )}
      {result.game === 'word-ladder' ? (
        result.scores[0] > 0 && <p>{result.scores[0]} moves together</p>
      ) : (
        <ScoreTable result={result} />
      )}
      <div className="resultMeta">
        <span>
          <Clock3 size={15} aria-hidden /> {formatDuration(resultDurationSeconds(result))}
        </span>
        {xp !== undefined && (
          <span>
            <Sparkles size={15} aria-hidden /> +{xp} XP
          </span>
        )}
        {practice && (
          <span>
            <Bot size={15} aria-hidden /> Practice vs bots · no XP
          </span>
        )}
        <span>{result.reason}</span>
      </div>
      <div className="actions">
        {rematch === 'accept' && (
          <button type="button" className="primary" onClick={onAcceptRematch}>
            <RotateCcw aria-hidden />
            {REMATCH_LABEL.accept}
          </button>
        )}
        {rematch !== 'accept' && (
          <button
            type="button"
            className="primary"
            disabled={rematch !== 'request'}
            onClick={onRequestRematch}
          >
            <RotateCcw aria-hidden />
            {REMATCH_LABEL[rematch]}
          </button>
        )}
        <button type="button" onClick={onPlayAgain}>
          <Radio aria-hidden />
          Play again
        </button>
        <Link className="button" to={ROUTES.lobby}>
          Return to lobby
        </Link>
        <Link className="button" to={ROUTES.home}>
          <Home aria-hidden size={16} />
          Return home
        </Link>
        <Link className="button ghost" to={paths.match(result.id)}>
          <ListOrdered aria-hidden size={16} />
          View match details
        </Link>
      </div>
    </motion.section>
  )
}
