type Rgb = [number, number, number]

/** [sets this week, color] */
const STOPS: [number, Rgb][] = [
  [0, [185, 161, 145]],
  [1, [255, 209, 102]],
  [5, [255, 140, 66]],
  [10, [230, 59, 46]],
]

const css = (rgb: Rgb) => `rgb(${rgb.join(',')})`

/** The muscle color when the heatmap is switched off. */
export const NO_HEAT = 'rgb(196,166,148)'

/** Color for a number of weekly sets, blended between the stops above. */
export function heatColor(sets: number): string {
  let [fromSets, fromRgb] = STOPS[0]!
  for (const [toSets, toRgb] of STOPS) {
    if (sets <= toSets) {
      const t = toSets === fromSets ? 0 : (sets - fromSets) / (toSets - fromSets)
      return css(fromRgb.map((c, i) => Math.round(c + (toRgb[i]! - c) * t)) as Rgb)
    }
    fromSets = toSets
    fromRgb = toRgb
  }
  return css(fromRgb)
}
