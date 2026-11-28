import { useState, type FormEvent } from 'react'
import { Plus } from 'lucide-react'
import {
  START,
  TARGET,
  VIEW_HEIGHT,
  VIEW_WIDTH,
  band,
  layout,
  neighbours,
  normalizeWord,
  wordProblem,
  type BridgeBoard,
} from './types'
import './word-bridge.css'

/** The board as a graph (start left, target right) plus the same information as a list for screen readers. */
export function BridgeGraph({
  board,
  label = 'Your bridge',
}: Readonly<{ board: BridgeBoard; label?: string }>) {
  const places = layout(board)
  // Crop to the rows in use so small boards don't leave empty bands above and below.
  const ys = places.map((p) => p.y)
  const top = Math.max(0, Math.min(Math.min(...ys) - 28, VIEW_HEIGHT / 2 - MIN_HALF_HEIGHT))
  const bottom = Math.min(VIEW_HEIGHT, Math.max(Math.max(...ys) + 28, VIEW_HEIGHT / 2 + MIN_HALF_HEIGHT))
  const reached = new Set(board.reached)
  const onPath = new Set(board.path.slice(1).map((node, i) => edgeKey(board.path[i], node)))

  return (
    <figure className="wbGraph">
      <svg viewBox={`0 ${top} ${VIEW_WIDTH} ${bottom - top}`} aria-hidden focusable="false">
        {board.edges.map(([a, b]) => (
          <line
            key={edgeKey(a, b)}
            className={onPath.has(edgeKey(a, b)) ? 'wbEdge path' : 'wbEdge'}
            x1={places[a].x}
            y1={places[a].y}
            x2={places[b].x}
            y2={places[b].y}
          />
        ))}
        {board.nodes.map((node, index) => {
          const place = places[index]
          const classes = ['wbNode', band(index, node.position)]
          if (!reached.has(index) && index !== TARGET) classes.push('floating')
          if (board.path.includes(index)) classes.push('onPath')
          return (
            <g key={node.word} className={classes.join(' ')} transform={`translate(${place.x} ${place.y})`}>
              <rect x={-place.width / 2} y={-16} width={place.width} height={32} rx={16} />
              <text textAnchor="middle" dy="0.35em">
                {node.word}
              </text>
            </g>
          )
        })}
      </svg>
      <figcaption className="srOnly">
        {label}: {board.connected ? 'connected' : 'not connected yet'}.
        <ul>
          {board.nodes.map((node, index) => {
            const links = neighbours(board, index).map((n) => board.nodes[n].word)
            let role = ''
            if (index === START) role = ' (start)'
            else if (index === TARGET) role = ' (target)'
            else if (!reached.has(index)) role = ' (not joined to the start yet)'
            return (
              <li key={node.word}>
                {node.word}
                {role}: {links.length > 0 ? `links to ${links.join(', ')}` : 'no links'}
              </li>
            )
          })}
        </ul>
      </figcaption>
    </figure>
  )
}

const MIN_HALF_HEIGHT = 70

function edgeKey(a: number, b: number): string {
  return a < b ? `${a}-${b}` : `${b}-${a}`
}

/** Word entry with the checks the client can make before asking the server. */
export function BridgeForm({
  board,
  maxWords,
  enabled,
  busy,
  onAdd,
}: Readonly<{
  board: BridgeBoard
  maxWords: number
  enabled: boolean
  busy: boolean
  onAdd: (word: string) => void
}>) {
  const [text, setText] = useState('')
  const [problem, setProblem] = useState('')

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!enabled || busy) return
    const word = normalizeWord(text)
    const reason = wordProblem(word, board, maxWords)
    if (reason || !word) {
      setProblem(reason ?? '')
      return
    }
    setProblem('')
    setText('')
    onAdd(word)
  }

  return (
    <form className="wbForm" onSubmit={submit}>
      <label className="srOnly" htmlFor="word-bridge-input">
        Add a word
      </label>
      <input
        id="word-bridge-input"
        type="text"
        placeholder="Add a word related to one on the board"
        maxLength={30}
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        autoFocus
        value={text}
        disabled={!enabled}
        aria-describedby={problem ? 'word-bridge-problem' : undefined}
        onChange={(event) => {
          setText(event.target.value)
          setProblem('')
        }}
      />
      <button type="submit" className="primary" disabled={!enabled || busy || !text.trim()}>
        <Plus size={16} aria-hidden /> Add
      </button>
      {problem && (
        <p id="word-bridge-problem" className="wbProblem" role="alert">
          {problem}
        </p>
      )}
    </form>
  )
}

/** "start → a → b → target" as a compact chain. */
export function Chain({ words, label }: Readonly<{ words: string[]; label: string }>) {
  return (
    <ol className="wbChain" aria-label={label}>
      {words.map((word, i) => (
        <li key={`${word}-${i}`}>{word}</li>
      ))}
    </ol>
  )
}
