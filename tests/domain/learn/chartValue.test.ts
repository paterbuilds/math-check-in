import fc from 'fast-check'
import { placeValueLesson } from '../../../src/domain/learn/chartValue'
import { lessonFor } from '../../../src/domain/learn'
import { lastNote, chartDigits, says, shortSteps } from './chartHelpers'

test('the 4 in 345,812: find its column, then write it with a 0 for each column to its right', () => {
  const l = placeValueLesson(345812, 4)
  expect(l).toMatchObject({ board: 'chart', skillId: 'place-value', title: 'The value of the 4 in 345,812' })
  expect(says(l)).toEqual([
    'Find the value of the 4 in 345,812. A digit’s value depends on the column it sits in.',
    'Write 345,812 in a place value chart, one digit in each column.',
    'Find the 4. It sits in the ten thousands column.',
    'So the 4 means 4 ten thousands.',
    'Count the columns to its right: 4. Write the 4 with four 0s after it: 40,000.',
    'The value of the 4 in 345,812 is 40,000.',
  ])
  expect(l.steps[2]).toEqual({ say: says(l)[2], box: [1, 1] })
  expect(l.steps[3].note).toBe('4 ten thousands')
  expect(lastNote(l)).toBe('4 ten thousands = 40,000')
})

test('a 1 is one of its place, the tens get one 0, the ones get none', () => {
  expect(says(placeValueLesson(1583964, 6)).slice(3, 5)).toEqual(['So the 1 means 1 million.', 'Count the columns to its right: 6. Write the 1 with six 0s after it: 1,000,000.'])
  expect(says(placeValueLesson(7260, 1))[4]).toBe('Count the columns to its right: 1. Write the 6 with one 0 after it: 60.')
  expect(says(placeValueLesson(7265, 0))[4]).toBe('There are no columns to its right, so nothing more is written. The value is 5.')
  expect(placeValueLesson(52, 1).groups).toBeUndefined()
  expect(() => placeValueLesson(7260, 0)).toThrow()
  expect(() => placeValueLesson(7767, 0)).toThrow()
  expect(() => placeValueLesson(726, 3)).toThrow()
})

test('property: the value written under the chart is the digit times its place', () => {
  const picked = fc.integer({ min: 10, max: 999_999_999 }).chain(n => fc.integer({ min: 0, max: String(n).length - 1 }).map(p => [n, p] as const))
    .filter(([n, p]) => { const s = String(n); const d = s[s.length - 1 - p]; return d !== '0' && s.split(d).length === 2 })
  fc.assert(fc.property(picked, ([n, p]) => {
    const l = placeValueLesson(n, p)
    expect(chartDigits(l)).toBe(String(n))
    expect(Number(lastNote(l)!.replace(/^.*= /, '').replace(/,/g, ''))).toBe((Math.floor(n / 10 ** p) % 10) * 10 ** p)
    expect(l.steps[2].box![0]).toBe(String(n).length - 1 - p)
    shortSteps(l)
  }))
})

test('place-value has three registered examples', () => {
  expect([0, 1, 2].map(k => lessonFor('place-value', k)?.title)).toEqual(['The value of the 2 in 7,260', 'The value of the 4 in 345,812', 'The value of the 1 in 1,583,964'])
})
