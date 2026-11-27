import { useId } from 'react'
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
  value: SettingValue
  disabled?: boolean
  onChange: (value: SettingValue) => void
}

function OptionField({ option, value, disabled, onChange }: Readonly<OptionFieldProps>) {
  const id = useId()
  return (
    <div className="field">
      <label htmlFor={id}>{option.label}</label>
      <select
        id={id}
        value={String(value)}
        disabled={disabled}
        onChange={(event) => onChange(parseValue(event.target.value, option.values[0]))}
      >
        {option.values.map((choice) => (
          <option key={String(choice)} value={String(choice)}>
            {optionLabel(choice, option.unit)}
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
}

/** Renders whatever settings the game engine advertises. No game-specific branches. */
export function SettingsForm({
  options,
  settings,
  onChange,
  disabled,
  capacity,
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
      {options.map((option) => (
        <OptionField
          key={option.key}
          option={option}
          value={settings[option.key]}
          disabled={disabled}
          onChange={(value) => onChange({ ...settings, [option.key]: value })}
        />
      ))}
    </div>
  )
}
