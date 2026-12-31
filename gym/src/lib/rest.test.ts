import { expect, it } from 'vitest'
import { adjustRest, startRest } from './rest'

it('adds and removes time, but never ends in the past', () => {
  const rest = startRest(90, 0)
  expect(rest).toEqual({ end: 90_000, totalSeconds: 90 })
  expect(adjustRest(rest, 15, 0)).toEqual({ end: 105_000, totalSeconds: 105 })
  expect(adjustRest(rest, -15, 0)).toEqual({ end: 75_000, totalSeconds: 90 })
  expect(adjustRest(rest, -15, 85_000).end).toBe(85_000)
})

it('starts a new short rest when time is added after the end', () => {
  expect(adjustRest(startRest(90, 0), 15, 95_000)).toEqual({ end: 110_000, totalSeconds: 15 })
})
