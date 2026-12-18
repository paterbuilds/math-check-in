import fc from 'fast-check'
import { fracUnlikeLesson } from '../../../src/domain/learn/fracUnlike'
import { gcd } from '../../../src/domain/learn/fracSimplify'
import { lessonFor } from '../../../src/domain/learn'
import type { Pair } from '../../../src/domain/learn/fracCompare'
import type { LinesLesson } from '../../../src/domain/learn/types'
import { lastBars, lastLine, lines, says, shortSteps, worth } from './fracHelpers'

test('3/4 + 1/8: only 3/4 changes, then add the tops', () => {
  const l = fracUnlikeLesson([3, 4], '+', [1, 8])
  expect(l).toMatchObject({ board: 'lines', skillId: 'frac-add-sub-unlike', title: '3/4 + 1/8' })
  expect(says(l)).toEqual([
    'What is 3/4 + 1/8? The bottom numbers are different, so the parts are different sizes. Make the bottom numbers match first.',
    'Find the smallest number both bottom numbers go into. 4 goes into 8, so the common bottom number is 8.',
    'Only 3/4 has to change. 8 is 4 × 2, so multiply its top and bottom by 2. 3 × 2 = 6 and 4 × 2 = 8.',
    'Write the problem again with 6/8 in place of 3/4. It is the same amount.',
    'Now the bottom numbers match. Add the top numbers. 6 + 1 = 7. The bottom number stays 8.',
    '3/4 + 1/8 = 7/8.',
  ])
  expect(lines(l)).toEqual(['3/4 + 1/8', '3/4 = 3 × 2 over 4 × 2 = 6/8', '6/8 + 1/8', '7/8'])
  expect(l.steps[2].note).toBe(true)
  // Two bars, then 3/4 cut into eighths, then one bar with the added part striped.
  expect(l.steps.filter(s => s.bars).map(s => s.bars!.map(b => [b.parts, b.shaded, b.striped ?? 0]))).toEqual([
    [[4, 3, 0], [8, 1, 0]], [[8, 6, 0], [8, 1, 0]], [[8, 6, 1]],
  ])
})

test('5/6 − 1/4: count by 6 to find 12, and both fractions change', () => {
  const l = fracUnlikeLesson([5, 6], '−', [1, 4])
  expect(says(l)).toEqual([
    'What is 5/6 − 1/4? The bottom numbers are different, so the parts are different sizes. Make the bottom numbers match first.',
    'Find the smallest number both bottom numbers go into. Count by 6: 6, 12. 4 goes into 12, so the common bottom number is 12.',
    'Change 5/6. 12 is 6 × 2, so multiply its top and bottom by 2. 5 × 2 = 10 and 6 × 2 = 12.',
    'Now 1/4. 12 is 4 × 3, so multiply its top and bottom by 3. 1 × 3 = 3 and 4 × 3 = 12.',
    'Write the problem again with 10/12 and 3/12. They are the same amounts.',
    'Now the bottom numbers match. Subtract the top numbers. 10 − 3 = 7. The bottom number stays 12.',
    '5/6 − 1/4 = 7/12.',
  ])
  expect(lastBars(l)).toEqual([{ parts: 12, shaded: 10, crossed: 3 }])
})

test('2/3 + 3/5 goes over one whole and has no bars (15 parts is too many)', () => {
  const l = fracUnlikeLesson([2, 3], '+', [3, 5])
  expect(lines(l)).toEqual(['2/3 + 3/5', '2/3 = 2 × 5 over 3 × 5 = 10/15', '3/5 = 3 × 3 over 5 × 3 = 9/15', '10/15 + 9/15', '19/15', '1 4/15'])
  expect(says(l)[6]).toBe('19/15 is more than 1 whole. 15/15 make 1 whole, and 19 − 15 = 4 more are left.')
  expect(l.steps.some(s => s.bars)).toBe(false)
})

