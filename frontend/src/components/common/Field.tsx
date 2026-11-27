import { forwardRef, useId, type InputHTMLAttributes } from 'react'

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string
  error?: string
}

/** Labelled input with an associated, announced validation message. */
export const Field = forwardRef<HTMLInputElement, FieldProps>(function Field(
  { label, error, ...input },
  ref,
) {
  const id = useId()
  const errorId = `${id}-error`
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        ref={ref}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        {...input}
      />
      {error && (
        <small id={errorId} className="fieldError" role="alert">
          {error}
        </small>
      )}
    </div>
  )
})
