import fc from 'fast-check'
import { decCompareLesson } from '../../../src/domain/learn/lineDecCompare'
import { lessonFor } from '../../../src/domain/learn'
import { answerPoint, says, shortSteps } from './lineHelpers'
import type { NumberLineLesson } from '../../../src/domain/learn/types'

const line = { min: 0.4, max: 0.6, tick: 0.01, labelEvery: 5 }
const rows = (l: NumberLineLesson, step: number): string[] => l.steps[step].stack!.rows.map(r => r.map(c => c.text).join(''))

test('0.5 and 0.47: line up, write a 0, compare the tenths, check on the line', () => {
  const l = decCompareLesson('0.5', '0.47', line)
  expect(l).toMatchObject({ board: 'numberline', skillId: 'dec-compare', title: 'Compare 0.5 and 0.47', min: 0.4, max: 0.6, decimals: 2 })
  expect(says(l)).toEqual([
    'Compare 0.5 and 0.47. Line the numbers up at the point.',
    'Write a 0 after 0.5 so both have 2 places. 0.5 and 0.50 are the same amount.',
    'Compare from the left. The ones are both 0. The tenths are 5 and 4. 5 is more, so 0.50 is the larger number.',
    'Check on the line. 0.47 is to the left of 0.50, so it is smaller.',
    '0.47 is less than 0.5.',
  ])
  expect([rows(l, 0), rows(l, 1)]).toEqual([['0.5', '0.47'], ['0.50', '0.47']])
  // Only the 0 that was written in is marked.
  expect(l.steps[1].stack!.rows[0].map(c => c.fresh ?? false)).toEqual([false, false, false, true])
  expect(l.steps[1].stack!.rows[1].some(c => c.fresh)).toBe(false)
  expect(l.steps[2].stack).toMatchObject({ box: 2, caption: '5 is more than 4' })
  expect(l.steps[3].points).toEqual([{ at: 0.47, label: '0.47' }, { at: 0.5, label: '0.50', answer: true }])
})

test('the same length needs no 0s, and several equal places are named together', () => {
  const l = decCompareLesson('2.34', '2.38', { min: 2.25, max: 2.45, tick: 0.01, labelEvery: 5 })
  expect(says(l)).toEqual([
    'Compare 2.34 and 2.38. Line the numbers up at the point.',
    'Compare from the left. The ones and tenths are the same. The hundredths are 4 and 8. 8 is more, so 2.38 is the larger number.',
    'Check on the line. 2.34 is to the left of 2.38, so it is smaller.',
    '2.34 is less than 2.38.',
  ])
  expect(l.steps[1].stack?.box).toBe(3)
  expect(says(decCompareLesson('0.41', '0.403', { min: 0.4, max: 0.42, tick: 0.001, labelEvery: 5 }))[1]).toBe('Write a 0 after 0.41 so both have 3 places. 0.41 and 0.410 are the same amount.')
  expect(says(decCompareLesson('0.4', '0.418', { min: 0.4, max: 0.42, tick: 0.001, labelEvery: 5 }))[1]).toMatch(/^Write 2 0s after 0\.4 so both have 3 places\./)
})

test('equal amounts, or whole parts of different lengths, are refused', () => {
  expect(() => decCompareLesson('0.5', '0.50', line)).toThrow()
  expect(() => decCompareLesson('12.5', '9.75', line)).toThrow()
  expect(() => decCompareLesson('5', '0.47', line)).toThrow()
})

test('property: the larger number on the board is the larger number', () => {
  const dec = fc.tuple(fc.integer({ min: 1, max: 3 }), fc.integer({ min: 0, max: 999 })).map(([dp, n]) => (n % 10 ** dp / 10 ** dp + 3).toFixed(dp))
  fc.assert(fc.property(dec, dec, (a, b) => {
    fc.pre(Number(a) !== Number(b))
    const l = decCompareLesson(a, b, { min: 3, max: 4, tick: 0.05, labelEvery: 4 })
    expect(answerPoint(l)?.at).toBe(Math.max(Number(a), Number(b)))
    const [small, large] = Number(a) < Number(b) ? [a, b] : [b, a]
    expect(says(l)[l.steps.length - 1]).toBe(`${small} is less than ${large}.`)
    // Both rows are the same length once the 0s are in, and the box is on the first place that differs.
    const padded = l.steps[l.steps.length - 3].stack!
    const [ra, rb] = padded.rows.map(r => r.map(c => c.text).join(''))
    expect(ra.length).toBe(rb.length)
    expect(ra.slice(0, padded.box)).toBe(rb.slice(0, padded.box))
    expect(ra[padded.box!]).not.toBe(rb[padded.box!])
    shortSteps(l)
  }))
})

test('dec-compare has three registered examples, the approved one first', () => {
  expect([0, 1, 2].map(k => lessonFor('dec-compare', k)?.title)).toEqual(['Compare 0.5 and 0.47', 'Compare 2.3 and 2.38', 'Compare 0.41 and 0.403'])
})
