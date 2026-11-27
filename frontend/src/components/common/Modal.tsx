import { useEffect, useId, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { useViewport } from '../../hooks/useViewport'

interface ModalProps {
  open: boolean
  title: string
  onClose: () => void
  children: ReactNode
  /** Force a presentation; by default mobile gets a bottom sheet and desktop a centred dialog. */
  variant?: 'dialog' | 'sheet'
}

const FOCUSABLE = 'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'

function useDialogFocus(open: boolean, onClose: () => void) {
  const panel = useRef<HTMLDivElement>(null)
  const closeRef = useRef(onClose)
  closeRef.current = onClose

  useEffect(() => {
    if (!open) return undefined
    const previous = document.activeElement as HTMLElement | null
    const first = panel.current?.querySelector<HTMLElement>(FOCUSABLE)
    first?.focus()
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeRef.current()
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      previous?.focus()
    }
  }, [open])

  return panel
}

function defaultVariant(isMobile: boolean): 'dialog' | 'sheet' {
  return isMobile ? 'sheet' : 'dialog'
}

/** Accessible dialog: a bottom sheet on mobile, a centred dialog on desktop. */
export function Modal({ open, title, onClose, children, variant }: Readonly<ModalProps>) {
  const { isMobile } = useViewport()
  const titleId = useId()
  const panel = useDialogFocus(open, onClose)
  if (!open) return null
  const kind = variant ?? defaultVariant(isMobile)
  return createPortal(
    <div className={`overlay ${kind}`}>
      <button type="button" className="scrim" aria-label="Close dialog" tabIndex={-1} onClick={onClose} />
      <div ref={panel} className={`modal ${kind}`} role="dialog" aria-modal="true" aria-labelledby={titleId}>
        {kind === 'sheet' && <span className="grabber" aria-hidden />}
        <header>
          <h2 id={titleId}>{title}</h2>
          <button type="button" className="ghost iconButton" aria-label="Close" onClick={onClose}>
            <X aria-hidden />
          </button>
        </header>
        <div className="modalBody">{children}</div>
      </div>
    </div>,
    document.body,
  )
}
