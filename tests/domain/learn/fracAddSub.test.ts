import fc from 'fast-check'
import { fracLikeLesson } from '../../../src/domain/learn/fracAddSub'
import { gcd } from '../../../src/domain/learn/fracSimplify'
import { lessonFor } from '../../../src/domain/learn'
import type { LinesLesson } from '../../../src/domain/learn/types'
import { lastBars, lastLine, lines, says, shortSteps, worth } from './fracHelpers'

test('2/8 + 3/8: add the tops, keep the bottom, with the added parts striped on the bar', () => {
  const l = fracLikeLesson(2, 3, 8, '+')
  expect(l).toMatchObject({ board: 'lines', skillId: 'frac-add-sub-like', title: '2/8 + 3/8' })
  expect(says(l)).toEqual([
    'Write the problem. Both bottom numbers are 8, so the parts are the same size.',
    'Add the top numbers. 2 + 3 = 5.',
    'Write 5 on top. The bottom number stays 8: the parts are the same size, there are just more of them.',
    '2/8 + 3/8 = 5/8.',
  ])
  expect(lines(l)).toEqual(['2/8 + 3/8', '2 + 3 over 8', '5/8'])
  expect(l.steps.map(s => s.bars)).toEqual([[{ parts: 8, shaded: 2 }], [{ parts: 8, shaded: 2, striped: 3 }], [{ parts: 8, shaded: 5 }], undefined])
})

test('7/10 − 3/10: the parts taken away are crossed out, and the answer is simplified', () => {
  const l = fracLikeLesson(7, 3, 10, '−')
  expect(says(l)).toEqual([
    'Write the problem. Both bottom numbers are 10, so the parts are the same size.',
    'Subtract the top numbers. 7 − 3 = 4.',
    'Write 4 on top. The bottom number stays 10: the parts are the same size, there are just fewer of them.',
    '2 goes into both 4 and 10. Divide both by 2 to get the simplest form.',
    '7/10 − 3/10 = 2/5.',
  ])
  expect(lines(l)).toEqual(['7/10 − 3/10', '7 − 3 over 10', '4/10', '2/5'])
  expect(l.steps[1].bars).toEqual([{ parts: 10, shaded: 7, crossed: 3 }])
  expect(lastBars(l)).toEqual([{ parts: 10, shaded: 4 }])
})

test('a sum over one whole is written as a mixed number, with no bar; a full bar is 1', () => {
  const over = fracLikeLesson(4, 3, 5, '+')
  expect(says(over).slice(3)).toEqual(['7/5 is more than 1 whole. 5/5 make 1 whole, and 7 − 5 = 2 more are left.', '4/5 + 3/5 = 1 2/5.'])
  expect(lines(over)).toEqual(['4/5 + 3/5', '4 + 3 over 5', '7/5', '1 2/5'])
  expect(lastBars(over)).toBeUndefined()
  const whole = fracLikeLesson(3, 5, 8, '+')
  expect(says(whole).slice(3)).toEqual(['8/8 is all the parts of one whole, so it is 1.', '3/8 + 5/8 = 1.'])
  // Over a whole and not yet in simplest form: both steps.
  expect(lines(fracLikeLesson(5, 7, 8, '+')).slice(2)).toEqual(['12/8', '1 4/8', '1 1/2'])
  expect(() => fracLikeLesson(3, 3, 8, '−')).toThrow()
  expect(() => fracLikeLesson(9, 3, 8, '+')).toThrow()
})

test('property: the last thing written is the sum or difference, in simplest form', () => {
  const arb = fc.integer({ min: 3, max: 12 }).chain(d => fc.tuple(fc.integer({ min: 1, max: d - 1 }), fc.integer({ min: 1, max: d - 1 }), fc.constant(d), fc.constantFrom('+' as const, '−' as const)))
    .filter(([a, b, , op]) => op === '+' || a > b)
  fc.assert(fc.property(arb, ([a, b, d, op]) => {
    const l = fracLikeLesson(a, b, d, op)
    const last = lastLine(l)[0]
    expect(worth(last)).toBeCloseTo((op === '+' ? a + b : a - b) / d, 9)
    if (last.num !== undefined) {
      expect(gcd(Number(last.num), Number(last.den))).toBe(1)
      expect(Number(last.num)).toBeLessThan(Number(last.den))
    }
    shortSteps(l)
  }))
})

test('frac-add-sub-like has three registered examples', () => {
  expect([0, 1, 2].map(k => lessonFor('frac-add-sub-like', k)?.title)).toEqual(['2/8 + 3/8', '7/10 − 3/10', '4/5 + 3/5'])
  for (const k of [0, 1, 2]) shortSteps(lessonFor('frac-add-sub-like', k) as LinesLesson)
})
