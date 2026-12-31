import { useState } from 'react'
import type { AppData } from '../../saving/useAppData'
import { now as timeNow } from '../../host'
import { draftFromRoutine, emptyDraft } from '../../lib/draft'
import type { Draft } from '../../types'
import { ActiveWorkout } from './ActiveWorkout'
import { RoutineGrid } from './RoutineGrid'

type Props = {
  data: AppData
  now: number
  draft: Draft | null
  onDraftChange: (draft: Draft) => void
  onEnd: () => void
  onSetDone: () => void
}

export function WorkoutTab({ data, now, draft, onDraftChange, onEnd, onSetDone }: Props) {
  const [pickFirst, setPickFirst] = useState(false)

  if (draft) {
    return (
      <ActiveWorkout
        data={data}
        draft={draft}
        pickFirst={pickFirst}
        onDraftChange={onDraftChange}
        onEnd={onEnd}
        onSetDone={onSetDone}
      />
    )
  }

  const start = (next: Draft, isEmpty: boolean) => {
    setPickFirst(isEmpty)
    onDraftChange(next)
    window.scrollTo(0, 0)
  }
  return (
    <RoutineGrid
      customRoutines={data.routines}
      savedWorkouts={data.savedWorkouts}
      now={now}
      onStart={(routine) => start(draftFromRoutine(routine, timeNow()), false)}
      onStartEmpty={() => start(emptyDraft(timeNow()), true)}
    />
  )
}
