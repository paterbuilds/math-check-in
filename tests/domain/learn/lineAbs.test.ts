import fc from 'fast-check'
import { absLesson } from '../../../src/domain/learn/lineAbs'
import { lessonFor } from '../../../src/domain/learn'
import { speakMath } from '../../../src/domain/speakMath'
import { lastNote, says, shortSteps } from './lineHelpers'

test('|−6|: put it on the line, count the steps to 0, drop the sign', () => {
  const l = absLesson(-6)
  expect(l).toMatchObject({ board: 'numberline', skillId: 'abs-value', title: '|−6|', min: -10, max: 10, tick: 1, labelEvery: 2 })
  expect(says(l)).toEqual([
    'Find |−6|. The bars mean absolute value: how far the number is from 0.',
    'Put −6 on the line.',
    'Count the steps from −6 to 0. There are 6.',
    'A distance is never negative, so the absolute value is 6. Drop the sign.',
    '|−6| is 6.',
  ])
  expect(l.steps[1].points).toEqual([{ at: -6, label: '−6' }])
  expect(l.steps[2].bracket).toEqual({ from: -6, to: 0, label: '6 steps from 0' })
  expect(lastNote(l)).toBe('|−6| = 6')
  expect(speakMath(says(l)[4])).toBe('the absolute value of negative six is six.')
})

test('a positive number stays as it is, and 1 step is not plural', () => {
  const l = absLesson(4)
  expect(says(l).slice(2, 4)).toEqual(['Count the steps from 4 to 0. There are 4.', '4 is already positive. It is 4 steps from 0, so the absolute value is 4.'])
  expect(l.steps[2].bracket).toEqual({ from: 0, to: 4, label: '4 steps from 0' })
  expect(says(absLesson(-1))[2]).toBe('Count the steps from −1 to 0. There is 1.')
  expect(absLesson(-1).steps[2].bracket?.label).toBe('1 step from 0')
  expect(() => absLesson(0)).toThrow()
  expect(() => absLesson(12)).toThrow()
})

test('property: the bracket is as long as the absolute value worked out independently', () => {
  fc.assert(fc.property(fc.integer({ min: -9, max: 9 }).filter(n => n !== 0), n => {
    const l = absLesson(n)
    const b = l.steps.find(s => s.bracket)!.bracket!
    const want = n < 0 ? 0 - n : n
    expect(b.to - b.from).toBe(want)
    expect(lastNote(l)).toMatch(new RegExp(`= ${want}$`))
    expect(says(l)[4]).toMatch(new RegExp(` is ${want}\\.$`))
    shortSteps(l)
  }))
})

test('abs-value has three registered examples, a negative first', () => {
  expect([0, 1, 2].map(k => lessonFor('abs-value', k)?.title)).toEqual(['|−6|', '|4|', '|−9|'])
})
