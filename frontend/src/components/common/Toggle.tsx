interface ToggleProps {
  label: string
  description?: string
  checked: boolean
  disabled?: boolean
  onChange: (checked: boolean) => void
}

/** Accessible switch built on a native checkbox. */
export function Toggle({ label, description, checked, disabled, onChange }: Readonly<ToggleProps>) {
  return (
    <label className="toggle">
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span className="track" aria-hidden />
      <span>
        <b>{label}</b>
        {description && <small>{description}</small>}
      </span>
    </label>
  )
}
