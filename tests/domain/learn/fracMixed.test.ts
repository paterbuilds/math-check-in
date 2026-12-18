import fc from 'fast-check'
import { toImproperLesson, toMixedLesson } from '../../../src/domain/learn/fracMixed'
import { lessonFor } from '../../../src/domain/learn'
import type { LinesLesson } from '../../../src/domain/learn/types'
import { lastBars, lastFrac, lines, says, shortSteps } from './fracHelpers'

test('2 3/4 as an improper fraction: the wholes are cut into fourths and every part is counted', () => {
  const l = toImproperLesson(2, 3, 4, true)
  expect(l).toMatchObject({ board: 'lines', skillId: 'frac-mixed-improper', title: '2 3/4 as an improper fraction' })
  expect(says(l)).toEqual([
    'Write the mixed number. It is 2 wholes and 3/4.',
    'Each whole is 4 parts. Multiply the whole number by the bottom number. 2 × 4 = 8 parts in the wholes.',
    'Add the top number, for the parts in the fraction. 8 + 3 = 11.',
    'Write 11 on top. The bottom number stays 4, because the parts are still the same size.',
    '2 3/4 = 11/4.',
  ])
  expect(lines(l)).toEqual(['2 3/4', '2 × 4 = 8', '8 + 3 = 11', '11/4'])
  expect(l.steps.map(s => s.note)).toEqual([undefined, true, true, undefined, undefined])
  // Whole bars first, uncut; then cut and counted; then the count runs on into the last bar.
  expect(l.steps[0].bars).toEqual([{ parts: 1, shaded: 1, narrow: true }, { parts: 1, shaded: 1, narrow: true }, { parts: 4, shaded: 3, narrow: true }])
  expect(l.steps[1].bars).toEqual([
    { parts: 4, shaded: 4, narrow: true, cells: ['1', '2', '3', '4'] },
    { parts: 4, shaded: 4, narrow: true, cells: ['5', '6', '7', '8'] },
    { parts: 4, shaded: 3, narrow: true },
  ])
  expect(l.steps[2].bars![2]).toEqual({ parts: 4, shaded: 3, narrow: true, cells: ['9', '10', '11'] })
})

test('7/3 as a mixed number: divide the top by the bottom', () => {
  const l = toMixedLesson(7, 3, true)
  expect(l.title).toBe('7/3 as a mixed number')
  expect(says(l)).toEqual([
    'Write the fraction. The top is bigger than the bottom, so it is more than 1 whole.',
    '3 parts make 1 whole. Divide the top by the bottom to find the wholes. 7 ÷ 3 = 2, with 1 left over.',
    'Write 2 as the whole number. The 1 left over goes on top, and the bottom number stays 3.',
    '7/3 = 2 1/3.',
  ])
  expect(lines(l)).toEqual(['7/3', '7 ÷ 3 = 2 with 1 left over', '2 1/3'])
  expect(lastBars(l)!.map(b => [b.parts, b.shaded, b.cells])).toEqual([[3, 3, ['1', '2', '3']], [3, 3, ['4', '5', '6']], [3, 1, ['7']]])
})

test('with no picture the steps are the same, and one whole is worded as one', () => {
  expect(says(toImproperLesson(2, 3, 4))).toEqual(says(toImproperLesson(2, 3, 4, true)))
  expect(lastBars(toImproperLesson(3, 2, 5))).toBeUndefined()
  expect(says(toImproperLesson(1, 1, 6)).slice(0, 3)).toEqual([
    'Write the mixed number. It is 1 whole and 1/6.',
    'Each whole is 6 parts. Multiply the whole number by the bottom number. 1 × 6 = 6 parts in the whole.',
    'Add the top number, for the part in the fraction. 6 + 1 = 7.',
  ])
  expect(() => toImproperLesson(2, 5, 4)).toThrow()
  expect(() => toImproperLesson(4, 3, 4, true)).toThrow()
  // A fraction that is a whole number, or under 1, is not a mixed number.
  expect(() => toMixedLesson(8, 4)).toThrow()
  expect(() => toMixedLesson(3, 4)).toThrow()
})

test('property: each way ends at the same amount, and going there and back gives the number you started with', () => {
  const arb = fc.integer({ min: 2, max: 12 }).chain(d => fc.tuple(fc.integer({ min: 1, max: 9 }), fc.integer({ min: 1, max: d - 1 }), fc.constant(d)))
  fc.assert(fc.property(arb, ([w, n, d]) => {
    const up = toImproperLesson(w, n, d, w <= 2 && d <= 5)
    expect(lastFrac(up)).toEqual([0, w * d + n, d])
    const down = toMixedLesson(w * d + n, d, w <= 2 && d <= 5)
    expect(lastFrac(down)).toEqual([w, n, d])
    for (const l of [up, down]) {
      shortSteps(l)
      // The picture shades as many parts as the top of the improper fraction.
      for (const s of l.steps) if (s.bars) expect(s.bars.reduce((sum, b) => sum + (b.parts === 1 ? d : b.shaded), 0)).toBe(w * d + n)
    }
  }))
})

test('frac-mixed-improper has four registered examples: each way with a picture, then each way with bigger numbers', () => {
  const four = [0, 1, 2, 3].map(k => lessonFor('frac-mixed-improper', k) as LinesLesson)
  expect(four.map(l => l.title)).toEqual(['2 3/4 as an improper fraction', '7/3 as a mixed number', '3 2/5 as an improper fraction', '23/6 as a mixed number'])
  expect(four.map(l => lastBars(l) !== undefined)).toEqual([true, true, false, false])
  four.forEach(shortSteps)
})
