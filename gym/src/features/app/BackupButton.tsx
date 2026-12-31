import { useState } from 'react'
import { BackupSheet } from './BackupSheet'

export function BackupButton() {
  const [isOpen, setIsOpen] = useState(false)
  return (
    <>
      <button type="button" className="ghost" onClick={() => setIsOpen(true)}>
        Backup
      </button>
      {isOpen && <BackupSheet onClose={() => setIsOpen(false)} />}
    </>
  )
}
