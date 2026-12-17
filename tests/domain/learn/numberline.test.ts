import fc from 'fast-check'
import { num, readPointLesson } from '../../../src/domain/learn/numberline'
import { lessonFor } from '../../../src/domain/learn'
import { speakMath } from '../../../src/domain/speakMath'
import { answerPoint, says, shortSteps } from './lineHelpers'
import type { NumberLineLesson } from '../../../src/domain/learn/types'

test('num writes a real minus sign, commas in thousands and fixed decimal places when asked', () => {
  expect([num(65), num(-8), num(4680), num(0.5, 2), num(-2.5), num(0.1 + 0.2)]).toEqual(['65', '−8', '4,680', '0.50', '−2.5', '0.3'])
})

test('a point between 60 and 70 with one small mark: the approved words', () => {
  const l = readPointLesson(0, 100, 10, 2, 65)
  expect(l).toMatchObject({ board: 'numberline', skillId: 'number-line', title: 'What number is at the point?', min: 0, max: 100, tick: 5, labelEvery: 2 })
  expect(says(l)).toEqual([
    'This number line goes from 0 to 100. A point is marked on it. Find the number at the point.',
    'Look at the labels. They go 0, 10, 20, 30. Each labelled mark is 10 more than the last.',
    'The point is between 60 and 70. So the number is more than 60 and less than 70.',
    'There is 1 small mark between 60 and 70. It cuts the gap of 10 into 2 equal parts, so each part is 5.',
    'Start at 60 and hop 1 small mark to the point. 60 plus 5 is 65.',
    'The point is at 65.',
  ])
  // The point is on the board from the start with no number by it; the hop step writes the number.
  expect(l.steps[0].points).toEqual([{ at: 65 }])
  expect(l.steps[4]).toMatchObject({ hops: [{ from: 60, to: 65, label: '+5' }], points: [{ at: 65, label: '65', answer: true }] })
  expect(speakMath(says(l)[1])).toBe('Look at the labels. They go zero, ten, twenty, thirty. Each labelled mark is ten more than the last.')
})

test('several small marks: the hops are counted and multiplied', () => {
  const l = readPointLesson(0, 500, 100, 4, 275)
  expect(says(l).slice(3, 5)).toEqual([
    'There are 3 small marks between 200 and 300. They cut the gap of 100 into 4 equal parts, so each part is 25.',
    'Start at 200 and hop 3 small marks to the point. 3 hops of 25 is 75, and 200 plus 75 is 275.',
  ])
  expect(l.steps[4].hops).toEqual([{ from: 200, to: 225, label: '1' }, { from: 225, to: 250, label: '2' }, { from: 250, to: 275, label: '3' }])
})

test('a point on a labelled mark, or off the marks, is refused', () => {
  expect(() => readPointLesson(0, 100, 10, 2, 60)).toThrow()
  expect(() => readPointLesson(0, 100, 10, 2, 63)).toThrow()
})

test('property: the number read off the hops is where the point is', () => {
  fc.assert(fc.property(fc.constantFrom(2, 4, 5, 10), fc.constantFrom(1, 2, 5, 10, 25), fc.integer({ min: 0, max: 4 }), fc.integer({ min: 1, max: 9 }), (parts, tick, gap, k) => {
    fc.pre(k < parts)
    const step = tick * parts
    const at = gap * step + k * tick
    const l = readPointLesson(0, step * 5, step, parts, at)
    const hops = l.steps.flatMap(s => s.hops ?? [])
    expect(hops.length).toBe(k)
    expect(hops[hops.length - 1].to).toBe(at)
    expect(answerPoint(l)).toEqual({ at, label: num(at), answer: true })
    expect(says(l)[5]).toBe(`The point is at ${num(at)}.`)
    shortSteps(l)
  }))
})

test('number-line has three registered examples, the approved one first', () => {
  expect([0, 1, 2].map(k => answerPoint(lessonFor('number-line', k) as NumberLineLesson)?.label)).toEqual(['65', '26', '275'])
})
