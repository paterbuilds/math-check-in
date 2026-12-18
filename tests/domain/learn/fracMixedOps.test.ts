import fc from 'fast-check'
import { mixedAddSubLesson, type Mixed } from '../../../src/domain/learn/fracMixedOps'
import { gcd } from '../../../src/domain/learn/fracSimplify'
import { lessonFor } from '../../../src/domain/learn'
import type { LinesLesson } from '../../../src/domain/learn/types'
import { lastLine, lines, says, shortSteps, worth } from './fracHelpers'

test('2 3/5 + 1 4/5: wholes and fractions apart, then the extra whole', () => {
  const l = mixedAddSubLesson([2, 3, 5], '+', [1, 4, 5])
  expect(l).toMatchObject({ board: 'lines', skillId: 'frac-add-sub-mixed', title: '2 3/5 + 1 4/5' })
  expect(says(l)).toEqual([
    'What is 2 3/5 + 1 4/5? Work on the whole numbers and the fractions apart.',
    'Add the whole numbers: 2 + 1 = 3. Add the fractions: 3/5 + 4/5 = 7/5.',
    '7/5 is more than 1 whole. 5/5 make 1 whole, so 3 7/5 = 4 2/5.',
    '2 3/5 + 1 4/5 = 4 2/5.',
  ])
  expect(lines(l)).toEqual(['2 3/5 + 1 4/5', '3 7/5', '4 2/5'])
})

test('1 1/2 + 2 2/3: the bottom numbers are matched first', () => {
  const l = mixedAddSubLesson([1, 1, 2], '+', [2, 2, 3])
  expect(says(l)).toEqual([
    'What is 1 1/2 + 2 2/3? Work on the whole numbers and the fractions apart. The bottom numbers are different, so make them match first.',
    'Find the smallest number both bottom numbers go into. Count by 3: 3, 6. 2 goes into 6, so the common bottom number is 6.',
    'Change 1/2. 6 is 2 × 3, so multiply its top and bottom by 3. 1 × 3 = 3 and 2 × 3 = 6.',
    'Now 2/3. 6 is 3 × 2, so multiply its top and bottom by 2. 2 × 2 = 4 and 3 × 2 = 6.',
    'Write the problem again with 1 3/6 and 2 4/6.',
    'Add the whole numbers: 1 + 2 = 3. Add the fractions: 3/6 + 4/6 = 7/6.',
    '7/6 is more than 1 whole. 6/6 make 1 whole, so 3 7/6 = 4 1/6.',
    '1 1/2 + 2 2/3 = 4 1/6.',
  ])
  expect(lines(l)).toEqual(['1 1/2 + 2 2/3', '1/2 = 1 × 3 over 2 × 3 = 3/6', '2/3 = 2 × 2 over 3 × 2 = 4/6', '1 3/6 + 2 4/6', '3 7/6', '4 1/6'])
  expect(says(mixedAddSubLesson([1, 1, 2], '+', [2, 1, 4]))[3]).toBe('Write the problem again with 1 2/4 in place of 1 1/2.')
})

test('3 1/4 − 1 3/4: take 1 whole from the 3 (no bars: 4 narrow bars would wrap)', () => {
  const l = mixedAddSubLesson([3, 1, 4], '−', [1, 3, 4])
  expect(says(l)).toEqual([
    'What is 3 1/4 − 1 3/4? Work on the whole numbers and the fractions apart.',
    '1/4 is less than 3/4, so take 1 whole from the 3. 1 whole is 4/4, and 4/4 + 1/4 = 5/4. So 3 1/4 = 2 5/4.',
    'Subtract the whole numbers: 2 − 1 = 1. Subtract the fractions: 5/4 − 3/4 = 2/4.',
    '2 goes into both 2 and 4. Divide both by 2 to get the simplest form.',
    '3 1/4 − 1 3/4 = 1 1/2.',
  ])
  expect(lines(l)).toEqual(['3 1/4 − 1 3/4', '3 1/4 = 2 5/4', '1 2/4', '1 1/2'])
  expect(l.steps[1].note).toBe(true)
  expect(l.steps.some(s => s.bars)).toBe(false)
  // 2 1/4 − 1 3/4 has the picture: the second whole is cut into fourths.
  const p = mixedAddSubLesson([2, 1, 4], '−', [1, 3, 4])
  expect(p.steps.filter(s => s.bars).map(s => s.bars!.map(b => [b.parts, b.shaded]))).toEqual([[[1, 1], [1, 1], [4, 1]], [[1, 1], [4, 4], [4, 1]]])
  expect(lines(p)).toEqual(['2 1/4 − 1 3/4', '2 1/4 = 1 5/4', '2/4', '1/2'])
  expect(says(p)[2]).toBe('Subtract the whole numbers: 1 − 1 = 0. Subtract the fractions: 5/4 − 3/4 = 2/4.')
})

