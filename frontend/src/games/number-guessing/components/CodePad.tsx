import { useState } from 'react'
import { Delete, Eye, EyeOff, Lock, Send } from 'lucide-react'
import { CODE_LENGTH } from '../types'
import type { NumberGuessingModel } from '../hooks/useNumberGuessing'

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9']

function Keypad({ model }: Readonly<{ model: NumberGuessingModel }>) {
  const disabled = !model.canEdit
  return (
    <div className="keypad" aria-label="Number keypad">
      {KEYS.map((key) => (
        <button
          type="button"
          key={key}
          disabled={disabled || model.code.length >= CODE_LENGTH}
          onClick={() => model.setCode(model.code + key)}
        >
          {key}
        </button>
      ))}
      <button
        type="button"
        aria-label="Clear"
        className="ghost"
        disabled={disabled || model.code === ''}
        onClick={() => model.setCode('')}
      >
        C
      </button>
      <button
        type="button"
        disabled={disabled || model.code === '' || model.code.length >= CODE_LENGTH}
        onClick={() => model.setCode(`${model.code}0`)}
      >
        0
      </button>
      <button
        type="button"
        aria-label="Delete digit"
        className="ghost"
        disabled={disabled || model.code === ''}
        onClick={() => model.setCode(model.code.slice(0, -1))}
      >
        <Delete aria-hidden />
      </button>
    </div>
  )
}

/** Secret / guess entry: a large code field, optional on-screen keypad and a single submit action. */
export function CodePad({
  model,
  keypad = false,
}: Readonly<{ model: NumberGuessingModel; keypad?: boolean }>) {
  const [reveal, setReveal] = useState(false)
  if (model.phase === 'finished') return null
  if (model.phase === 'setup' && model.locked) return null
  const secret = model.phase === 'setup'
  const label = secret ? 'Secret' : 'Guess'
  const masked = secret && !reveal
  return (
    <form
      className={model.canEdit ? 'codePad ready' : 'codePad'}
      onSubmit={(event) => {
        event.preventDefault()
        model.submit()
      }}
    >
      <div className="codeRow">
        <label className="codeField">
          <span>{label}</span>
          <input
            type={masked ? 'password' : 'text'}
            inputMode="numeric"
            autoComplete="off"
            maxLength={CODE_LENGTH}
            placeholder="1000–9999"
            value={model.code}
            disabled={!model.canEdit}
            aria-describedby="codeHint"
            onChange={(event) => model.setCode(event.target.value)}
          />
        </label>
        {secret && (
          <button
            type="button"
            className="ghost iconButton"
            aria-label={reveal ? 'Hide secret' : 'Show secret'}
            aria-pressed={reveal}
            onClick={() => setReveal((value) => !value)}
          >
            {reveal ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
          </button>
        )}
      </div>
      <small id="codeHint" className="muted codeHint">
        {model.hint ?? model.help}
      </small>
      {keypad && <Keypad model={model} />}
      <button type="submit" className="primary codeSubmit" disabled={!model.canSubmit}>
        {secret ? <Lock size={16} aria-hidden /> : <Send size={16} aria-hidden />}
        {secret ? 'Lock secret' : 'Guess'}
      </button>
    </form>
  )
}
