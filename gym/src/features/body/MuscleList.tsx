import { formatSets, setsLabel } from '../../lib/format'
import { heatColor } from '../../lib/heat'
import { MUSCLE_NAMES, MUSCLES } from '../../lib/muscles'
import type { Muscle, PerMuscle } from '../../types'
import { goToTab } from '../../ui/useTab'

type Props = {
  weeklySets: PerMuscle
  growth: PerMuscle
  onSelect: (muscle: Muscle) => void
}

export function MuscleList({ weeklySets, growth, onSelect }: Props) {
  return (
    <section className="card">
      <div className="muscles-header">
        <h2>Muscles</h2>
        <button type="button" className="text" onClick={() => goToTab('history')}>
          Weekly recap
        </button>
      </div>
      <p className="muted small">
        Sets in the last 7 days, and growth built up from all your training. Tap one to find it on
        the body.
      </p>
      <div className="muscle-row muscle-heading" aria-hidden="true">
        <span />
        <span>Muscle</span>
        <span>This week</span>
        <span>Sets</span>
        <span>Growth</span>
      </div>
      {MUSCLES.map((muscle) => {
        const sets = weeklySets[muscle]
        const percent = Math.round(growth[muscle] * 100)
        const color = heatColor(sets)
        return (
          <button
            key={muscle}
            type="button"
            className="muscle-row"
            aria-label={`${MUSCLE_NAMES[muscle]}: ${setsLabel(sets)} this week, growth ${percent}%`}
            onClick={() => onSelect(muscle)}
          >
            <span className="muscle-dot" style={{ background: color }} />
            <span className="muscle-name">{MUSCLE_NAMES[muscle]}</span>
            <span className="muscle-bar">
              <i style={{ width: `${Math.min(100, sets * 10)}%`, background: color }} />
            </span>
            <span className="muscle-sets">{formatSets(sets)}</span>
            <span className="muscle-growth">{percent}%</span>
          </button>
        )
      })}
    </section>
  )
}
