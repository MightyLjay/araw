import { useState, type FormEvent } from 'react'
import { saveRoutine } from '../../saving/actions'
import { draftToRoutine } from '../../lib/draft'
import { newId } from '../../lib/id'
import type { Draft } from '../../types'
import { Sheet } from '../../ui/Sheet'
import { toast } from '../../host'

type Props = { draft: Draft; onClose: () => void }

export function SaveRoutineForm({ draft, onClose }: Props) {
  const [name, setName] = useState(draft.name)

  const save = async (event: FormEvent) => {
    event.preventDefault()
    const routine = draftToRoutine(draft, newId(), name)
    onClose()
    if (await saveRoutine(routine)) toast(`Saved “${routine.name}”`)
  }

  return (
    <Sheet title="Save as routine" onClose={onClose}>
      <form onSubmit={save}>
        <label>
          Routine name
          <input
            type="text"
            maxLength={40}
            required
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        <div className="sheet-actions">
          <button className="solid">Save routine</button>
        </div>
      </form>
    </Sheet>
  )
}
