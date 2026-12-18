import fc from 'fast-check'
import { proportionLesson } from '../../../src/domain/learn/proportion'
import { lessonFor } from '../../../src/domain/learn'
import type { LinesLesson } from '../../../src/domain/learn/types'
import { lines, says, shortSteps } from './fracHelpers'

const fresh = (l: LinesLesson): string => l.steps.flatMap(s => s.line ?? []).filter(p => p.fresh).pop()!.text

test('6 : 5 = 18 : ?: the times number', () => {
  const l = proportionLesson(6, 5, 18, 'times')
  expect(l).toMatchObject({ board: 'lines', skillId: 'proportion', title: '6 : 5 = 18 : ?' })
  expect(says(l)).toEqual([
    'Find the missing number. 6 to 5 is the same ratio as 18 to the missing number.',
    'Look at the first numbers. 6 became 18, and 6 × 3 = 18. So the times number is 3.',
    'Do the same to the second number. 5 × 3 = 15.',
    'Write 15 in place of the question mark: 6 : 5 = 18 : 15.',
    '6 : 5 = 18 : 15. Both numbers were multiplied by 3.',
  ])
  expect(lines(l)).toEqual(['6 : 5 = 18 : ?', '6 × 3 = 18', '5 × 3 = 15', '6 : 5 = 18 : 15'])
  shortSteps(l)
})

test('4 : 12 = 9 : ?: find how many go with 1 first', () => {
  const l = proportionLesson(4, 12, 9, 'one')
  expect(says(l).slice(1)).toEqual([
    'Find how many go with 1 first. 12 ÷ 4 = 3, so each 1 goes with 3.',
    'The third number is 9, so multiply it by 3. 9 × 3 = 27.',
    'Write 27 in place of the question mark: 4 : 12 = 9 : 27.',
    '4 : 12 = 9 : 27. The second number is always 3 times the first.',
  ])
  expect(lines(l)).toEqual(['4 : 12 = 9 : ?', '12 ÷ 4 = 3', '9 × 3 = 27', '4 : 12 = 9 : 27'])
})

test('8 : 5 = 12 : ?: cross-multiply, then divide, for a decimal answer', () => {
  const l = proportionLesson(8, 5, 12, 'cross')
  expect(says(l).slice(1)).toEqual([
    'Write each ratio as a fraction, with the first number on top.',
    'Cross-multiply: 8 times the missing number equals 5 × 12, which is 60.',
    'Divide by 8 to find the missing number. 60 ÷ 8 = 7.5.',
    'Write 7.5 in place of the question mark: 8 : 5 = 12 : 7.5.',
    '8 : 5 = 12 : 7.5. Cross-multiplying works for any numbers, even when the answer is a decimal.',
  ])
  expect(lines(l)).toEqual(['8 : 5 = 12 : ?', '8/5 = 12 over ?', '8 × ? = 5 × 12 = 60', '? = 60 ÷ 8 = 7.5', '8 : 5 = 12 : 7.5'])
  shortSteps(l)
})

test('a method that does not fit the numbers is refused', () => {
  expect(() => proportionLesson(4, 5, 10, 'times')).toThrow()
  expect(() => proportionLesson(4, 10, 6, 'one')).toThrow()
  expect(() => proportionLesson(3, 1, 1, 'cross')).toThrow()
})

test('property: every method writes b × c ÷ a', () => {
  fc.assert(fc.property(fc.integer({ min: 2, max: 9 }), fc.integer({ min: 2, max: 15 }), fc.integer({ min: 2, max: 6 }), (a, b, k) => {
    const t = proportionLesson(a, b, a * k, 'times')
    expect(Number(fresh(t))).toBe(b * k)
    const o = proportionLesson(a, a * k, b, 'one')
    expect(Number(fresh(o))).toBe(b * k)
    if ((b * k * 100) % a === 0) expect(Number(fresh(proportionLesson(a, b, k, 'cross')))).toBeCloseTo((b * k) / a, 9)
    for (const l of [t, o]) shortSteps(l)
  }))
})

test('proportion has three examples, one method each', () => {
  expect([0, 1, 2].map(n => lessonFor('proportion', n)!.title)).toEqual(['6 : 5 = 18 : ?', '4 : 12 = 9 : ?', '8 : 5 = 12 : ?'])
})
