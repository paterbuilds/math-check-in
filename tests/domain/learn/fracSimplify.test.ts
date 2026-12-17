import fc from 'fast-check'
import { fracSimplifyLesson, gcd } from '../../../src/domain/learn/fracSimplify'
import { lessonFor } from '../../../src/domain/learn'
import type { LinesLesson } from '../../../src/domain/learn/types'
import { lastFrac, lines, says, shortSteps } from './fracHelpers'

test('12/18 in small steps: divide by 2, then by 3', () => {
  const l = fracSimplifyLesson(12, 18)
  expect(l).toMatchObject({ board: 'lines', skillId: 'frac-simplify', title: '12/18 in simplest form' })
  expect(says(l)).toEqual([
    'Write the fraction. Look for a number that divides both 12 and 18 with nothing left over.',
    'Both 12 and 18 are even, so divide both by 2. 12 ÷ 2 = 6 and 18 ÷ 2 = 9.',
    'Keep going. 3 goes into both 6 and 9, so divide both by 3. 6 ÷ 3 = 2 and 9 ÷ 3 = 3.',
    'Only 1 goes into both 2 and 3, so stop. 12/18 in simplest form is 2/3.',
  ])
  expect(lines(l)).toEqual(['12/18', '12 ÷ 2 over 18 ÷ 2 = 6/9', '6 ÷ 3 over 9 ÷ 3 = 2/3'])
  // The board draws "=" in front of each division, so they are not side lines.
  expect(l.steps.map(s => s.note)).toEqual([undefined, undefined, undefined, undefined])
  expect(l.steps[1].line![4]).toEqual({ text: '', num: '6', den: '9', fresh: true })
})

test('one step with the biggest number that goes into both', () => {
  const l = fracSimplifyLesson(12, 18, [6])
  expect(says(l)).toEqual([
    'Write the fraction. Look for a number that divides both 12 and 18 with nothing left over.',
    'The biggest number that goes into both 12 and 18 is 6, so divide both by 6. 12 ÷ 6 = 2 and 18 ÷ 6 = 3.',
    'Only 1 goes into both 2 and 3, so stop. 12/18 in simplest form is 2/3.',
  ])
  expect(lines(l)).toEqual(['12/18', '12 ÷ 6 over 18 ÷ 6 = 2/3'])
})

test('a simplify lesson refuses a fraction already in simplest form and a number that does not divide both', () => {
  expect(() => fracSimplifyLesson(2, 3)).toThrow()
  expect(() => fracSimplifyLesson(18, 12)).toThrow()
  expect(() => fracSimplifyLesson(12, 18, [4])).toThrow()
  // The numbers given must reach simplest form.
  expect(() => fracSimplifyLesson(12, 18, [2])).toThrow()
})

test('property: both methods end at the fraction divided by its greatest common factor', () => {
  const arb = fc.tuple(fc.integer({ min: 1, max: 11 }), fc.integer({ min: 2, max: 12 }), fc.integer({ min: 2, max: 12 })).filter(([p, q]) => p < q && gcd(p, q) === 1)
  fc.assert(fc.property(arb, ([p, q, k]) => {
    for (const l of [fracSimplifyLesson(p * k, q * k), fracSimplifyLesson(p * k, q * k, [k])]) {
      expect(lastFrac(l)).toEqual([0, p, q])
      // Every line is worth the same as the fraction it started from.
      for (const s of l.steps) for (const f of (s.line ?? []).filter(x => x.num !== undefined && /^\d+$/.test(x.num))) expect(Number(f.num) * q).toBe(Number(f.den) * p)
      shortSteps(l)
    }
  }))
})

test('frac-simplify has three registered examples: two in small steps, one in one step', () => {
  expect([0, 1, 2].map(k => lessonFor('frac-simplify', k)?.title)).toEqual(['12/18 in simplest form', '18/24 in simplest form', '16/40 in simplest form'])
  expect([0, 1, 2].map(k => lessonFor('frac-simplify', k)?.steps.length)).toEqual([4, 4, 3])
  for (const k of [0, 1, 2]) shortSteps(lessonFor('frac-simplify', k) as LinesLesson)
})
