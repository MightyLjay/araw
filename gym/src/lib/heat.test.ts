import { expect, it } from 'vitest'
import { heatColor } from './heat'

it.each([
  [-1, 'rgb(185,161,145)'],
  [0, 'rgb(185,161,145)'],
  [0.5, 'rgb(220,185,124)'],
  [1, 'rgb(255,209,102)'],
  [3, 'rgb(255,175,84)'],
  [5, 'rgb(255,140,66)'],
  [10, 'rgb(230,59,46)'],
  [25, 'rgb(230,59,46)'],
])('colors %s weekly sets %s', (sets, color) => {
  // Halfway points may round either way by 1, so compare channel by channel.
  const channels = (css: string) => css.match(/\d+/g)!.map(Number)
  const expected = channels(color)
  channels(heatColor(sets)).forEach((c, i) => expect(Math.abs(c - expected[i]!)).toBeLessThanOrEqual(1))
})
