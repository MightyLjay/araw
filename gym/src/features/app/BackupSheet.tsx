import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { getHost, now, toast } from '../../host'
import { backupToText, parseBackup, type Backup } from '../../lib/backup'
import { dayKey, formatLongDate } from '../../lib/dates'
import { countOf } from '../../lib/format'
import { readBackup, restoreBackup } from '../../saving/backup'
import { ConfirmDialog } from '../../ui/ConfirmDialog'
import { Sheet } from '../../ui/Sheet'
import { saveFile } from './saveFile'

/** Keeping a copy of the gym as a file, and bringing one in, also from the gym app on its own. */
export function BackupSheet({ onClose }: { onClose: () => void }) {
  const [picked, setPicked] = useState<Backup | null>(null)

  if (picked) {
    const { workouts, bodyLogs } = picked.data
    return (
      <ConfirmDialog
        title="Restore this backup?"
        text={`It is from ${formatLongDate(picked.savedAt)}, with ${countOf(workouts.length, 'workout')} and ${countOf(bodyLogs.length, 'weigh-in')}. Nothing here is deleted, and a workout that is in both keeps the sets of both. The backup replaces your height, settings and any weigh-in or measurement from the same day.`}
        confirmLabel="Restore"
        onConfirm={async () => {
          if (await restoreBackup(picked)) toast('Backup restored')
          else toast('This browser has no room left for all of it. Make some room, then restore it again.')
        }}
        onClose={onClose}
      />
    )
  }

  return (
    <Sheet title="Backup" onClose={onClose}>
      <BackupSection onPick={setPicked} />
    </Sheet>
  )
}

function BackupSection({ onPick }: { onPick: (backup: Backup) => void }) {
  const fileInput = useRef<HTMLInputElement>(null)
  // Shown in the sheet, because the usual message would be behind it.
  const [message, setMessage] = useState('')
  const messageLine = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    // On small phones it would appear below the edge of the screen.
    if (message) messageLine.current?.scrollIntoView({ block: 'nearest' })
  }, [message])

  const save = async () => {
    setMessage('')
    try {
      const time = now()
      const name = `gym-body-tracker-${dayKey(time)}.json`
      if (await saveFile(new File([backupToText(readBackup(time))], name, { type: 'application/json' }))) setMessage('Backup saved.')
    } catch (error) {
      console.error(error)
      setMessage('Couldn’t make a backup. Try again.')
    }
  }

  const pick = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.target
    const file = input.files?.[0]
    if (!file) return
    const result = parseBackup(await file.text().catch(() => ''))
    // Cleared so that picking the same file again still counts as a change.
    input.value = ''
    if ('problem' in result) setMessage(result.problem)
    else onPick(result)
  }

  return (
    <>
      <p className="muted small">
        {getHost().where()} A backup is one file with your whole gym. A file from the Gym body tracker app fits here
        too. A workout in progress is not included.
      </p>
      <div className="backup-buttons">
        <button type="button" className="solid" onClick={() => void save()}>
          Save backup
        </button>
        <button type="button" className="outline" onClick={() => fileInput.current?.click()}>
          Restore backup
        </button>
      </div>
      <p ref={messageLine} className="section-message" role="status">
        {message}
      </p>
      <input ref={fileInput} type="file" accept=".json,application/json" hidden onChange={(e) => void pick(e)} />
    </>
  )
}
