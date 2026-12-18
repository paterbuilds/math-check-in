import fc from 'fast-check'
import { zeroPairsLesson } from '../../../src/domain/learn/zeroPairs'
import { placeCompareLesson } from '../../../src/domain/learn/placeCompare'
import { decimalMultiplyLesson } from '../../../src/domain/learn/decimal'
import { negTimesHopsLesson, skipCountDivisionLesson } from '../../../src/domain/learn/equalHops'
import { lessonFor } from '../../../src/domain/learn'
import { num } from '../../../src/domain/learn/numberline'
import type { Lesson } from '../../../src/domain/learn/types'
import * as chart from './chartHelpers'
import * as line from './lineHelpers'

test('5 + (−8) with counters: pairs of a dot and a ring cancel, and what is left is the answer', () => {
  const l = zeroPairsLesson(5, -8)
  expect(l).toMatchObject({ board: 'chart', skillId: 'neg-add', title: '5 + (−8)' })
  expect(chart.says(l)).toEqual([
    'Find 5 + (−8) with counters. A dot is positive 1 and a ring is negative 1. Draw 8 rings for −8, and 5 dots under them for 5.',
    'A dot and a ring together make 0. Cross out pairs, one dot with one ring, until one kind runs out.',
    '5 pairs are crossed out. 3 rings are left. Rings are negative, so the answer is −3.',
    '5 + (−8) is −3. The bigger group decides the sign.',
  ])
  expect(l.steps[0].dots?.blocks).toEqual([{ cols: 8, cells: [...Array(8).fill('ring'), ...Array(5).fill('dot')] }])
  const end = chart.lastDots(l)
  expect([chart.tally(end, 'cross'), chart.tally(end, 'ring'), chart.tally(end, 'dot')]).toEqual([10, 3, 0])
  expect(chart.lastNote(l)).toBe('5 + (−8) = −3')
})

test('counters: a positive answer, one pair, and opposites that leave nothing', () => {
  expect(chart.says(zeroPairsLesson(-1, 7))[2]).toBe('1 pair is crossed out. 6 dots are left. Dots are positive, so the answer is 6.')
  expect(chart.says(zeroPairsLesson(-4, 4)).slice(2)).toEqual(['4 pairs are crossed out and nothing is left, so the answer is 0.', '−4 + 4 is 0. A number and its opposite add to 0.'])
  expect(() => zeroPairsLesson(-4, -3)).toThrow()
  expect(() => zeroPairsLesson(-4, 12)).toThrow()
})

test('property: the counters left over are the sum', () => {
  fc.assert(fc.property(fc.integer({ min: 1, max: 9 }), fc.integer({ min: 1, max: 9 }), fc.boolean(), (p, n, flip) => {
    const l = flip ? zeroPairsLesson(-n, p) : zeroPairsLesson(p, -n)
    const end = chart.lastDots(l)
    expect(chart.tally(end, 'dot') - chart.tally(end, 'ring')).toBe(p - n)
    expect(chart.tally(end, 'cross')).toBe(2 * Math.min(p, n))
    expect(chart.lastNote(l)).toMatch(new RegExp(` = ${num(p - n)}$`))
    chart.shortSteps(l)
  }))
})

const hundred = { min: 6500, max: 6600, tick: 5, labelEvery: 4 }

test('comparing whole numbers place by place from the left, then checking on the line', () => {
  const l = placeCompareLesson(6518, 6581, hundred)
  expect(l).toMatchObject({ board: 'numberline', skillId: 'compare-order', title: 'Compare 6,518 and 6,581' })
  expect(line.says(l)).toEqual([
    'Compare 6,518 and 6,581. Write one under the other, with the ones lined up.',
    'Compare from the left. The thousands and hundreds are the same. The tens are 1 and 8. 8 is more, so 6,581 is the larger number.',
    'Check on the line. 6,518 is to the left of 6,581, so it is smaller.',
    '6,518 is less than 6,581.',
  ])
  expect(l.steps[1].stack).toMatchObject({ box: 2, caption: '8 is more than 1' })
  expect(l.steps[1].stack?.rows.map(r => r.map(c => c.text).join(''))).toEqual(['6518', '6581'])
  expect(line.answerPoint(l)).toEqual({ at: 6581, label: '6,581', answer: true })
  expect(line.says(placeCompareLesson(731, 740, { min: 720, max: 750, tick: 1, labelEvery: 5 }))[1]).toBe('Compare from the left. The hundreds are both 7. The tens are 3 and 4. 4 is more, so 740 is the larger number.')
})

