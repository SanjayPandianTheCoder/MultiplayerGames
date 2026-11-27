import { BINGO_NUMBERS } from '../types'

interface CalledNumbersProps {
  order: number[]
  variant: 'panel' | 'strip'
}

/** Called-number history: a side panel on desktop, a compact horizontal strip on mobile. */
export function CalledNumbers({ order, variant }: Readonly<CalledNumbersProps>) {
  const latestFirst = [...order].reverse()
  return (
    <section className={`calledNumbers ${variant}`} aria-label="Called numbers">
      <h3>
        Called numbers{' '}
        <small className="muted">
          {order.length}/{BINGO_NUMBERS}
        </small>
      </h3>
      {latestFirst.length === 0 && <p className="muted small">None yet</p>}
      <ol>
        {latestFirst.map((value, index) => (
          <li key={value} className={index === 0 ? 'latest' : ''}>
            {value}
          </li>
        ))}
      </ol>
    </section>
  )
}
