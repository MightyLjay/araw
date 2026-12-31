import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { preload } from 'react-dom'
import type { BodyStageHandle } from '../../body3d/BodyStage'
import { hasWebGL } from '../../body3d/hasWebGL'
import { MODEL_URLS } from '../../body3d/modelUrls'
import type { AppData } from '../../saving/useAppData'
import { bmi, bodyFatFactor } from '../../lib/bmi'
import { bmiCorrection, bodyFatTrend } from '../../lib/bodyFat'
import { setsLabel } from '../../lib/format'
import { BACK_SIDE, exerciseLookup, growth, MUSCLE_NAMES, weeklySets } from '../../lib/muscles'
import type { Draft, Muscle } from '../../types'
import { ErrorBoundary } from '../../ui/ErrorBoundary'
import { CheckInForm } from './CheckInForm'
import { MuscleList } from './MuscleList'
import { StatsOverlay } from './StatsOverlay'
import { TrendCard } from './TrendCard'
import { WorkoutCard } from './WorkoutCard'

// three.js is most of the app's size, so the rest of the page shows first.
const BodyStage = lazy(() => import('../../body3d/BodyStage'))

const TIP_MS = 4500
const HIGHLIGHT_MS = 1000

type Props = {
  data: AppData
  now: number
  /** The workout in progress, if there is one. */
  draft: Draft | null
}

export function BodyTab({ data, now, draft }: Props) {
  const { workouts, bodyLogs, measurements, heightCm } = data.shown
  const { isSample, customExercises } = data
  const { bodyType, skinTone } = data.profile

  const stats = useMemo(() => {
    const lookup = exerciseLookup(customExercises)
    return {
      weeklySets: weeklySets(workouts, lookup, now),
      growth: growth(workouts, lookup, now),
    }
  }, [workouts, customExercises, now])

  const weightKg = bodyLogs.at(-1)?.weightKg ?? 0
  const bmiValue = bmi(weightKg, heightCm)

  // The sample height would give a wrong estimate from the user's own waist.
  const isOwnWaist = !isSample.measurements
  const estimateHeightCm = isOwnWaist && isSample.height ? 0 : heightCm
  const bodyFat = useMemo(
    () => bodyFatTrend(measurements, estimateHeightCm, bodyType),
    [measurements, estimateHeightCm, bodyType],
  )
  const bodyFatNow = bodyFat.points.at(-1)
  const correction = bodyFatNow && bmiCorrection(bodyFatNow, bodyType, bodyLogs, heightCm)

  const stageBox = useRef<HTMLDivElement>(null)
  const stage = useRef<BodyStageHandle>(null)
  const [heatmap, setHeatmap] = useState(true)
  const [webGL] = useState(hasWebGL)
  // Download the body alongside the 3D code instead of after it.
  if (webGL) {
    const { body, details, skins } = MODEL_URLS[bodyType]
    preload(body, { as: 'fetch', crossOrigin: 'anonymous' })
    preload(details, { as: 'image', crossOrigin: 'anonymous' })
    preload(skins[skinTone], { as: 'image', crossOrigin: 'anonymous' })
  }

  // Tapping a muscle lights it up briefly and shows its numbers a little longer.
  const [tapped, setTapped] = useState<{ muscle: Muscle; lit: boolean } | null>(null)
  const showMuscle = useCallback(
    (muscle: Muscle | null) => setTapped(muscle && { muscle, lit: true }),
    [],
  )
  const tappedMuscle = tapped?.muscle
  useEffect(() => {
    if (!tapped) return
    const timer = setTimeout(
      () => setTapped(tapped.lit ? { ...tapped, lit: false } : null),
      tapped.lit ? HIGHLIGHT_MS : TIP_MS - HIGHLIGHT_MS,
    )
    return () => clearTimeout(timer)
  }, [tapped])

  const findOnBody = (muscle: Muscle) => {
    showMuscle(muscle)
    stage.current?.turnTo(BACK_SIDE.has(muscle) ? 'back' : 'front')
    const box = stageBox.current
    if (box && box.getBoundingClientRect().bottom < 80) box.scrollIntoView({ block: 'start' })
  }

  return (
    <div className="body-layout">
      <div className="stage" ref={stageBox}>
        {webGL ? (
          <ErrorBoundary
            fallback={
              <p className="stage-message">
                The 3D body couldn’t load. Check your connection and reopen the page.
              </p>
            }
          >
            <Suspense fallback={<p className="stage-message">Loading 3D body…</p>}>
              <BodyStage
                ref={stage}
                bodyType={bodyType}
                skinTone={skinTone}
                heightCm={heightCm}
                fat={bodyFatFactor(bmiValue, correction)}
                growth={stats.growth}
                weeklySets={stats.weeklySets}
                heatmap={heatmap}
                highlight={tapped?.lit ? tapped.muscle : null}
                onTapMuscle={showMuscle}
              />
            </Suspense>
          </ErrorBoundary>
        ) : (
          <p className="stage-message">
            The 3D body needs WebGL, which is turned off in this browser.
          </p>
        )}

        <StatsOverlay
          weightKg={weightKg}
          bmi={bmiValue}
          heightCm={heightCm}
          bodyFatPct={bodyFatNow?.value}
          isEstimate={bodyFat.isEstimate}
        />
        <p className="stage-hint">
          Drag to turn
          <br />
          Tap a muscle
        </p>
        <p className="stage-tip" role="status" hidden={!tappedMuscle}>
          {tappedMuscle &&
            `${MUSCLE_NAMES[tappedMuscle]}: ${setsLabel(stats.weeklySets[tappedMuscle])} this week, growth ${Math.round(stats.growth[tappedMuscle] * 100)}%`}
        </p>
        <div className="stage-controls">
          <button type="button" aria-pressed={heatmap} onClick={() => setHeatmap(!heatmap)}>
            Heatmap
          </button>
          <div>
            <button type="button" onClick={() => stage.current?.turnTo('front')}>
              Front
            </button>
            <button type="button" onClick={() => stage.current?.turnTo('back')}>
              Back
            </button>
          </div>
        </div>
        {/* The message above takes this spot while it shows. */}
        <div
          className="heat-scale"
          style={{ visibility: heatmap && !tappedMuscle ? 'visible' : 'hidden' }}
        >
          <span>0</span>
          <i />
          <span>10+ sets this week</span>
        </div>
      </div>

      <div className="body-side">
        <WorkoutCard draft={draft} />
        {(isSample.workouts || isSample.bodyLogs || isSample.height) && (
          <p className="note">
            This is an example. Your own workouts and check-ins take its place as soon as you log
            them, or restore a backup.
          </p>
        )}
        <CheckInForm
          // Starts over when the height changes elsewhere, such as from a restored backup.
          key={data.profile.heightCm}
          savedHeightCm={data.profile.heightCm}
          bodyType={bodyType}
          skinTone={skinTone}
        />
        <TrendCard bodyLogs={bodyLogs} measurements={measurements} bodyFat={bodyFat} />
        <MuscleList {...stats} onSelect={findOnBody} />
      </div>
    </div>
  )
}
