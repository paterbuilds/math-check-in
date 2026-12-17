import fc from 'fast-check'
import { negAddLesson, negDecLesson, negSubLesson } from '../../../src/domain/learn/lineSigned'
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

test('5 − (−3): rewritten as adding the opposite, then hops to the right', () => {
  const l = negSubLesson(5, -3)
  expect(l).toMatchObject({ board: 'numberline', skillId: 'neg-subtract', title: '5 − (−3)', min: -1, max: 9, tick: 1, labelEvery: 1 })
  expect(says(l)).toEqual([
    'Work out 5 − (−3). Taking away a negative is the same as adding its opposite.',
    'The opposite of −3 is 3. So write 5 + 3.',
    'Put 5 on the line. Adding 3 moves right.',
    'Hop 3 places to the right, counting each hop. You land on 8.',
    '5 − (−3) is 8.',
  ])
  expect(l.steps.map(s => s.note)).toEqual(['5 − (−3)', '5 − (−3) = 5 + 3', undefined, '5 − (−3) = 8', undefined])
  expect(l.steps[3].hops?.map(h => `${h.from}>${h.to}`)).toEqual(['5>6', '6>7', '7>8'])
  expect(speakMath(says(l)[0])).toBe('Work out five minus negative three. Taking away a negative is the same as adding its opposite.')
})

test('taking away a positive number hops left, past 0 if it has to', () => {
  const l = negSubLesson(3, 7)
  expect(l.title).toBe('3 − 7')
  expect(says(l)).toEqual([
    'Work out 3 − 7. Taking away a positive number moves left on the line.',
    'Put 3 on the line.',
    'Hop 7 places to the left, counting each hop. You land on −4.',
    '3 − 7 is −4.',
  ])
  expect(says(negSubLesson(-6, -4)).slice(1, 4)).toEqual([
    'The opposite of −4 is 4. So write −6 + 4.',
    'Put −6 on the line. Adding 4 moves right.',
    'Hop 4 places to the right, counting each hop. You land on −2.',
  ])
  expect(() => negSubLesson(3, 0)).toThrow()
  expect(() => negSubLesson(3.5, 2)).toThrow()
})

test('property: the point the hops land on is the difference', () => {
  fc.assert(fc.property(fc.integer({ min: -9, max: 9 }), nonZero, (a, b) => {
    const l = negSubLesson(a, b)
    const hops = l.steps.flatMap(s => s.hops ?? [])
    expect(hops[0].from).toBe(a)
    expect(hops[hops.length - 1].to).toBe(a - b)
    expect(answerPoint(l)).toEqual({ at: a - b, label: num(a - b), answer: true })
    expect(lastNote(l)).toBe(`${l.title} = ${num(a - b)}`)
    // Only taking away a negative is rewritten as adding.
    expect(l.steps.some(s => s.note?.includes('+'))).toBe(b < 0)
    shortSteps(l)
  }))
})

test('neg-subtract has three registered examples, taking away a negative first', () => {
  expect([0, 1, 2].map(k => lessonFor('neg-subtract', k)?.title)).toEqual(['5 − (−3)', '3 − 7', '−6 − (−4)'])
})

test('−2.5 + 4: one jump split at 0, on a line marked in halves', () => {
  const l = negDecLesson('−2.5', '+', '4')
  expect(l).toMatchObject({ board: 'numberline', skillId: 'neg-dec-add-sub', title: '−2.5 + 4', min: -4, max: 3, tick: 0.5, labelEvery: 2 })
  expect(says(l)).toEqual([
    'Add −2.5 and 4 on a number line. Start at the first number, −2.5.',
    'Adding a positive number moves right. Adding a negative number moves left. 4 is positive, so move right.',
    '2.5 of the 4 gets you to 0.',
    '4 minus 2.5 leaves 1.5 more, so you land on 1.5.',
    '−2.5 + 4 is 1.5.',
  ])
  expect(l.steps.flatMap(s => s.hops ?? [])).toEqual([{ from: -2.5, to: 0, label: '2.5 to reach 0' }, { from: 0, to: 1.5, label: '1.5 more' }])
  expect(answerPoint(l)).toEqual({ at: 1.5, label: '1.5', answer: true })
  expect(speakMath(says(l)[4])).toBe('negative two point five plus four is one point five.')
})

test('signed decimals: taking away crosses 0 to the left; taking away a negative is rewritten and is one jump', () => {
  expect(says(negDecLesson('2.75', '−', '4.5'))).toEqual([
    'Work out 2.75 − 4.5. Taking away a positive number moves left on the line.',
    'Put 2.75 on the line.',
    '2.75 of the 4.5 gets you to 0.',
    '4.5 minus 2.75 leaves 1.75 more, so you land on −1.75.',
    '2.75 − 4.5 is −1.75.',
  ])
  const l = negDecLesson('1.5', '−', '-2.25')
  expect(l.title).toBe('1.5 − (−2.25)')
  expect(says(l).slice(1, 4)).toEqual([
    'The opposite of −2.25 is 2.25. So write 1.5 + 2.25.',
    'Put 1.5 on the line. Adding 2.25 moves right.',
    'Jump 2.25 to the right. That takes you further from 0: 1.5 plus 2.25 is 3.75, so you land on 3.75.',
  ])
  expect(lastNote(l)).toBe('1.5 − (−2.25) = 3.75')
  // A line of decimals is marked in halves, with a number under each whole.
  expect(negDecLesson('−0.4', '+', '0.9')).toMatchObject({ min: -2, max: 2, tick: 0.5 })
  expect(() => negDecLesson('2.755', '+', '1')).toThrow()
  expect(() => negDecLesson('two', '+', '1')).toThrow()
})

test('property: signed decimals land on the answer worked out in whole tenths', () => {
  const tenths = fc.integer({ min: -60, max: 60 })
  fc.assert(fc.property(tenths, tenths.filter(n => n !== 0), fc.constantFrom('+', '−') as fc.Arbitrary<'+' | '−'>, (a, b, op) => {
    const l = negDecLesson((a / 10).toFixed(1), op, (b / 10).toFixed(1))
    const want = (op === '+' ? a + b : a - b) / 10
    const hops = l.steps.flatMap(s => s.hops ?? [])
    expect(hops[0].from).toBe(a / 10)
    expect(hops[hops.length - 1].to).toBe(want)
    expect(answerPoint(l)).toEqual({ at: want, label: num(want), answer: true })
    expect(says(l)[l.steps.length - 1]).toBe(`${l.title} is ${num(want)}.`)
    expect(l.min).toBeLessThan(0); expect(l.max).toBeGreaterThan(0)
    shortSteps(l)
  }))
})

test('neg-dec-add-sub has three registered examples, the approved one first', () => {
  expect([0, 1, 2].map(k => lessonFor('neg-dec-add-sub', k)?.title)).toEqual(['−2.5 + 4', '2.75 − 4.5', '1.5 − (−2.25)'])
})
