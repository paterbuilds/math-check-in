import fc from 'fast-check'
import { changePctLesson, newAmountLesson } from '../../../src/domain/learn/pctChange'
import { lessonFor } from '../../../src/domain/learn'
import type { LinesLesson } from '../../../src/domain/learn/types'
import { lines, says, shortSteps } from './fracHelpers'

const fresh = (l: LinesLesson): string => l.steps.flatMap(s => s.line ?? []).filter(p => p.fresh).pop()!.text

test('percent increase: the change divided by where it started', () => {
  const l = changePctLesson(4000, 5000, 'A bus pass')
  expect(l).toMatchObject({ board: 'lines', skillId: 'pct-change', title: '$40.00 to $50.00: percent increase' })
  expect(says(l)).toEqual([
    'A bus pass goes from $40.00 to $50.00. Find the percent increase. First find how much it went up.',
    'It went up by $50.00 − $40.00 = $10.00.',
    'Divide the change by the amount it started at, $40.00, not the new amount. $10.00 ÷ $40.00 = 0.25.',
    'Change 0.25 to a percent: multiply by 100. 0.25 = 25%.',
    'A bus pass went up 25%.',
  ])
  expect(lines(l)).toEqual(['$40.00 to $50.00', '$50.00 − $40.00 = $10.00', '$10.00 ÷ $40.00 = 0.25', '0.25 = 25%'])
  shortSteps(l)
})

test('percent decrease works the same way', () => {
  const l = changePctLesson(8000, 6800, 'A phone bill')
  expect(l.title).toBe('$80.00 to $68.00: percent decrease')
  expect(says(l).slice(1)).toEqual([
    'It went down by $80.00 − $68.00 = $12.00.',
    'Divide the change by the amount it started at, $80.00, not the new amount. $12.00 ÷ $80.00 = 0.15.',
    'Change 0.15 to a percent: multiply by 100. 0.15 = 15%.',
    'A phone bill went down 15%.',
  ])
  expect(lines(changePctLesson(2000, 5000, 'A bus pass')).pop()).toBe('1.5 = 150%')
  expect(() => changePctLesson(3000, 4000, 'A bus pass')).toThrow()
  expect(() => changePctLesson(3000, 3000, 'A bus pass')).toThrow()
})

test('a new amount: find the percent of it, then add or take away', () => {
  const l = newAmountLesson(5000, 20, true, 'A gym membership')
  expect(l.title).toBe('$50.00 up 20%')
  expect(says(l)).toEqual([
    'A gym membership is $50.00. It goes up 20%. Find the new amount. First find 20% of $50.00.',
    '20% of $50.00 = 0.2 × $50.00 = $10.00.',
    'It goes up, so add. $50.00 + $10.00 = $60.00.',
    'The new amount is $60.00.',
  ])
  expect(lines(l)).toEqual(['$50.00 up 20%', '20% of $50.00 = 0.2 × $50.00 = $10.00', '$50.00 + $10.00 = $60.00'])
  expect(says(newAmountLesson(5000, 20, false, 'A gym membership'))[2]).toBe('It goes down, so take away. $50.00 − $10.00 = $40.00.')
})

test('property: going from a to b and back to a new amount agree', () => {
  fc.assert(fc.property(fc.integer({ min: 1, max: 99 }), fc.integer({ min: 1, max: 300 }), fc.boolean(), (p, d, up) => {
    const from = d * 100
    const to = up ? from + d * p : from - d * p
    const c = changePctLesson(from, to, 'A bus pass')
    expect(fresh(c)).toBe(`${p}%`)
    const n = newAmountLesson(from, p, up, 'A bus pass')
    expect(Math.round(Number(fresh(n).replace(/[$,]/g, '')) * 100)).toBe(to)
    shortSteps(c)
    shortSteps(n)
  }))
})

test('pct-change has three examples', () => {
  expect([0, 1, 2].map(n => lessonFor('pct-change', n)!.title)).toEqual(['$40.00 to $50.00: percent increase', '$80.00 to $68.00: percent decrease', '$50.00 up 20%'])
})
