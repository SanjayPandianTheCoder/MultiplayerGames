import { useState } from 'react'
import { Link } from 'react-router-dom'
import { PageHeading } from '../../components/common/PageHeading'
import { paths } from '../../config/routes'
import { GuessLog } from './components/GuessLog'
import { cleanCode, CODE_LENGTH, isValidCode, type Guess } from './types'

function newSecret() {
  return String(1000 + Math.floor(Math.random() * 9000))
}

export default function Codebreaker() {
  const [secret, setSecret] = useState(newSecret)
  const [guesses, setGuesses] = useState<Guess[]>([])
  const [code, setCode] = useState('')
  const solved = guesses.at(-1)?.correct === CODE_LENGTH
  function nextRound() {
    setSecret(newSecret())
    setGuesses([])
    setCode('')
  }
  return (
    <>
      <PageHeading
        label="Solo Number Guessing"
        title="Codebreaker"
        sub="Guess the four-digit number. Each clue counts digits in the correct position. Digits can repeat."
      />
      <section className="panel">
        {solved ? (
          <div role="status">
            <h2>You cracked {secret}</h2>
            <p>
              Solved in {guesses.length} {guesses.length === 1 ? 'guess' : 'guesses'}.
            </p>
            <button className="primary" onClick={nextRound}>
              New number
            </button>
          </div>
        ) : (
          <form
            className="codePad ready"
            onSubmit={(event) => {
              event.preventDefault()
              if (!isValidCode(code)) return
              const correct = [...code].filter((digit, index) => digit === secret[index]).length
              setGuesses([...guesses, { seat: 0, number: Number(code), correct }])
              setCode('')
            }}
          >
            <label className="codeField">
              Your guess
              <input
                inputMode="numeric"
                autoComplete="off"
                maxLength={CODE_LENGTH}
                placeholder="1000–9999"
                value={code}
                onChange={(event) => setCode(cleanCode(event.target.value))}
              />
            </label>
            <button className="primary" disabled={!isValidCode(code)}>
              Guess
            </button>
          </form>
        )}
        <GuessLog
          title="Your guesses"
          guesses={guesses}
          guesser="You"
          empty="Enter your first guess above."
        />
      </section>
      <Link to={paths.game('number-guessing')}>Back to Number Guessing</Link>
    </>
  )
}
