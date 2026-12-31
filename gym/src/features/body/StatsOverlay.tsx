import { bmiCategory } from '../../lib/bmi'
import { round1 } from '../../lib/format'

type Props = {
  weightKg: number
  bmi: number
  heightCm: number
  /** Left out until body fat or a waist is saved. */
  bodyFatPct: number | undefined
  isEstimate: boolean
}

export function StatsOverlay({ weightKg, bmi, heightCm, bodyFatPct, isEstimate }: Props) {
  return (
    <div className="stage-stats">
      <div>
        <b className="number">{round1(weightKg)}</b>
        <span>kg</span>
      </div>
      <div className="stat-bmi">
        <b className="number">{round1(bmi)}</b>
        <span>BMI</span>
        <span>{bmiCategory(bmi)}</span>
      </div>
      {bodyFatPct !== undefined && (
        <div>
          <b className="number">{round1(bodyFatPct)}</b>
          <span>% body fat</span>
          {isEstimate && <span>estimate</span>}
        </div>
      )}
      <div>
        <b className="number">{Math.round(heightCm)}</b>
        <span>cm tall</span>
      </div>
    </div>
  )
}
