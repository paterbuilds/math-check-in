import fc from 'fast-check'
import { negAddLesson } from '../../../src/domain/learn/lineSigned'
import { lessonFor } from '../../../src/domain/learn'
import { num } from '../../../src/domain/learn/numberline'
import { speakMath } from '../../../src/domain/speakMath'
import { answerPoint, lastNote, says, shortSteps } from './lineHelpers'

test('−4 + 7: start at −4, a positive number moves right, seven counted hops land on 3', () => {
  const l = negAddLesson(-4, 7)
  expect(l).toMatchObject({ board: 'numberline', skillId: 'neg-add', title: '−4 + 7', min: -5, max: 4, tick: 1, labelEvery: 1 })
  expect(says(l)).toEqual([
    'Add −4 and 7 on a number line. Start at the first number, −4.',
    'Adding a positive number moves right. Adding a negative number moves left. 7 is positive, so move right.',
    'Hop 7 places to the right, counting each hop. You land on 3.',
    '−4 + 7 is 3.',
  ])
  expect(l.steps[0].points).toEqual([{ at: -4, label: '−4' }])
  expect(l.steps[2].hops?.map(h => h.label)).toEqual(['1', '2', '3', '4', '5', '6', '7'])
  expect(l.steps[2].points).toEqual([{ at: 3, label: '3', answer: true }])
  expect(lastNote(l)).toBe('−4 + 7 = 3')
  expect(speakMath(says(l)[3])).toBe('negative four plus seven is three.')
})

test('adding a negative moves left, and a negative second number is written in parentheses', () => {
  const l = negAddLesson(-3, -6)
  expect(l.title).toBe('−3 + (−6)')
  expect(says(l).slice(1)).toEqual([
    'Adding a positive number moves right. Adding a negative number moves left. −6 is negative, so move left.',
    'Hop 6 places to the left, counting each hop. You land on −9.',
    '−3 + (−6) is −9.',
  ])
  expect(l.steps[2].hops?.[5]).toEqual({ from: -8, to: -9, label: '6' })
  expect(says(negAddLesson(5, -1))[2]).toBe('Hop 1 place to the left, counting each hop. You land on 4.')
})

test('a move longer than 10 is two jumps through 0, or one jump when it does not cross 0', () => {
  const l = negAddLesson(-8, 13)
  expect(says(l).slice(2, 4)).toEqual(['8 of the 13 gets you to 0.', '13 minus 8 leaves 5 more, so you land on 5.'])
  expect(l.steps.flatMap(s => s.hops ?? [])).toEqual([{ from: -8, to: 0, label: '8 to reach 0' }, { from: 0, to: 5, label: '5 more' }])
  // The line labels every second number and still shows 0.
  expect(l).toMatchObject({ min: -10, max: 6, tick: 1, labelEvery: 2 })
  expect(says(negAddLesson(-2, -12))[2]).toBe('Jump 12 to the left. That takes you further from 0: 2 plus 12 is 14, so you land on −14.')
  expect(says(negAddLesson(-15, 11))[2]).toBe('Jump 11 to the right. That takes you closer to 0: 15 minus 11 is 4, so you land on −4.')
  expect(says(negAddLesson(-12, 12))[2]).toBe('Jump 12 to the right. You land on 0.')
})

test('two positive numbers, a decimal or numbers too far apart are refused', () => {
  expect(() => negAddLesson(4, 7)).toThrow()
  expect(() => negAddLesson(-4.5, 7)).toThrow()
  expect(() => negAddLesson(-4, 0)).toThrow()
  expect(() => negAddLesson(-20, 30)).toThrow()
})

const nonZero = fc.integer({ min: -12, max: 12 }).filter(n => n !== 0)

test('property: the point the hops land on is the sum', () => {
  fc.assert(fc.property(fc.integer({ min: -9, max: 9 }), nonZero, (a, b) => {
    fc.pre(a < 0 || b < 0)
    const l = negAddLesson(a, b)
    const hops = l.steps.flatMap(s => s.hops ?? [])
    expect(hops[0].from).toBe(a)
    expect(hops[hops.length - 1].to).toBe(a + b)
    // The hops join up end to end.
    hops.slice(1).forEach((h, i) => expect(h.from).toBe(hops[i].to))
    expect(answerPoint(l)).toEqual({ at: a + b, label: num(a + b), answer: true })
    expect(lastNote(l)).toBe(`${l.title} = ${num(a + b)}`)
    // 0 is on the line and has a label.
    expect(l.min).toBeLessThan(0); expect(l.max).toBeGreaterThan(0)
    expect((0 - l.min) / l.tick % l.labelEvery).toBe(0)
    shortSteps(l)
  }))
})

test('neg-add has three registered examples, the approved one first', () => {
  expect([0, 1, 2].map(k => lessonFor('neg-add', k)?.title)).toEqual(['−4 + 7', '−3 + (−6)', '−8 + 13'])
})
