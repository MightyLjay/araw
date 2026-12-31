import { heatColor } from '../lib/heat'
import { MUSCLES } from '../lib/muscles'
import type { Muscle, PerMuscle } from '../types'

export type BodyNumbers = {
  heightCm: number
  /** Body-fat factor, −0.6 (lean) to 1.6. */
  fat: number
  /** 0 to 1 per muscle. */
  growth: PerMuscle
  weeklySets: PerMuscle
  /** Color muscles by this week's sets. On by default. */
  heatmap?: boolean
  /** A muscle to light up. */
  highlight?: Muscle | null
}

export type MuscleLook = {
  /** 0 to 1: how much of the muscle's full size it has. */
  size: number
  color: string
  /** 0 is bare skin, 1 is fully colored. */
  strength: number
  /** Light the muscle gives off by itself. */
  glow: number
  /** Depth of the lines in and around the muscle, in metres. */
  definition: number
}

export type BodyLook = {
  /** Size compared to the model files, which are 175 cm tall. */
  scale: number
  /** 0 to 1 toward the lean or the heavy body. At most one is above 0. */
  lean: number
  heavy: number
  muscles: Record<Muscle, MuscleLook>
}

const MODEL_HEIGHT_CM = 175
const HIGHLIGHT = '#ff6a33'

/** Turns the app's numbers into what the 3D body should look like. */
export function bodyLook({ heightCm, fat, growth, weeklySets, heatmap = true, highlight = null }: BodyNumbers): BodyLook {
  const lean = Math.min(1, Math.max(0, -fat / 0.6))
  const heavy = Math.min(1, Math.max(0, fat / 1.6))
  // Body fat softens the lines between muscles.
  const visible = 1 - 0.85 * Math.min(1, heavy * 1.4)

  const muscleLook = (muscle: Muscle): MuscleLook => {
    const sets = weeklySets[muscle]
    const isHot = heatmap && sets > 0
    const isLit = muscle === highlight
    return {
      size: growth[muscle],
      color: isHot ? heatColor(sets) : HIGHLIGHT,
      strength: isHot ? 1 : isLit ? 0.7 : 0,
      glow: isLit ? 0.6 : isHot ? 0.08 : 0,
      definition: (0.0022 + 0.0015 * lean + 0.0056 * growth[muscle]) * visible,
    }
  }
  return {
    scale: heightCm / MODEL_HEIGHT_CM,
    lean,
    heavy,
    muscles: Object.fromEntries(MUSCLES.map((m) => [m, muscleLook(m)])) as BodyLook['muscles'],
  }
}
