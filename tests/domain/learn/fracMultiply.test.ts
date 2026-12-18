import fc from 'fast-check'
import { fracMultiplyLesson } from '../../../src/domain/learn/fracMultiply'
import { gcd } from '../../../src/domain/learn/fracSimplify'
import { lessonFor } from '../../../src/domain/learn'
import type { Pair } from '../../../src/domain/learn/fracCompare'
import type { LinesLesson } from '../../../src/domain/learn/types'
import { lastLine, lines, says, shortSteps, worth } from './fracHelpers'

test('3/4 × 2/5: top times top, bottom times bottom, then simplest form', () => {
  const l = fracMultiplyLesson([3, 4], [2, 5])
  expect(l).toMatchObject({ board: 'lines', skillId: 'frac-multiply', title: '3/4 × 2/5' })
  expect(says(l)).toEqual([
    'What is 3/4 × 2/5? Multiply the top numbers, and multiply the bottom numbers.',
    'Top times top: 3 × 2 = 6. Bottom times bottom: 4 × 5 = 20.',
    'Write 6 on top and 20 on the bottom.',
    '2 goes into both 6 and 20. Divide both by 2 to get the simplest form.',
    '3/4 × 2/5 = 3/10.',
  ])
  expect(lines(l)).toEqual(['3/4 × 2/5', '3 × 2 over 4 × 5', '6/20', '3/10'])
})

test('4 × 2/3: the whole number is written over 1, and the answer is a mixed number', () => {
  const l = fracMultiplyLesson(4, [2, 3])
  expect(says(l)).toEqual([
    'What is 4 × 2/3? Write 4 as a fraction first.',
    '4 is 4 wholes, so it is 4/1.',
    'Now multiply the top numbers, and multiply the bottom numbers. Top times top: 4 × 2 = 8. Bottom times bottom: 1 × 3 = 3.',
    'Write 8 on top and 3 on the bottom.',
    '8/3 is more than 1 whole. 8 ÷ 3 = 2 with 2 left over, so it is 2 2/3.',
    '4 × 2/3 = 2 2/3.',
  ])
  expect(lines(l)).toEqual(['4 × 2/3', '4/1 × 2/3', '4 × 2 over 1 × 3', '8/3', '2 2/3'])
  expect(lines(fracMultiplyLesson([5, 6], 3))).toEqual(['5/6 × 3', '5/6 × 3/1', '5 × 3 over 6 × 1', '15/6', '2 3/6', '2 1/2'])
})

test('dividing first: 2/3 × 9/10', () => {
  const l = fracMultiplyLesson([2, 3], [9, 10], 'cancel')
  expect(says(l)).toEqual([
    'What is 2/3 × 9/10? Before multiplying, look for a number that goes into a top and a bottom. Dividing first keeps the numbers small.',
    '2 goes into the top 2 and the bottom 10. 2 ÷ 2 = 1 and 10 ÷ 2 = 5.',
    '3 goes into the top 9 and the bottom 3. 9 ÷ 3 = 3 and 3 ÷ 3 = 1.',
    'Now multiply. Top times top: 1 × 3 = 3. Bottom times bottom: 1 × 5 = 5.',
    'Write 3 on top and 5 on the bottom.',
    '2/3 × 9/10 = 3/5.',
  ])
  expect(lines(l)).toEqual(['2/3 × 9/10', '1/3 × 9/5', '1/1 × 3/5', '1 × 3 over 1 × 5', '3/5'])
  expect(() => fracMultiplyLesson([2, 3], [4, 5], 'cancel')).toThrow()
})

test('property: the answer on the board is the product in simplest form', () => {
  const proper = fc.integer({ min: 2, max: 12 }).chain(d => fc.tuple(fc.integer({ min: 1, max: d - 1 }), fc.constant(d)))
  const side = fc.oneof(proper, fc.integer({ min: 2, max: 9 }))
  fc.assert(fc.property(side, side, fc.boolean(), (a: Pair | number, b: Pair | number, cancel: boolean) => {
    fc.pre(typeof a !== 'number' || typeof b !== 'number')
    const v = (x: Pair | number): number => (typeof x === 'number' ? x : x[0] / x[1])
    let l: LinesLesson
    try { l = fracMultiplyLesson(a, b, cancel ? 'cancel' : 'multiply') } catch (e) { if (cancel) return; throw e }
    const ans = lastLine(l)[0]
    expect(worth(ans)).toBeCloseTo(v(a) * v(b), 9)
    if (ans.num !== undefined) {
      expect(gcd(Number(ans.num), Number(ans.den))).toBe(1)
      expect(Number(ans.num)).toBeLessThan(Number(ans.den))
    }
    shortSteps(l)
  }))
})

test('frac-multiply has three examples, the last dividing first', () => {
  const three = [0, 1, 2].map(k => lessonFor('frac-multiply', k) as LinesLesson)
  expect(three.map(l => l.title)).toEqual(['3/4 × 2/5', '4 × 2/3', '2/3 × 9/10'])
  three.forEach(shortSteps)
})
