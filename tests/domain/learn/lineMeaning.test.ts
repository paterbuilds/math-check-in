import fc from 'fast-check'
import { negMeaningLesson } from '../../../src/domain/learn/lineMeaning'
import { lessonFor } from '../../../src/domain/learn'
import { speakMath } from '../../../src/domain/speakMath'
import { answerPoint, lastNote, says, shortSteps } from './lineHelpers'

test('6 degrees below zero: count left from 0, then write the minus sign', () => {
  const l = negMeaningLesson('temperature', 6)
  expect(l).toMatchObject({ board: 'numberline', skillId: 'neg-meaning', title: '6 degrees below zero', min: -10, max: 10, tick: 1, labelEvery: 2 })
  expect(says(l)).toEqual([
    'The temperature is 6 degrees below zero. Write that as a number.',
    'On a number line, 0 is in the middle. Numbers above zero are to the right. Numbers below zero are to the left.',
    'Start at 0 and count 6 marks to the left, because it is below zero.',
    'Numbers left of 0 are negative. They are written with a minus sign in front: −6.',
    '6 degrees below zero is −6.',
  ])
  expect(l.steps[2].hops?.map(h => `${h.from}>${h.to} ${h.label}`)).toEqual(['0>-1 1', '-1>-2 2', '-2>-3 3', '-3>-4 4', '-4>-5 5', '-5>-6 6'])
  expect(lastNote(l)).toBe('6 below zero = −6')
  expect(speakMath(says(l)[4])).toBe('six degrees below zero is negative six.')
})

test('money owed and floors below ground use their own words', () => {
  const m = negMeaningLesson('money', 9)
  expect([m.title, says(m)[0], says(m)[2], says(m)[4]]).toEqual([
    'Owing 9 dollars',
    'You have no money and you owe a friend 9 dollars. Write what you have as a number.',
    'Start at 0 and count 9 marks to the left, because owing is less than nothing.',
    'Owing 9 dollars is −9.',
  ])
  expect(says(negMeaningLesson('floors', 3))[0]).toBe('A parking level is 3 floors below ground. Write that as a number.')
  expect(() => negMeaningLesson('floors', 1)).toThrow()
  expect(() => negMeaningLesson('floors', 10)).toThrow()
})

test('property: the hops count the size and land on the negative number', () => {
  fc.assert(fc.property(fc.constantFrom('temperature', 'money', 'floors') as fc.Arbitrary<'temperature' | 'money' | 'floors'>, fc.integer({ min: 2, max: 9 }), (c, n) => {
    const l = negMeaningLesson(c, n)
    const hops = l.steps.flatMap(s => s.hops ?? [])
    expect(hops.length).toBe(n)
    expect(hops[n - 1].to).toBe(0 - n)
    expect(answerPoint(l)).toEqual({ at: 0 - n, label: `−${n}`, answer: true })
    shortSteps(l)
  }))
})

test('neg-meaning has three registered examples', () => {
  expect([0, 1, 2].map(k => lessonFor('neg-meaning', k)?.title)).toEqual(['3 floors below ground', '6 degrees below zero', 'Owing 9 dollars'])
})
