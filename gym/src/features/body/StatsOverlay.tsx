import { bmiCategory } from '../../lib/bmi'
import { round1 } from '../../lib/format'

/** Each one is left out until it is known. */
type Props = {
  weightKg: number | undefined
  bmi: number | undefined
  /** 0 until it is saved. */
  heightCm: number
  bodyFatPct: number | undefined
  isEstimate: boolean
}

export function StatsOverlay({ weightKg, bmi, heightCm, bodyFatPct, isEstimate }: Props) {
  if (!weightKg && !heightCm && bodyFatPct === undefined) return null
  return (
    <div className="stage-stats">
      {weightKg !== undefined && (
        <div>
          <b className="number">{round1(weightKg)}</b>
          <span>kg</span>
        </div>
      )}
      {bmi !== undefined && (
        <div className="stat-bmi">
          <b className="number">{round1(bmi)}</b>
          <span>BMI</span>
          <span>{bmiCategory(bmi)}</span>
        </div>
      )}
      {bodyFatPct !== undefined && (
        <div>
          <b className="number">{round1(bodyFatPct)}</b>
          <span>% body fat</span>
          {isEstimate && <span>estimate</span>}
        </div>
      )}
      {heightCm > 0 && (
        <div>
          <b className="number">{Math.round(heightCm)}</b>
          <span>cm tall</span>
        </div>
      )}
    </div>
  )
}
