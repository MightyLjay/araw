import type { BodyLog, BodyType, Measurement } from '../types'
import { bmi, bmiFactor } from './bmi'
import { round1 } from './format'

/** A value on a YYYY-MM-DD day. */
export type DayValue = { date: string; value: number }

/**
 * Body fat % from a tape measure: the Relative Fat Mass formula (Woolcott and Bergman, 2018).
 * It is a rough estimate for adults.
 */
export function estimateBodyFat(waistCm: number, heightCm: number, bodyType: BodyType): number {
  const base = bodyType === 'male' ? 64 : 76
  return round1(Math.max(3, Math.min(60, base - (20 * heightCm) / waistCm)))
}

export type BodyFatTrend = {
  /** Oldest first. The last one is the current body fat %. */
  points: DayValue[]
  /** True when the points come from the waist instead of being entered. */
  isEstimate: boolean
}

/**
 * Body fat over time. The newest measurement decides whether that is what the user entered or the
 * estimate from their waist, because mixing the two would show jumps that never happened.
 * Without a height (0) there is no estimate.
 */
export function bodyFatTrend(measurements: Measurement[], heightCm: number, bodyType: BodyType): BodyFatTrend {
  const entered = measurements.flatMap(({ date, bodyFatPct }) =>
    bodyFatPct === undefined ? [] : { date, value: bodyFatPct },
  )
  const estimated = measurements.flatMap(({ date, waistCm }) =>
    waistCm === undefined || heightCm <= 0
      ? []
      : { date, value: estimateBodyFat(waistCm, heightCm, bodyType) },
  )
  const isEstimate = (estimated.at(-1)?.date ?? '') > (entered.at(-1)?.date ?? '')
  return { points: isEstimate ? estimated : entered, isEstimate }
}

/** The body fat % that looks average on the 3D body. Every 10 points move its girth by 1. */
const AVERAGE_PCT: Record<BodyType, number> = { male: 18, female: 30 }

/**
 * How much softer (above 0) or leaner (below 0) someone is than their BMI suggests, measured on the
 * day their body fat was known. Added to today's BMI, it lets new weigh-ins keep changing the body.
 */
export function bmiCorrection(
  bodyFat: DayValue,
  bodyType: BodyType,
  bodyLogs: BodyLog[],
  heightCm: number,
): number {
  const weighIn = bodyLogs.findLast((log) => log.date <= bodyFat.date) ?? bodyLogs[0]
  if (!weighIn) return 0
  const measured = (bodyFat.value - AVERAGE_PCT[bodyType]) / 10
  return measured - bmiFactor(bmi(weighIn.weightKg, heightCm))
}
