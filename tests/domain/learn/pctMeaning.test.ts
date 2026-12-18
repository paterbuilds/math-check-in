import fc from 'fast-check'
import { pctBarLesson, pctGridLesson, pctMoneyLesson } from '../../../src/domain/learn/pctMeaning'
import { lessonFor } from '../../../src/domain/learn'
import type { LinesLesson } from '../../../src/domain/learn/types'
import { lastBars, lines, says, shortSteps } from './fracHelpers'

const fresh = (l: LinesLesson): string => l.steps.flatMap(s => s.line ?? []).filter(p => p.fresh).pop()!.text

test('35% on a hundred grid, on the chart board', () => {
  const l = pctGridLesson(35)
  expect(l).toMatchObject({ board: 'chart', skillId: 'pct-meaning', title: '35% on a hundred grid' })
  expect(l.steps).toEqual([
    { say: 'A percent is a number out of 100. The square is one whole, cut into 100 small squares.', grid: 0 },
    { say: 'Shade 35 small squares, one column at a time.', grid: 35 },
    { say: '35 out of 100 squares are shaded. Percent means out of 100, so that is 35%.', note: '35 out of 100 = 35%' },
    { say: '35% of the square is shaded.' },
  ])
  expect(pctGridLesson(1).steps[1].say).toBe('Shade 1 small square, one column at a time.')
  expect(() => pctGridLesson(0)).toThrow()
  expect(() => pctGridLesson(101)).toThrow()
})

test('2 of 5 parts: a fraction, then make the bottom 100', () => {
  const l = pctBarLesson(2, 5)
  expect(l).toMatchObject({ board: 'lines', skillId: 'pct-meaning', title: '2/5 of a bar as a percent' })
  expect(says(l)).toEqual([
    'The bar is cut into 5 equal parts and 2 are shaded. As a fraction, that is 2/5 of the bar.',
    'A percent is out of 100, so make the bottom number 100. 5 × 20 = 100, so multiply the top and bottom by 20.',
    '2 × 20 = 40. So 2/5 is the same as 40/100, 40 out of 100.',
    '40 out of 100 is 40%.',
    '2/5 of the bar is shaded. That is 40%.',
  ])
  expect(lines(l)).toEqual(['2/5', '2 × 20 over 5 × 20', '40/100', '40%'])
  expect(lastBars(l)).toEqual([{ parts: 5, shaded: 2 }])
  expect(says(pctBarLesson(1, 4))[0]).toBe('The bar is cut into 4 equal parts and 1 is shaded. As a fraction, that is 1/4 of the bar.')
  expect(() => pctBarLesson(1, 3)).toThrow()
  expect(() => pctBarLesson(5, 5)).toThrow()
})

test('8% sales tax: 8 cents on every dollar', () => {
  const l = pctMoneyLesson(8, 20)
  expect(l.title).toBe('What 8% sales tax means')
  expect(says(l)).toEqual([
    'What does 8% sales tax mean? Percent means out of 100, so 8% means 8 out of every 100.',
    'A dollar is 100 cents. So 8% tax is 8 cents on every $1.00 you spend.',
    'On $20.00, that is 20 × 8 cents = 160 cents, which is $1.60.',
    '8% sales tax means 8 cents on every dollar. On $20.00, the tax is $1.60.',
  ])
  expect(lines(l)).toEqual(['8%', '8 cents on every $1.00', '20 × 8 cents = $1.60'])
  shortSteps(l)
})

test('property: the percent written is the part out of 100', () => {
  fc.assert(fc.property(fc.constantFrom(2, 4, 5, 10), fc.integer({ min: 1, max: 9 }), fc.integer({ min: 2, max: 30 }), fc.integer({ min: 2, max: 99 }), (parts, s, p, dollars) => {
    if (s >= parts) return
    const l = pctBarLesson(s, parts)
    expect(fresh(l)).toBe(`${(s * 100) / parts}%`)
    shortSteps(l)
    const m = pctMoneyLesson(p, dollars)
    expect(Math.round(Number(fresh(m).replace(/[$,]/g, '')) * 100)).toBe(p * dollars)
    shortSteps(m)
  }))
})

test('pct-meaning has three examples, the grid first', () => {
  expect([0, 1, 2].map(n => lessonFor('pct-meaning', n)!.title)).toEqual(['35% on a hundred grid', '2/5 of a bar as a percent', 'What 8% sales tax means'])
})
