import fc from 'fast-check'
import { fracOfAmountLesson } from '../../../src/domain/learn/fracAmount'
import { lessonFor } from '../../../src/domain/learn'
import type { LinesLesson } from '../../../src/domain/learn/types'
import { lastBars, lastFresh, lines, says, shortSteps } from './fracHelpers'

test('3/4 of 20: cut the bar into 4 equal parts, then take 3 of them', () => {
  const l = fracOfAmountLesson(3, 4, 20)
  expect(l).toMatchObject({ board: 'lines', skillId: 'frac-of-amount', title: '3/4 of 20' })
  expect(says(l)).toEqual([
    'Write the problem. The whole bar stands for 20.',
    'The bottom number is 4, so cut 20 into 4 equal parts. 20 ÷ 4 = 5. Each part is 5.',
    'The top number is 3, so take 3 of the parts. 3 × 5 = 15.',
    '3/4 of 20 is 15. Divide by the bottom number, then multiply by the top number.',
  ])
  expect(lines(l)).toEqual(['3/4 of 20', '20 ÷ 4 = 5', '3 × 5 = 15'])
  // The two lines of working are side lines: no "=" is drawn in front of them.
  expect(l.steps.map(s => s.note)).toEqual([undefined, true, true, undefined])
  expect(l.steps.map(s => s.bars)).toEqual([
    [{ parts: 1, shaded: 0, over: '20' }],
    [{ parts: 4, shaded: 0, over: '20', cells: ['5', '5', '5', '5'] }],
    [{ parts: 4, shaded: 3, over: '20', cells: ['5', '5', '5', '5'] }],
    undefined,
  ])
})

test('a big amount is written with a comma, and the amount must divide evenly', () => {
  const l = fracOfAmountLesson(2, 3, 1500)
  expect(l.title).toBe('2/3 of 1,500')
  expect(lines(l)).toEqual(['2/3 of 1,500', '1,500 ÷ 3 = 500', '2 × 500 = 1,000'])
  expect(() => fracOfAmountLesson(3, 4, 22)).toThrow()
  expect(() => fracOfAmountLesson(5, 4, 20)).toThrow()
})

test('property: the last number worked out is the fraction of the amount, and the shaded parts add up to it', () => {
  const arb = fc.integer({ min: 2, max: 12 }).chain(d => fc.tuple(fc.integer({ min: 1, max: d - 1 }), fc.constant(d), fc.integer({ min: 1, max: 400 })))
  fc.assert(fc.property(arb, ([n, d, q]) => {
    const l = fracOfAmountLesson(n, d, d * q)
    expect(lastFresh(l)).toBe((n * (d * q)) / d)
    const bar = lastBars(l)![0]
    expect(bar.cells!.slice(0, bar.shaded).reduce((s, c) => s + Number(c.replace(/,/g, '')), 0)).toBe(n * q)
    shortSteps(l)
  }))
})

test('frac-of-amount has three registered examples', () => {
  expect([0, 1, 2].map(k => lessonFor('frac-of-amount', k)?.title)).toEqual(['3/4 of 20', '2/5 of 60', '5/8 of 240'])
  for (const k of [0, 1, 2]) shortSteps(lessonFor('frac-of-amount', k) as LinesLesson)
})
