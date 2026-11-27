import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useApiQuery } from '../../api/hooks'
import { PageHeading } from '../../components/common/PageHeading'
import { QueryState } from '../../components/common/States'
import { paths } from '../../config/routes'
import { Dictionary } from './components/Dictionary'
import { LadderTrack } from './components/LadderTrack'
import { WordInput } from './components/WordInput'
import { useLadderInput } from './hooks/useWordLadder'
import { LADDER_MOVES } from './types'

interface DailyPuzzle {
  date: string
  start: string
  target: string
  minimum: number
  words: string[]
}

export function DailyBoard({ puzzle }: Readonly<{ puzzle: DailyPuzzle }>) {
  const [chain, setChain] = useState([puzzle.start])
  const finished = chain.at(-1) === puzzle.target
  const model = useLadderInput({ ...puzzle, chain }, !finished, '', finished, false, (move) => {
    if (move.kind === LADDER_MOVES.undo) setChain(chain.slice(0, -1))
    else if (move.text) setChain([...chain, move.text])
  })
  return (
    <>
      <PageHeading
        label="Daily Word Ladder"
        title={puzzle.start.toUpperCase() + ' → ' + puzzle.target.toUpperCase()}
        sub={'Change one letter at a time to reach the target. Daily puzzle for ' + puzzle.date + ' UTC.'}
      />
      <section className="panel ladderMain">
        <LadderTrack model={model} />
        <WordInput model={model} readOnly={finished} />
        {finished && (
          <div role="status">
            <h2>Ladder complete</h2>
            <p>
              You used {model.moves} moves. The shortest route takes {puzzle.minimum}.
            </p>
            <button onClick={() => setChain([puzzle.start])}>Replay puzzle</button>
          </div>
        )}
      </section>
      <Dictionary model={model} collapsible />
      <Link to={paths.game('word-ladder')}>Back to Word Ladder</Link>
    </>
  )
}

export default function SoloWordLadder() {
  const query = useApiQuery<DailyPuzzle>('/games/word-ladder/daily')
  if (query.data) return <DailyBoard key={query.data.date} puzzle={query.data} />
  return (
    <QueryState
      isLoading={query.isLoading}
      isError={query.isError}
      onRetry={() => query.refetch()}
      errorMessage="The daily ladder could not be loaded."
    />
  )
}
