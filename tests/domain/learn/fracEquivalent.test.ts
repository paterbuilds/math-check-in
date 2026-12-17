import fc from 'fast-check'
import { fracEquivalentLesson } from '../../../src/domain/learn/fracEquivalent'
import { lessonFor } from '../../../src/domain/learn'
import type { LinesLesson } from '../../../src/domain/learn/types'
import { lastBars, lastFrac, lines, says, shortSteps } from './fracHelpers'

test('3/4 = ?/12: the bottom was multiplied by 3, so multiply the top by 3', () => {
  const l = fracEquivalentLesson(3, 4, 12)
  expect(l).toMatchObject({ board: 'lines', skillId: 'frac-equivalent', title: '3/4 = ?/12' })
  expect(says(l)).toEqual([
    'Write the problem. The two fractions must be the same amount. Find the missing top number.',
    'Look at the bottom numbers. 4 times what is 12? 4 × 3 = 12, so the bottom was multiplied by 3.',
    'Do the same to the top, so the amount stays the same. 3 × 3 = 9.',
    'Write 9 on top. Top and bottom were both multiplied by 3.',
    '3/4 = 9/12. Multiply the top and the bottom by the same number and the amount does not change.',
  ])
  expect(lines(l)).toEqual(['3/4 = ? over 12', '4 × 3 = 12', '3 × 3 = 9', '3/4 = 3 × 3 over 4 × 3 = 9/12'])
  // Two bars the same length: the second is cut into 12 from the start and shaded once the top is known.
  expect(l.steps[0].bars).toEqual([
    { parts: 4, shaded: 3, label: { text: '', num: '3', den: '4' } },
    { parts: 12, shaded: 0, label: { text: '', num: '?', den: '12' } },
  ])
  expect(l.steps[1].bars).toBeUndefined()
  expect(l.steps[2].bars![1]).toEqual({ parts: 12, shaded: 9, label: { text: '', num: '9', den: '12' } })
})

test('a bottom number over 12 has no picture, and the new bottom must be a multiple', () => {
  const l = fracEquivalentLesson(5, 8, 40)
  expect(lastBars(l)).toBeUndefined()
  expect(lines(l)[3]).toBe('5/8 = 5 × 5 over 8 × 5 = 25/40')
  expect(() => fracEquivalentLesson(3, 4, 10)).toThrow()
  expect(() => fracEquivalentLesson(3, 4, 4)).toThrow()
})

test('property: the fraction written last has the asked bottom number and is the same amount', () => {
  const arb = fc.integer({ min: 2, max: 12 }).chain(d => fc.tuple(fc.integer({ min: 1, max: d - 1 }), fc.constant(d), fc.integer({ min: 2, max: 9 })))
  fc.assert(fc.property(arb, ([n, d, k]) => {
    const l = fracEquivalentLesson(n, d, d * k)
    const [w, top, bottom] = lastFrac(l)
    expect([w, bottom]).toEqual([0, d * k])
    expect(top * d).toBe(n * bottom)
    for (const b of lastBars(l) ?? []) expect(b.shaded * d).toBe(n * b.parts)
    shortSteps(l)
  }))
})

test('frac-equivalent has three registered examples', () => {
  expect([0, 1, 2].map(k => lessonFor('frac-equivalent', k)?.title)).toEqual(['3/4 = ?/12', '2/5 = ?/10', '5/8 = ?/40'])
  for (const k of [0, 1, 2]) shortSteps(lessonFor('frac-equivalent', k) as LinesLesson)
})
