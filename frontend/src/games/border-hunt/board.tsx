import { useId, useMemo, useState, type FormEvent } from 'react'
import { GlobeMap } from './Globe'
import world from './world.json'
import './border-hunt.css'

export interface Clue {
  code: string
  distanceKm: number
  solved: boolean
  sharesBorder: boolean
}

export const countries = [...world.countries].sort((a, b) => a.name.localeCompare(b.name))
const names = new Map(countries.map(({ code, name }) => [code, name]))
const normalize = (text: string) =>
  text
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/[’']/g, '')
const countrySearch = new Map(
  countries.flatMap(({ code, name, aliases }) =>
    [name, ...aliases].map((text) => [normalize(text), code] as const),
  ),
)

export const countryName = (code: string) => names.get(code) ?? code
export const findCountryCode = (name: string) => countrySearch.get(normalize(name))
export const guessCount = (count: number) => `${count} ${count === 1 ? 'guess' : 'guesses'}`

function color(clue?: Clue) {
  if (!clue) return '#334556'
  if (clue.solved) return '#93e5ac'
  if (clue.sharesBorder) return '#fc6168'
  if (clue.distanceKm < 500) return '#ff9760'
  if (clue.distanceKm < 1500) return '#ffc276'
  if (clue.distanceKm < 3500) return '#e5d599'
  return '#8baac0'
}

export function clueLabel(clue: Clue) {
  if (clue.solved) return 'Found'
  if (clue.sharesBorder) return 'Shared border · 0 km'
  return `${clue.distanceKm.toLocaleString()} km`
}

export function GuessForm({
  guesses,
  disabled,
  onGuess,
}: Readonly<{
  guesses: Clue[]
  disabled: boolean
  onGuess: (code: string) => void
}>) {
  const id = useId()
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const used = new Set(guesses.map(({ code }) => code))

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (disabled) return
    const code = findCountryCode(text)
    if (!code || used.has(code)) {
      setError(code ? 'You already guessed that country.' : 'Choose a country from the list.')
      return
    }
    setText('')
    setError('')
    onGuess(code)
  }

  return (
    <form className="bhForm" onSubmit={submit}>
      <label htmlFor={id}>Country</label>
      <div className="bhInputRow">
        <input
          id={id}
          list={`${id}-countries`}
          type="text"
          value={text}
          maxLength={80}
          autoComplete="off"
          spellCheck={false}
          placeholder="Search countries"
          aria-invalid={Boolean(error)}
          disabled={disabled}
          onChange={(event) => {
            setText(event.target.value)
            setError('')
          }}
        />
        <datalist id={`${id}-countries`}>
          {countries
            .filter(({ code }) => !used.has(code))
            .map(({ code, name }) => (
              <option key={code} value={name} />
            ))}
        </datalist>
        <button className="primary" disabled={disabled || !text.trim()}>
          Guess
        </button>
      </div>
      {error && (
        <p className="bhError" role="alert">
          {error}
        </p>
      )}
    </form>
  )
}

export function CountryMap({ guesses, target }: Readonly<{ guesses: Clue[]; target?: string | null }>) {
  const colors = useMemo(() => {
    const highlights = new Map(guesses.map((clue) => [clue.code, color(clue)]))
    if (target) highlights.set(target, '#93e5ac')
    return highlights
  }, [guesses, target])

  return (
    <GlobeMap
      colors={colors}
      focusCode={target ?? guesses.at(-1)?.code}
      label="3D globe highlighting guessed countries"
    >
      <span>
        <i style={{ background: '#8baac0' }} />
        Farther
      </span>
      <span>
        <i style={{ background: '#ffc276' }} />
        Closer
      </span>
      <span>
        <i style={{ background: '#fc6168' }} />
        Border
      </span>
      <span>
        <i style={{ background: '#93e5ac' }} />
        Answer
      </span>
    </GlobeMap>
  )
}

export function ClueList({ guesses }: Readonly<{ guesses: Clue[] }>) {
  const sorted = [...guesses].sort(
    (a, b) => Number(b.solved) - Number(a.solved) || a.distanceKm - b.distanceKm,
  )
  const last = guesses.at(-1)
  return (
    <section className="bhClues" aria-label="Your guesses">
      <h2>{guessCount(guesses.length)}</h2>
      <p role="status" className="bhLast">
        {last ? (
          <>
            Latest · {countryName(last.code)} · {clueLabel(last)}
          </>
        ) : (
          'Make a guess to get your first distance clue.'
        )}
      </p>
      {sorted.length > 0 && (
        <ol aria-label="Guesses, closest first">
          {sorted.map((clue) => (
            <li key={clue.code}>
              <span>
                <i style={{ background: color(clue) }} />
                {countryName(clue.code)}
              </span>
              <strong>{clueLabel(clue)}</strong>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}
