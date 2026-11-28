import { useId, useState } from 'react'
import type { SettingOption, SettingValue, Settings } from '../../types'

function optionLabel(value: SettingValue, unit?: string): string {
  if (typeof value === 'boolean') return value ? 'On' : 'Off'
  return unit ? `${value} ${unit}` : String(value)
}

function parseValue(raw: string, sample: SettingValue | undefined): SettingValue {
  if (typeof sample === 'boolean') return raw === 'true'
  return Number(raw)
}

interface OptionFieldProps {
  option: SettingOption
  value?: SettingValue
  playerCount?: number
  disabled?: boolean
  onChange: (value: SettingValue) => void
}

function choices(option: SettingOption, playerCount?: number) {
  return option.values.flatMap((value, index) => {
    const minimum = option.minPlayersForChoices?.[index] ?? 0
    const maximum = option.maxPlayersForChoices?.[index] ?? Infinity
    return playerCount === undefined || (playerCount >= minimum && playerCount <= maximum)
      ? [{ value, label: option.labels?.[index] ?? optionLabel(value, option.unit) }]
      : []
  })
}

export function settingsForPlayerCount(options: SettingOption[], settings: Settings, playerCount: number) {
  let result = settings
  for (const option of options) {
    if (!option.minPlayersForChoices && !option.maxPlayersForChoices) continue
    const allowed = choices(option, playerCount)
    const first = allowed[0]
    if (first && !allowed.some(({ value }) => value === result[option.key]))
      result = { ...result, [option.key]: first.value }
  }
  return result
}

function NumberSetting({
  id,
  min,
  max,
  disabled,
  value,
  onChange,
}: Readonly<{
  id: string
  min: number
  max: number
  disabled?: boolean
  value: number
  onChange: (value: number) => void
}>) {
  const [editing, setEditing] = useState<string | null>(null)
  return (
    <input
      id={id}
      type="number"
      min={min}
      max={max}
      disabled={disabled}
      value={editing ?? value}
      onChange={(event) => {
        setEditing(event.target.value)
        const number = event.target.valueAsNumber
        if (Number.isInteger(number) && number >= min && number <= max) onChange(number)
      }}
      onBlur={() => setEditing(null)}
    />
  )
}

function OptionField({ option, value, playerCount, disabled, onChange }: Readonly<OptionFieldProps>) {
  const id = useId()
  const allowed = choices(option, playerCount)
  const selected = allowed.some((entry) => entry.value === value) ? value : allowed[0]?.value
  if (option.min != null && option.max != null && onChange) {
    return (
      <div className="field">
        <label htmlFor={id}>{option.label}</label>
        <NumberSetting
          id={id}
          min={option.min}
          max={option.max}
          disabled={disabled}
          value={typeof value === 'number' ? value : option.min}
          onChange={onChange}
        />
      </div>
    )
  }
  return (
    <div className="field">
      <label htmlFor={id}>{option.label}</label>
      <select
        id={id}
        value={String(selected)}
        disabled={disabled || allowed.length <= 1}
        onChange={(event) => onChange(parseValue(event.target.value, option.values[0]))}
      >
        {allowed.map((choice) => (
          <option key={String(choice.value)} value={String(choice.value)}>
            {choice.label}
          </option>
        ))}
      </select>
    </div>
  )
}

interface CapacityFieldProps {
  counts: number[]
  value: number
  disabled?: boolean
  onChange: (value: number) => void
}

function CapacityField({ counts, value, disabled, onChange }: Readonly<CapacityFieldProps>) {
  const id = useId()
  return (
    <div className="field">
      <label htmlFor={id}>Players</label>
      <select
        id={id}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(Number(event.target.value))}
      >
        {counts.map((count) => (
          <option key={count} value={count}>
            {count}
          </option>
        ))}
      </select>
    </div>
  )
}

interface SettingsFormProps {
  options: SettingOption[]
  settings: Settings
  onChange: (settings: Settings) => void
  disabled?: boolean
  /** When provided, a player-count selector is rendered first. */
  capacity?: { counts: number[]; value: number; onChange: (value: number) => void }
  playerCount?: number
}

/** Renders whatever settings the game engine advertises. No game-specific branches. */
export function SettingsForm({
  options,
  settings,
  onChange,
  disabled,
  capacity,
  playerCount,
}: Readonly<SettingsFormProps>) {
  return (
    <div className="form settingsForm">
      {capacity && capacity.counts.length > 1 && (
        <CapacityField
          counts={capacity.counts}
          value={capacity.value}
          disabled={disabled}
          onChange={capacity.onChange}
        />
      )}
      {options
        .filter((option) => !option.when || settings[option.when.key] === option.when.value)
        .map((option) => (
          <OptionField
            key={option.key}
            option={option}
            value={settings[option.key]}
            playerCount={capacity?.value ?? playerCount}
            disabled={disabled}
            onChange={(value) => onChange({ ...settings, [option.key]: value })}
          />
        ))}
    </div>
  )
}
