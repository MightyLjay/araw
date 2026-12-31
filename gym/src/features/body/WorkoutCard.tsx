import { setsLabel } from '../../lib/format'
import type { Draft } from '../../types'
import { goToTab } from '../../ui/useTab'

/** Points from the body to the place where sets, reps and weights are logged. */
export function WorkoutCard({ draft }: { draft: Draft | null }) {
  const doneSets = draft?.exercises.flatMap((e) => e.sets).filter((set) => set.done).length ?? 0

  return (
    <section className="card workout-card">
      <div>
        <h2>{draft ? `${draft.name.trim() || 'Workout'} in progress` : 'Today’s workout'}</h2>
        <p className="muted">
          {draft ? `${setsLabel(doneSets)} done so far` : 'Log your exercises, sets, reps and weights.'}
        </p>
      </div>
      <button type="button" className="solid" onClick={() => goToTab('log')}>
        {draft ? 'Continue' : 'Log a workout'}
      </button>
    </section>
  )
}
