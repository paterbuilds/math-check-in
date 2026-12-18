import fc from 'fast-check'
import { betterBuyLesson, unitRateLesson } from '../../../src/domain/learn/rate'
import { lessonFor } from '../../../src/domain/learn'
import type { LinesLesson } from '../../../src/domain/learn/types'
import { lines, says, shortSteps } from './fracHelpers'

const fresh = (l: LinesLesson): string[] => l.steps.flatMap(s => s.line ?? []).filter(p => p.fresh).map(p => p.text)

test('price per pound: divide the cost by the pounds, then check', () => {
  const l = unitRateLesson(1350, 6, 'beef')
  expect(l).toMatchObject({ board: 'lines', skillId: 'unit-rate', title: '$13.50 for 6 pounds' })
  expect(says(l)).toEqual([
    'Ground beef costs $13.50 for 6 pounds. The price per pound is the cost of 1 pound, so divide the cost by the number of pounds.',
    '$13.50 ÷ 6 = $2.25.',
    'Check: 6 × $2.25 = $13.50.',
    'Ground beef costs $2.25 per pound.',
  ])
  expect(lines(l)).toEqual(['$13.50 ÷ 6', '$2.25', '6 × $2.25 = $13.50'])
  expect(l.steps[2].note).toBe(true)
  shortSteps(l)
})

test('miles per gallon is a plain number, and pay per hour is money', () => {
  const m = unitRateLesson(23400, 9, 'miles')
  expect(says(m)[0]).toBe('A car goes 234 miles on 9 gallons of gas. Miles per gallon is how far it goes on 1 gallon, so divide the miles by the gallons.')
  expect(lines(m)).toEqual(['234 ÷ 9', '26', '9 × 26 = 234'])
  expect(says(m).pop()).toBe('The car goes 26 miles per gallon.')
  expect(lines(unitRateLesson(19600, 8, 'miles'))[1]).toBe('24.5')
  expect(says(unitRateLesson(9300, 6, 'pay')).pop()).toBe('You earn $15.50 per hour.')
  expect(() => unitRateLesson(1000, 3, 'beef')).toThrow()
})

test('better buy: both prices per ounce, then the smaller one', () => {
  const l = betterBuyLesson('shampoo', 'ounce', [12, 360], [16, 544])
  expect(l.title).toBe('Better buy: 12 or 16 ounces')
  expect(says(l)).toEqual([
    'Two bottles of shampoo: 12 ounces for $3.60 and 16 ounces for $5.44. The better buy costs less per ounce, so find each price per ounce.',
    'The 12-ounce bottle: $3.60 ÷ 12 = $0.30 an ounce.',
    'The 16-ounce bottle: $5.44 ÷ 16 = $0.34 an ounce.',
    '$0.30 is less than $0.34, so the 12-ounce bottle costs less per ounce.',
    'The 12-ounce bottle is the better buy. A bigger size is not always cheaper per ounce.',
  ])
  expect(lines(l)).toEqual(['$3.60 ÷ 12 = $0.30', '$5.44 ÷ 16 = $0.34', '$0.30 is less than $0.34'])
  expect(says(betterBuyLesson('shampoo', 'ounce', [12, 420], [16, 480])).pop()).toBe('The 16-ounce bottle is the better buy.')
  expect(() => betterBuyLesson('shampoo', 'ounce', [12, 360], [16, 480])).toThrow()
  expect(() => betterBuyLesson('shampoo', 'ounce', [12, 365], [16, 480])).toThrow()
})

test('property: the rate written times the amount is the total', () => {
  const kinds = fc.constantFrom<'beef' | 'pay' | 'miles'>('beef', 'pay', 'miles')
  fc.assert(fc.property(fc.integer({ min: 2, max: 12 }), fc.integer({ min: 1, max: 5000 }), kinds, (n, rate, kind) => {
    const l = unitRateLesson(n * rate, n, kind)
    expect(Math.round(Number(fresh(l)[0].replace(/[$,]/g, '')) * 100)).toBe(rate)
    shortSteps(l)
  }))
})

test('unit-rate has three examples', () => {
  expect(lessonFor('unit-rate', 0)).toMatchObject({ title: '$13.50 for 6 pounds' })
  expect(lessonFor('unit-rate', 1)).toMatchObject({ title: 'Better buy: 12 or 16 ounces' })
  expect(lessonFor('unit-rate', 2)).toMatchObject({ title: '234 miles on 9 gallons' })
})
