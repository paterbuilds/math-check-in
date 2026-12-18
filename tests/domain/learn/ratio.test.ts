import fc from 'fast-check'
import { equalRatioLesson, ratioPartsLesson, ratioTableLesson } from '../../../src/domain/learn/ratio'
import { lessonFor } from '../../../src/domain/learn'
import type { LinesLesson } from '../../../src/domain/learn/types'
import { lastBars, lines, says, shortSteps } from './fracHelpers'

test('rice to water 2 : 3: a bar of 5 parts, then each as a fraction of the mix', () => {
  const l = ratioPartsLesson(2, 3, 'rice')
  expect(l).toMatchObject({ board: 'lines', skillId: 'ratio-meaning', title: 'Rice to water, 2 : 3' })
  expect(says(l)).toEqual([
    'A recipe uses 2 cups of rice for every 3 cups of water. The ratio of rice to water is 2 : 3. Solid parts are rice, striped parts are water.',
    'Each part is 1 cup. 2 parts are rice and 3 parts are water, so the whole mix is 2 + 3 = 5 parts.',
    'Rice is 2 of the 5 parts. So rice is 2/5 of the whole mix.',
    'Water is the other 3 of the 5 parts. So water is 3/5 of the mix.',
    'The ratio of rice to water is 2 : 3. Rice is 2/5 of the mix and water is 3/5.',
  ])
  expect(lines(l)).toEqual(['2 : 3', '2 + 3 = 5', 'Rice = 2/5 of the mix', 'Water = 3/5 of the mix'])
  expect(l.steps.slice(1, 4).every(s => s.note)).toBe(true)
  expect(lastBars(l)).toEqual([{ parts: 5, shaded: 2, striped: 3 }])
  shortSteps(l)
})

test('one part of a kind is said in the singular, and a bar is never over 12 parts', () => {
  const l = ratioPartsLesson(1, 4, 'concrete')
  expect(says(l)[1]).toBe('Each part is 1 bucket. 1 part is cement and 4 parts are sand, so the whole mix is 1 + 4 = 5 parts.')
  expect(() => ratioPartsLesson(5, 8, 'rice')).toThrow()
  expect(() => ratioPartsLesson(0, 3, 'rice')).toThrow()
})

test('4 : 5 = ? : 20: find the times number, do the same to the other number', () => {
  const l = equalRatioLesson(4, 5, 20)
  expect(l.title).toBe('4 : 5 = ? : 20')
  expect(says(l)).toEqual([
    'Find the missing number. 4 to 5 is the same ratio as the missing number to 20. Equal ratios multiply both numbers by the same number.',
    '5 became 20, and 5 × 4 = 20. So the times number is 4.',
    'Do the same to the other number. 4 × 4 = 16.',
    'Write 16 in place of the question mark: 4 : 5 = 16 : 20.',
    '4 : 5 = 16 : 20. Both numbers were multiplied by 4.',
  ])
  expect(lines(l)).toEqual(['4 : 5 = ? : 20', '5 × 4 = 20', '4 × 4 = 16', '4 : 5 = 16 : 20'])
  shortSteps(l)
})

test('equal ratios can go smaller: divide both numbers', () => {
  const l = equalRatioLesson(12, 18, 6)
  expect(says(l)[1]).toBe('18 became 6, and 18 ÷ 3 = 6. So divide by 3.')
  expect(says(l)[2]).toBe('Do the same to the other number. 12 ÷ 3 = 4.')
  expect(lines(l).pop()).toBe('12 : 18 = 4 : 6')
  expect(() => equalRatioLesson(4, 5, 12)).toThrow()
})

test('a ratio table: the times number from the blank column, then the blank', () => {
  const l = ratioTableLesson(3, 2, [1, 2, 5], { col: 2, row: 1 }, ['flour', 'milk'])
  expect(says(l)).toEqual([
    'The table shows cups of flour and cups of milk in the same ratio. The flour row is 3, 6 and 15.',
    'The milk row is 2, 4 and a blank. Find the number that goes in the blank.',
    'The first column is 3 cups of flour to 2 cups of milk. In the blank column, flour is 15, and 3 × 5 = 15.',
    'Milk is multiplied by the same number. 2 × 5 = 10.',
    'The blank is 10. 10 cups of milk go with 15 cups of flour, the same ratio as 3 : 2.',
  ])
  expect(lines(l)).toEqual(['Flour: 3, 6, 15', 'Milk: 2, 4, ?', '3 × 5 = 15', '2 × 5 = 10'])
  expect(l.steps.filter(s => s.line).every(s => s.note)).toBe(true)
  const top = ratioTableLesson(2, 7, [1, 3, 4], { col: 1, row: 0 }, ['flour', 'milk'])
  expect(lines(top).slice(0, 2)).toEqual(['Flour: 2, ?, 8', 'Milk: 7, 21, 28'])
  expect(says(top).pop()).toBe('The blank is 6. 6 cups of flour go with 21 cups of milk, the same ratio as 2 : 7.')
  expect(() => ratioTableLesson(3, 2, [1, 2], { col: 0, row: 0 }, ['flour', 'milk'])).toThrow()
})

const fresh = (l: LinesLesson): string => l.steps.flatMap(s => s.line ?? []).filter(p => p.fresh).pop()!.text

test('property: the number written is the one that keeps the ratio', () => {
  fc.assert(fc.property(fc.integer({ min: 1, max: 12 }), fc.integer({ min: 1, max: 12 }), fc.integer({ min: 2, max: 9 }), (a, b, k) => {
    const l = equalRatioLesson(a, b, b * k)
    expect(Number(fresh(l))).toBe(a * k)
    shortSteps(l)
    const t = ratioTableLesson(a, b, [1, k, k + 1], { col: 2, row: (a + k) % 2 as 0 | 1 }, ['flour', 'milk'])
    expect(Number(fresh(t))).toBe(((a + k) % 2 === 0 ? a : b) * (k + 1))
    shortSteps(t)
    if (a + b <= 12) {
      const p = ratioPartsLesson(a, b, 'rice')
      expect(lastBars(p)).toEqual([{ parts: a + b, shaded: a, striped: b }])
      shortSteps(p)
    }
  }))
})

test('ratio-meaning has three examples, the bar picture first', () => {
  expect(lessonFor('ratio-meaning', 0)).toMatchObject({ title: 'Rice to water, 2 : 3' })
  expect(lessonFor('ratio-meaning', 1)).toMatchObject({ board: 'lines', skillId: 'ratio-meaning' })
  expect(lessonFor('ratio-meaning', 3)).toEqual(lessonFor('ratio-meaning', 0))
})
