import { describe, expect, it } from 'vitest'
import { dayKey, daysAgoLabel, parseDay } from './dates'
import { formatClock, formatSets, setsLabel } from './format'

const noon = new Date(2026, 2, 5, 12).getTime()

describe('dates', () => {
  it('uses the local calendar day', () => {
    expect(dayKey(new Date(2026, 2, 5, 0, 1).getTime())).toBe('2026-03-05')
    expect(dayKey(new Date(2026, 2, 5, 23, 59).getTime())).toBe('2026-03-05')
    expect(dayKey(parseDay('2026-03-05'))).toBe('2026-03-05')
  })

  it('labels days by calendar day, not by 24 hours', () => {
    expect(daysAgoLabel(noon, noon)).toBe('today')
    expect(daysAgoLabel(new Date(2026, 2, 4, 23).getTime(), noon)).toBe('yesterday')
    expect(daysAgoLabel(new Date(2026, 2, 1, 8).getTime(), noon)).toBe('4 days ago')
  })
})

it('formats clocks and set counts', () => {
  expect(formatClock(90)).toBe('1:30')
  expect(formatClock(3725)).toBe('1:02:05')
  expect(formatClock(-3)).toBe('0:00')
  expect(formatSets(4)).toBe('4')
  expect(formatSets(4.5)).toBe('4.5')
  expect(setsLabel(1)).toBe('1 set')
  expect(setsLabel(0.5)).toBe('0.5 sets')
})
