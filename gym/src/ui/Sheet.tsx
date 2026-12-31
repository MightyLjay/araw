import { useEffect, useId, useRef, type ReactNode } from 'react'

type Props = { title: string; onClose: () => void; closeButton?: boolean; children: ReactNode }

/** A panel that slides over the page: from the bottom on phones, centered on wider screens. */
export function Sheet({ title, onClose, closeButton = true, children }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const content = useRef<HTMLDivElement>(null)
  const titleId = useId()

  // showModal keeps keyboard focus inside and puts it back where it was on close.
  useEffect(() => {
    const element = dialog.current
    element?.showModal()
    // Focus the panel, not its first field, so the phone keyboard stays closed.
    content.current?.focus()
    return () => element?.close()
  }, [])

  return (
    <dialog
      ref={dialog}
      className="sheet"
      aria-labelledby={titleId}
      onCancel={(event) => {
        // Closing a file picker inside the sheet also sends this event. Ignore that one.
        if (event.target !== dialog.current) return
        event.preventDefault()
        onClose()
      }}
      onClick={(event) => {
        // The content fills the dialog, so a click on the dialog itself is on the backdrop.
        if (event.target === dialog.current) onClose()
      }}
    >
      <div ref={content} className="sheet-content" tabIndex={-1}>
        <header className="sheet-header">
          <h2 id={titleId}>{title}</h2>
          {closeButton && (
            <button type="button" className="icon-button" aria-label="Close" onClick={onClose}>
              ×
            </button>
          )}
        </header>
        {children}
      </div>
    </dialog>
  )
}
