import { useState, type FormEvent } from 'react'
import { Modal } from './Modal'

interface ConfirmDialogProps {
  open: boolean
  title: string
  description: string
  confirmLabel: string
  danger?: boolean
  onConfirm: () => void
  onClose: () => void
}

export function ConfirmDialog(props: Readonly<ConfirmDialogProps>) {
  const { open, title, description, confirmLabel, danger, onConfirm, onClose } = props
  return (
    <Modal open={open} title={title} onClose={onClose}>
      <p>{description}</p>
      <div className="actions end">
        <button type="button" onClick={onClose}>
          Cancel
        </button>
        <button
          type="button"
          className={danger ? 'danger' : 'primary'}
          onClick={() => {
            onConfirm()
            onClose()
          }}
        >
          {confirmLabel}
        </button>
      </div>
    </Modal>
  )
}

interface PromptDialogProps {
  open: boolean
  title: string
  label: string
  submitLabel: string
  maxLength: number
  onSubmit: (value: string) => void
  onClose: () => void
}

/** Replaces window.prompt with an accessible, styled form. */
export function PromptDialog(props: Readonly<PromptDialogProps>) {
  const { open, title, label, submitLabel, maxLength, onSubmit, onClose } = props
  const [value, setValue] = useState('')
  const close = () => {
    setValue('')
    onClose()
  }
  const submit = (event: FormEvent) => {
    event.preventDefault()
    const text = value.trim()
    if (!text) return
    onSubmit(text)
    close()
  }
  return (
    <Modal open={open} title={title} onClose={close}>
      <form className="form stacked" onSubmit={submit}>
        <label>
          {label}
          <textarea
            value={value}
            maxLength={maxLength}
            rows={3}
            required
            onChange={(event) => setValue(event.target.value)}
          />
        </label>
        <small className="muted">
          {value.length}/{maxLength}
        </small>
        <div className="actions end">
          <button type="button" onClick={close}>
            Cancel
          </button>
          <button className="primary" disabled={!value.trim()}>
            {submitLabel}
          </button>
        </div>
      </form>
    </Modal>
  )
}