test('changing to improper fractions first: 3 1/5 − 1 3/5', () => {
  const l = mixedAddSubLesson([3, 1, 5], '−', [1, 3, 5], 'improper')
  expect(says(l)).toEqual([
    'What is 3 1/5 − 1 3/5? Another way: change both to improper fractions first.',
    'Change 3 1/5. Multiply the whole number by the bottom number, then add the top. 3 × 5 + 1 = 16, so it is 16/5.',
    'Now 1 3/5. 1 × 5 + 3 = 8, so it is 8/5.',
    'Write the problem again with the improper fractions.',
    'The bottom numbers match. Subtract the top numbers. 16 − 8 = 8. The bottom number stays 5.',
    '8/5 is more than 1 whole. 8 ÷ 5 = 1 with 3 left over, so it is 1 3/5.',
    '3 1/5 − 1 3/5 = 1 3/5.',
  ])
  expect(lines(l)).toEqual(['3 1/5 − 1 3/5', '3 1/5 = 16/5', '1 3/5 = 8/5', '16/5 − 8/5', '8/5', '1 3/5'])
  expect(() => mixedAddSubLesson([3, 1, 5], '−', [1, 1, 2], 'improper')).toThrow()
})

test('answers that are whole numbers, under 1 whole, or exactly a new whole', () => {
  expect(lastLine(mixedAddSubLesson([3, 1, 2], '−', [1, 1, 2]))).toEqual([{ text: '2', fresh: true }])
  expect(lines(mixedAddSubLesson([3, 1, 4], '−', [2, 3, 4]))).toEqual(['3 1/4 − 2 3/4', '3 1/4 = 2 5/4', '2/4', '1/2'])
  const one = mixedAddSubLesson([2, 2, 5], '+', [1, 3, 5])
  expect(says(one)[2]).toBe('5/5 is 1 whole, so 3 5/5 = 4.')
  expect(lastLine(one)).toEqual([{ text: '4', fresh: true }])
  expect(lastLine(mixedAddSubLesson([4, 1, 3], '−', [1, 1, 3], 'improper'))).toEqual([{ text: '3', fresh: true }])
  expect(() => mixedAddSubLesson([1, 1, 2], '−', [2, 1, 2])).toThrow()
})

test('property: the answer on the board is right and in simplest form, both ways', () => {
  const mixed = fc.tuple(fc.integer({ min: 1, max: 9 }), fc.integer({ min: 2, max: 12 })).chain(([w, d]) => fc.tuple(fc.constant(w), fc.integer({ min: 1, max: d - 1 }), fc.constant(d)))
  const worthOf = ([w, n, d]: Mixed): number => w + n / d
  fc.assert(fc.property(mixed, mixed, fc.constantFrom('+', '−'), fc.boolean(), (a: Mixed, b: Mixed, op: '+' | '−', improper: boolean) => {
    const [x, y] = op === '−' && worthOf(a) < worthOf(b) ? [b, a] : [a, b]
    fc.pre(op === '+' || worthOf(x) > worthOf(y))
    const yy: Mixed = improper ? [y[0], Math.min(y[1], x[2] - 1), x[2]] : y
    fc.pre(op === '+' || worthOf(x) > worthOf(yy))
    const l = mixedAddSubLesson(x, op, yy, improper ? 'improper' : 'apart')
    const want = op === '+' ? worthOf(x) + worthOf(yy) : worthOf(x) - worthOf(yy)
    const ans = lastLine(l)[0]
    expect(worth(ans)).toBeCloseTo(want, 9)
    if (ans.num !== undefined) {
      expect(gcd(Number(ans.num), Number(ans.den))).toBe(1)
      expect(Number(ans.num)).toBeLessThan(Number(ans.den))
    }
    shortSteps(l)
  }))
})

test('frac-add-sub-mixed has four examples, the last changing to improper fractions', () => {
  const four = [0, 1, 2, 3].map(k => lessonFor('frac-add-sub-mixed', k) as LinesLesson)
  expect(four.map(l => l.title)).toEqual(['2 3/5 + 1 4/5', '1 1/2 + 2 2/3', '2 1/4 − 1 3/4', '3 1/5 − 1 3/5'])
  four.forEach(shortSteps)
})
