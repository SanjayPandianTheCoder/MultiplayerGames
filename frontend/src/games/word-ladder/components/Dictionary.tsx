import { BookOpen } from 'lucide-react'
import type { WordLadderModel } from '../hooks/useWordLadder'

function DictionaryWords({ model }: Readonly<{ model: WordLadderModel }>) {
  return (
    <ul className="dictionary">
      {model.words.map((word) => {
        const reachable = !model.finished && model.reachable.has(word)
        const used = model.chain.includes(word)
        const classes = [
          'chip',
          reachable ? 'reachable' : '',
          used ? 'used' : '',
          word === model.target ? 'goal' : '',
        ]
        return (
          <li key={word}>
            <button
              type="button"
              className={classes.join(' ').trim()}
              disabled={!model.canType || !reachable}
              aria-label={reachable ? `Use ${word}` : word}
              onClick={() => model.setWord(word)}
            >
              {word}
            </button>
          </li>
        )
      })}
    </ul>
  )
}

/**
 * Every word the puzzle accepts. Words one letter away from the current rung are highlighted and can be
 * tapped to fill the input.
 */
export function Dictionary({
  model,
  collapsible = false,
}: Readonly<{ model: WordLadderModel; collapsible?: boolean }>) {
  const summary = (
    <>
      <BookOpen size={16} aria-hidden /> Puzzle dictionary
      {!model.finished && <small className="muted"> · {model.reachable.size} one letter away</small>}
    </>
  )
  if (collapsible) {
    return (
      <details className="panel dictionaryPanel">
        <summary>{summary}</summary>
        <DictionaryWords model={model} />
      </details>
    )
  }
  return (
    <section className="panel dictionaryPanel" aria-label="Puzzle dictionary">
      <h3>{summary}</h3>
      <DictionaryWords model={model} />
    </section>
  )
}
