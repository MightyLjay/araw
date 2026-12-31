export function bmi(weightKg: number, heightCm: number): number {
  const metres = heightCm / 100
  return weightKg / (metres * metres)
}

export type BmiCategory = 'Underweight' | 'Normal' | 'Overweight' | 'Obese'

export function bmiCategory(value: number): BmiCategory {
  if (value < 18.5) return 'Underweight'
  if (value < 25) return 'Normal'
  if (value < 30) return 'Overweight'
  return 'Obese'
}

/** What BMI alone says about the body's girth: 0 is BMI 22, 1 is BMI 29. */
export const bmiFactor = (bmiValue: number) => (bmiValue - 22) / 7

/**
 * How far the 3D body's girth moves from average: −0.6 is the leanest, 1.6 is the maximum.
 * The correction comes from measured body fat (see bmiCorrection).
 */
export const bodyFatFactor = (bmiValue: number, correction = 0) =>
  Math.max(-0.6, Math.min(1.6, bmiFactor(bmiValue) + correction))