test('a whole number with more digits is larger', () => {
  const l = placeCompareLesson(985, 1020, { min: 950, max: 1050, tick: 5, labelEvery: 4 })
  expect(line.says(l)).toEqual([
    'Compare 985 and 1,020. Write one under the other, with the ones lined up.',
    '1,020 has 4 digits and 985 has only 3. With whole numbers, the one with more digits is larger.',
    'Check on the line. 985 is to the left of 1,020, so it is smaller.',
    '985 is less than 1,020.',
  ])
  expect(l.steps[0].stack?.rows.map(r => r.map(c => c.text).join(''))).toEqual([' 985', '1020'])
  expect(() => placeCompareLesson(985, 985, hundred)).toThrow()
})

test('property: place by place agrees with comparing the numbers', () => {
  fc.assert(fc.property(fc.integer({ min: 1, max: 99998 }), fc.integer({ min: 1, max: 99998 }), (a, b) => {
    fc.pre(a !== b)
    const l = placeCompareLesson(a, b, { min: 0, max: 99999, tick: 5000, labelEvery: 4 })
    expect(line.answerPoint(l)?.at).toBe(Math.max(a, b))
    expect(line.says(l).pop()).toBe(`${num(Math.min(a, b))} is less than ${num(Math.max(a, b))}.`)
    line.shortSteps(l)
  }))
})

const tail = (l: Lesson): string[] => l.steps.slice(-3).map(s => s.say)

test('placing the point in a decimal product by estimating', () => {
  const l = decimalMultiplyLesson('4.3', '2.8', 'estimate')
  expect(l).toMatchObject({ skillId: 'dec-multiply', title: '4.3 × 2.8' })
  expect(tail(l)).toEqual([
    'The digits of the answer are 1204. To place the point, estimate. 4.3 is about 4 and 2.8 is about 3, and 4 times 3 is 12.',
    'The answer must be near 12. 12.04 is near 12, but 120.4 and 1.204 are not. So the answer is 12.04.',
    '4.3 times 2.8 is 12.04.',
  ])
  expect(l.steps.slice(-3).map(s => s.marks)).toEqual([[], [{ row: 'sum', col: 2, text: '.' }], []])
  // Everything before the point is placed is the same work as the counting method.
  expect(l.steps.slice(0, -3)).toEqual(decimalMultiplyLesson('4.3', '2.8').steps.slice(0, -2))
})

test('estimating with 0s at the end, a whole number, and numbers under 1 refused', () => {
  expect(tail(decimalMultiplyLesson('5.75', '2.4', 'estimate'))).toEqual([
    'The digits of the answer are 13800. To place the point, estimate. 5.75 is about 6 and 2.4 is about 2, and 6 times 2 is 12.',
    'The answer must be near 12. 13.800 is near 12, but 138.00 and 1.3800 are not. So the answer is 13.800. The 0s at the end can be left off.',
    '5.75 times 2.4 is 13.8.',
  ])
  expect(tail(decimalMultiplyLesson('1.2', '4', 'estimate')).slice(0, 2)).toEqual([
    'The digits of the answer are 48. To place the point, estimate. 1.2 is about 1, and 1 times 4 is 4.',
    'The answer must be near 4. 4.8 is near 4, but 48 and 0.48 are not. So the answer is 4.8.',
  ])
  expect(() => decimalMultiplyLesson('0.4', '2.6', 'estimate')).toThrow()
})

test('property: estimating keeps every step short', () => {
  fc.assert(fc.property(fc.integer({ min: 101, max: 999 }), fc.integer({ min: 11, max: 99 }), fc.integer({ min: 1, max: 2 }), (a, b, pa) => {
    fc.pre(b % 10 !== 0)
    const l = decimalMultiplyLesson((a / 10 ** pa).toFixed(pa), (b / 10).toFixed(1), 'estimate')
    for (const s of l.steps) expect(s.say.split(/\s+/).length).toBeLessThanOrEqual(40)
  }))
})

