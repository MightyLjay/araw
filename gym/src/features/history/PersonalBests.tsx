import { personalBests } from '../../lib/strength'
import type { Workout } from '../../types'

const SHOWN = 8

export function PersonalBests({ workouts }: { workouts: Workout[] }) {
  const bests = personalBests(workouts).slice(0, SHOWN)
  const strongest = bests[0]?.oneRepMax ?? 1

  return (
    <section className="card">
      <h2>Personal bests</h2>
      <p className="muted small">Estimated one-rep max from your best set</p>
      {bests.map(({ name, set, oneRepMax }) => (
        <div key={name} className="personal-best">
          <span>
            {name}
            <br />
            <small>
              {set.kg} kg × {set.reps}
            </small>
          </span>
          <b>{Math.round(oneRepMax)} kg</b>
          <div className="progress">
            <i style={{ width: `${(oneRepMax / strongest) * 100}%` }} />
          </div>
        </div>
      ))}
      {bests.length === 0 && <p className="muted">Log weighted sets to see your bests.</p>}
    </section>
  )
}
