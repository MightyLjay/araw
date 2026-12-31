import { describe, expect, it } from 'vitest'
import { bmi, bmiCategory, bodyFatFactor } from './bmi'

describe('bmi', () => {
  it('divides kg by metres squared', () => {
    expect(bmi(70, 175)).toBeCloseTo(22.857, 3)
    expect(bmi(100, 200)).toBe(25)
  })

  it.each([
    [18.4, 'Underweight'],
    [18.5, 'Normal'],
    [24.9, 'Normal'],
    [25, 'Overweight'],
    [29.9, 'Overweight'],
    [30, 'Obese'],
  ])('puts %s in %s', (value, category) => {
    expect(bmiCategory(value)).toBe(category)
  })
})

describe('bodyFatFactor', () => {
  it('is 0 at BMI 22 and 1 at BMI 29', () => {
    expect(bodyFatFactor(22)).toBe(0)
    expect(bodyFatFactor(29)).toBe(1)
  })

  it('stays between -0.6 and 1.6', () => {
    expect(bodyFatFactor(12)).toBe(-0.6)
    expect(bodyFatFactor(60)).toBe(1.6)
  })
})