test('−4 × 5 as 5 hops of −4 from 0', () => {
  const l = negTimesHopsLesson(-4, 5)
  expect(l).toMatchObject({ board: 'numberline', skillId: 'neg-mul-div', title: '−4 × 5', min: -24, max: 4, tick: 4, labelEvery: 1 })
  expect(line.says(l)).toEqual([
    'Find −4 × 5. Multiplying by 5 means 5 lots of −4 added together. Start at 0.',
    'Adding −4 moves 4 to the left. Hop 4 to the left, 5 times, and count: −4, −8, −12, −16, −20.',
    '5 hops of −4 land on −20. A negative number times a positive number is always negative.',
    '−4 × 5 is −20.',
  ])
  expect(l.steps[1].hops?.length).toBe(5)
  expect(line.answerPoint(l)).toEqual({ at: -20, label: '−20', answer: true })
  expect(line.lastNote(l)).toBe('−4 × 5 = −20')
})

test('the negative number can come second, and two negatives or big numbers are refused', () => {
  const l = negTimesHopsLesson(3, -7)
  expect(l.title).toBe('3 × (−7)')
  expect(line.says(l)[0]).toBe('Find 3 × (−7). Multiplying by 3 means 3 lots of −7 added together. Start at 0.')
  expect(() => negTimesHopsLesson(-3, -7)).toThrow()
  expect(() => negTimesHopsLesson(-3, 12)).toThrow()
})

test('56 ÷ 8 by counting hops of 8 from 0', () => {
  const l = skipCountDivisionLesson(56, 8)
  expect(l).toMatchObject({ board: 'numberline', skillId: 'div-facts', title: '56 ÷ 8', min: 0, max: 64, tick: 8, labelEvery: 1 })
  expect(line.says(l)).toEqual([
    'Find 56 ÷ 8. Ask how many 8s make 56. Start at 0 and count by 8s until you reach 56.',
    'Hop 8 at a time and count the hops: 8, 16, 24, 32, 40, 48, 56. Stop at 56.',
    'It took 7 hops to reach 56. 7 hops of 8 make 56, so 56 ÷ 8 is 7.',
    '56 ÷ 8 is 7.',
  ])
  expect(l.steps[1].hops?.map(h => h.label)).toEqual(['1', '2', '3', '4', '5', '6', '7'])
  expect(line.lastNote(l)).toBe('7 × 8 = 56, so 56 ÷ 8 = 7')
  expect(() => skipCountDivisionLesson(57, 8)).toThrow()
})

test('property: equal hops land on the product, and count the quotient', () => {
  const f = fc.integer({ min: 2, max: 9 })
  fc.assert(fc.property(f, f, fc.boolean(), (size, n, flip) => {
    const l = flip ? negTimesHopsLesson(n, -size) : negTimesHopsLesson(-size, n)
    expect(line.answerPoint(l)?.at).toBe(-size * n)
    // 0 always has a number under it.
    expect(((0 - l.min) / l.tick) % l.labelEvery).toBe(0)
    line.shortSteps(l)
    const d = skipCountDivisionLesson(size * n, size)
    expect(d.steps.flatMap(s => s.hops ?? []).length).toBe(n)
    line.shortSteps(d)
  }))
})

test('the second methods are registered after the first ones', () => {
  const at = (skill: string, k: number): string => `${lessonFor(skill, k)?.board ?? 'stacked'} ${lessonFor(skill, k)?.title}`
  expect(at('neg-add', 3)).toBe('chart 5 + (−8)')
  expect([3, 4].map(k => at('compare-order', k))).toEqual(['numberline Compare 6,518 and 6,581', 'numberline Compare 985 and 1,020'])
  expect([3, 4].map(k => at('dec-multiply', k))).toEqual(['stacked 4.3 × 2.8', 'stacked 5.75 × 2.4'])
  expect([3, 4].map(k => at('neg-mul-div', k))).toEqual(['numberline −4 × 5', 'numberline 3 × (−7)'])
  expect(at('div-facts', 3)).toBe('numberline 56 ÷ 8')
})
