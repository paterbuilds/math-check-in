import fc from 'fast-check'
import { roundLesson } from '../../../src/domain/learn/lineRound'
import { lessonFor } from '../../../src/domain/learn'
import { num } from '../../../src/domain/learn/numberline'
import { answerPoint, says, shortSteps } from './lineHelpers'

test('4,680 to the nearest thousand: the two thousands, the halfway mark, the side it is on, then the digit rule', () => {
  const l = roundLesson('4680', 3)
  expect(l).toMatchObject({ board: 'numberline', skillId: 'rounding', title: 'Round 4,680 to the nearest thousand', min: 4000, max: 5000, tick: 100, labelEvery: 5, decimals: 0 })
  expect(says(l)).toEqual([
    'Round 4,680 to the nearest thousand. First find the thousands on each side of it: 4,000 and 5,000.',
    'Halfway between 4,000 and 5,000 is 4,500. Mark it.',
    'Put 4,680 on the line. It is past the halfway mark, so it is closer to 5,000.',
    'The shortcut gives the same answer. The digit after the thousands place is 6. It is 5 or more, so round up.',
    '4,680 rounded to the nearest thousand is 5,000.',
  ])
  expect(l.steps[1].mark).toEqual({ at: 4500, label: 'halfway' })
  expect(l.steps[2].points).toEqual([{ at: 4680, label: '4,680' }])
  expect(l.steps[3]).toMatchObject({ hops: [{ from: 4680, to: 5000, label: 'rounds up' }], points: [{ at: 5000, label: '5,000', answer: true }] })
})

test('rounding down, and a number exactly halfway rounds up', () => {
  const down = roundLesson('352', 1)
  expect(says(down).slice(2, 4)).toEqual([
    'Put 352 on the line. It is before the halfway mark, so it is closer to 350.',
    'The shortcut gives the same answer. The digit after the tens place is 2. It is 4 or less, so round down.',
  ])
  expect(down.steps[3].hops).toEqual([{ from: 352, to: 350, label: 'rounds down' }])
  const half = roundLesson('7450', 2)
  expect(says(half)[2]).toBe('Put 7,450 on the line. It is right on the halfway mark. A number exactly halfway rounds up.')
  expect(answerPoint(half)?.label).toBe('7,500')
})

test('a number that is already round, or a place the writer does not know, is refused', () => {
  expect(() => roundLesson('4000', 3)).toThrow()
  expect(() => roundLesson('4680', 4)).toThrow()
  expect(() => roundLesson('-12', 1)).toThrow()
})

test('property: the answer point is the number an independent rounding gives', () => {
  fc.assert(fc.property(fc.integer({ min: 1, max: 3 }), fc.integer({ min: 11, max: 99_999 }), (e, n) => {
    fc.pre(n % 10 ** e !== 0)
    const l = roundLesson(String(n), e)
    const want = Math.floor(n / 10 ** e + 0.5) * 10 ** e
    expect(answerPoint(l)).toEqual({ at: want, label: num(want), answer: true })
    expect(says(l)[4]).toContain(`is ${num(want)}.`)
    expect([l.min, l.max]).toEqual([Math.floor(n / 10 ** e) * 10 ** e, (Math.floor(n / 10 ** e) + 1) * 10 ** e])
    shortSteps(l)
  }))
})

test('rounding has three registered examples, the approved one first', () => {
  expect([0, 1, 2].map(k => lessonFor('rounding', k)?.title)).toEqual(['Round 4,680 to the nearest thousand', 'Round 352 to the nearest ten', 'Round 7,450 to the nearest hundred'])
})