test('multiplying the two bottom numbers: 3/4 + 1/6 over 24, then simplest form', () => {
  const l = fracUnlikeLesson([3, 4], '+', [1, 6], 'multiply')
  expect(says(l)[1]).toBe('Another way that always works: multiply the two bottom numbers. 4 × 6 = 24. Use 24 as the common bottom number.')
  expect(says(l)[2]).toBe('Change 3/4. 24 is 4 × 6, so multiply its top and bottom by 6. 3 × 6 = 18 and 4 × 6 = 24.')
  expect(lines(l)).toEqual(['3/4 + 1/6', '3/4 = 3 × 6 over 4 × 6 = 18/24', '1/6 = 1 × 4 over 6 × 4 = 4/24', '18/24 + 4/24', '22/24', '11/12'])
  expect(says(l).slice(-2)).toEqual(['2 goes into both 22 and 24. Divide both by 2 to get the simplest form.', '3/4 + 1/6 = 11/12.'])
})

test('a long count is cut short, and matching bottoms or a negative answer are refused', () => {
  expect(says(fracUnlikeLesson([5, 9], '+', [7, 12]))[1]).toBe('Find the smallest number both bottom numbers go into. Count by 12: 12, 24, 36. 9 goes into 36, so the common bottom number is 36.')
  expect(says(fracUnlikeLesson([2, 7], '+', [4, 9]))[1]).toBe('Find the smallest number both bottom numbers go into. Count by 9: 9, 18, 27, and so on up to 63. 7 goes into 63, so the common bottom number is 63.')
  expect(() => fracUnlikeLesson([1, 4], '+', [3, 4])).toThrow()
  expect(() => fracUnlikeLesson([1, 4], '−', [1, 2])).toThrow()
  // 1/2 + 1/2 style answers of exactly 1 are written as 1.
  expect(lastLine(fracUnlikeLesson([1, 2], '+', [2, 4]))).toEqual([{ text: '1', fresh: true }])
})

test('property: the answer on the board is the sum or difference, in simplest form', () => {
  const one = fc.integer({ min: 2, max: 12 }).chain(d => fc.tuple(fc.integer({ min: 1, max: d - 1 }), fc.constant(d)))
  fc.assert(fc.property(one, one, fc.constantFrom('+', '−'), fc.constantFrom('lcd', 'multiply'), (a: Pair, b: Pair, op: '+' | '−', method: 'lcd' | 'multiply') => {
    fc.pre(a[1] !== b[1])
    const [x, y] = op === '−' && a[0] * b[1] < b[0] * a[1] ? [b, a] : [a, b]
    fc.pre(op === '+' || x[0] * y[1] !== y[0] * x[1])
    const l = fracUnlikeLesson(x, op, y, method)
    const want = op === '+' ? x[0] / x[1] + y[0] / y[1] : x[0] / x[1] - y[0] / y[1]
    const ans = lastLine(l)[0]
    expect(worth(ans)).toBeCloseTo(want, 9)
    if (ans.num !== undefined) expect(gcd(Number(ans.num), Number(ans.den))).toBe(1)
    // Every side line keeps the fraction's worth.
    for (const s of l.steps.filter(t => t.note)) {
      const f = s.line!.filter(p => p.num !== undefined && /^\d+$/.test(p.num))
      expect(worth(f[1])).toBeCloseTo(worth(f[0]), 9)
    }
    expect(lines(l)[0]).toBe(`${x[0]}/${x[1]} ${op} ${y[0]}/${y[1]}`)
    shortSteps(l)
  }))
})

test('frac-add-sub-unlike has four examples, the last multiplying the bottom numbers', () => {
  const four = [0, 1, 2, 3].map(k => lessonFor('frac-add-sub-unlike', k) as LinesLesson)
  expect(four.map(l => l.title)).toEqual(['3/4 + 1/8', '5/6 − 1/4', '2/3 + 3/5', '3/4 + 1/6'])
  expect(says(four[3])[1]).toContain('multiply the two bottom numbers')
  four.forEach(shortSteps)
})
