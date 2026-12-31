import { useMemo } from 'react'
import { EXERCISES } from '../../data/exercises'
import type { AppData } from '../../saving/useAppData'
import { DAY_MS, daysAgoLabel } from '../../lib/dates'
import { formatSets, setsLabel } from '../../lib/format'
import { heatColor } from '../../lib/heat'
import { exerciseLookup, MUSCLE_NAMES, MUSCLES } from '../../lib/muscles'
import { ENOUGH_SETS, suggestExercises, weeklyRecap, type MuscleWeek } from '../../lib/recap'
import type { Draft } from '../../types'

type Props = {
  data: AppData
  now: number
  /** The workout in progress, if there is one. */
  draft: Draft | null
  /** Opens the workout, with these exercises added to it. */
  onTrain: (exercises: string[]) => void
}

/** The muscles that got too little work in the last 7 days, and a workout that fixes it. */
export function RecapCard({ data, now, draft, onTrain }: Props) {
  const { customExercises, savedWorkouts } = data
  const { workouts } = data.shown

  const { underTrained, covered, exerciseFor } = useMemo(() => {
    const recap = weeklyRecap(workouts, exerciseLookup(customExercises), now)
    const muscles = recap.underTrained.map((week) => week.muscle)
    const all = [...EXERCISES, ...customExercises]
    return { ...recap, exerciseFor: suggestExercises(muscles, all, savedWorkouts) }
  }, [workouts, savedWorkouts, customExercises, now])

  const listed = underTrained.filter((week) => exerciseFor.has(week.muscle))
  const others = underTrained.filter((week) => !exerciseFor.has(week.muscle))
  const suggested = [...new Set(exerciseFor.values())]
  const missing = suggested.filter((name) => !draft?.exercises.some((e) => e.name === name))
  const trainedThisWeek = workouts.some((w) => now - w.start < 7 * DAY_MS)

  return (
    <section className="card recap">
      <h2>Weekly recap</h2>
      <p className="muted small">
        {!trainedThisWeek
          ? 'No workouts in the last 7 days. These muscles have waited the longest.'
          : underTrained.length === 0
            ? `Every muscle got at least ${ENOUGH_SETS} sets in the last 7 days.`
            : `${underTrained.length} of ${MUSCLES.length} muscles got fewer than ${ENOUGH_SETS} sets in the last 7 days.`}
      </p>

      {listed.length > 0 && (
        <ul>
          {listed.map((week) => (
            <li key={week.muscle}>
              <span className="muscle-dot" style={{ background: heatColor(week.sets) }} />
              <span>
                <b>{MUSCLE_NAMES[week.muscle]}</b>
                <small>{status(week, now)}</small>
              </span>
              <span className="recap-exercise">{exerciseFor.get(week.muscle)}</span>
            </li>
          ))}
        </ul>
      )}
      {others.length > 0 && (
        <p className="muted small">
          Also low: {others.map((week) => MUSCLE_NAMES[week.muscle].toLowerCase()).join(', ')}
        </p>
      )}
      {covered.length > 0 && (
        <p className="muted small">
          Enough sets:{' '}
          {covered
            .map((week) => `${MUSCLE_NAMES[week.muscle].toLowerCase()} ${formatSets(week.sets)}`)
            .join(', ')}
        </p>
      )}

      {listed.length > 0 && (
        <button type="button" className="solid wide" onClick={() => onTrain(missing)}>
          {!draft
            ? 'Start a workout with these'
            : missing.length > 0
              ? 'Add these to your workout'
              : 'Continue your workout'}
        </button>
      )}
    </section>
  )
}

/** "No sets, last trained 8 days ago" */
function status({ sets, lastTrained }: MuscleWeek, now: number): string {
  if (sets > 0) return setsLabel(sets)
  return lastTrained === null ? 'Not trained yet' : `No sets, last trained ${daysAgoLabel(lastTrained, now)}`
}
