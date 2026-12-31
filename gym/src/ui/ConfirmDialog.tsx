import { Sheet } from './Sheet'

type Props = {
  title: string
  text: string
  confirmLabel: string
  cancelLabel?: string
  onConfirm: () => void
  onClose: () => void
}

export function ConfirmDialog({
  title,
  text,
  confirmLabel,
  cancelLabel = 'Cancel',
  onConfirm,
  onClose,
}: Props) {
  return (
    <Sheet title={title} onClose={onClose} closeButton={false}>
      <p className="muted">{text}</p>
      <div className="sheet-actions">
        <button type="button" className="outline" onClick={onClose}>
          {cancelLabel}
        </button>
        <button
          type="button"
          className="solid"
          onClick={() => {
            onClose()
            onConfirm()
          }}
        >
          {confirmLabel}
        </button>
      </div>
    </Sheet>
  )
}
