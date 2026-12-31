import { useCallback, useState } from 'react'
import { createPortal } from 'react-dom'
import { BackupButton } from './features/app/BackupButton'
import { BodyTab } from './features/body/BodyTab'
import { HistoryTab } from './features/history/HistoryTab'
import { unlockAudio } from './features/workout/restAlert'
import { RestTimer } from './features/workout/RestTimer'
import { useDraft } from './features/workout/useDraft'
import { WorkoutTab } from './features/workout/WorkoutTab'
import { getHost, now as timeNow } from './host'
import { startRest, type Rest } from './lib/rest'
import { useAppData } from './saving/useAppData'
import { TabBar } from './ui/TabBar'
import { useNow } from './ui/useNow'
import { useTab } from './ui/useTab'

const FIVE_MINUTES = 5 * 60_000

export function App() {
  const tab = useTab()
  const now = useNow(FIVE_MINUTES)
  const data = useAppData()
  const [draft, changeDraft] = useDraft()
  const [rest, setRest] = useState<Rest | null>(null)
  const changeRest = useCallback((next: Rest | null) => setRest(next), [])
  const { places } = getHost()

  return (
    <>
      {createPortal(<TabBar current={tab} workoutInProgress={Boolean(draft)} />, places.tabs)}
      {createPortal(<BackupButton />, places.actions)}

      {/* Tabs stay mounted and hidden, so the 3D scene is only set up once. */}
      <section aria-label="Body" hidden={tab !== 'body'}>
        <BodyTab data={data} now={now} draft={draft} />
      </section>
      <section className="view" aria-label="Workout" hidden={tab !== 'log'}>
        <WorkoutTab
          data={data}
          now={now}
          draft={draft}
          onDraftChange={changeDraft}
          onEnd={() => {
            changeDraft(null)
            setRest(null)
          }}
          onSetDone={() => {
            unlockAudio()
            setRest(startRest(data.profile.restSeconds, timeNow()))
          }}
        />
      </section>
      <section className="view" aria-label="History" hidden={tab !== 'history'}>
        <HistoryTab data={data} now={now} draft={draft} onDraftChange={changeDraft} />
      </section>

      {rest && <RestTimer rest={rest} onChange={changeRest} />}
    </>
  )
}
