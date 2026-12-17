import fc from 'fast-check'
import { negMulDivLesson } from '../../../src/domain/learn/negatives'
import { lineText } from '../../../src/domain/learn/lines'
import { lessonFor } from '../../../src/domain/learn'
import type { LinesLesson } from '../../../src/domain/learn/types'

const says = (l: LinesLesson): string[] => l.steps.map(s => s.say)
const lines = (l: LinesLesson): string[] => l.steps.filter(s => s.line).map(s => lineText(s.line!))
const value = (text: string): number => Number(text.replace('−', '-').replace(/,/g, ''))

test('−6 × 7: the size on a side line, then the sign rule, then the answer', () => {
  const l = negMulDivLesson(-6, '×', 7)
  expect(l).toMatchObject({ board: 'lines', skillId: 'neg-mul-div', title: '−6 × 7' })
  expect(says(l)).toEqual([
    'Write the problem. Work out the size first, then the sign.',
    'Leave the signs off for now. 6 times 7 is 42.',
    'Now the sign. One number is negative and one is positive. The signs are different, so the answer is negative.',
    'Put the negative sign on 42. Write −42.',
    '−6 × 7 is −42.',
  ])
  expect(lines(l)).toEqual(['−6 × 7', '6 × 7 = 42', '−42'])
  // The side line is not equal to the problem, so the board draws no "=" in front of it.
  expect(l.steps.map(s => s.note)).toEqual([undefined, true, undefined, undefined, undefined])
  expect(l.steps[2].line).toBeUndefined()
  expect(l.steps[3].line).toEqual([{ text: '−42', fresh: true }])
})

test('two negatives make a positive, and a negative second number is in parentheses', () => {
  const l = negMulDivLesson(-8, '×', -5)
  expect(l.title).toBe('−8 × (−5)')
  expect(says(l).slice(1)).toEqual([
    'Leave the signs off for now. 8 times 5 is 40.',
    'Now the sign. Both numbers are negative. The signs are the same, so the answer is positive.',
    'A positive answer needs no sign. Write 40.',
    '−8 × (−5) is 40.',
  ])
})

test('division works the same way, each sign pattern', () => {
  expect(lines(negMulDivLesson(72, '÷', -9))).toEqual(['72 ÷ (−9)', '72 ÷ 9 = 8', '−8'])
  expect(says(negMulDivLesson(72, '÷', -9))[1]).toBe('Leave the signs off for now. 72 divided by 9 is 8.')
  expect(lines(negMulDivLesson(-56, '÷', 7))).toEqual(['−56 ÷ 7', '56 ÷ 7 = 8', '−8'])
  expect(lines(negMulDivLesson(-56, '÷', -7))).toEqual(['−56 ÷ (−7)', '56 ÷ 7 = 8', '8'])
})

test('it refuses two positives, a 0 and a division that is not even', () => {
  expect(() => negMulDivLesson(6, '×', 7)).toThrow()
  expect(() => negMulDivLesson(-6, '×', 0)).toThrow()
  expect(() => negMulDivLesson(-7, '÷', 2)).toThrow()
})

const nz = fc.integer({ min: 1, max: 60 })
const signs = fc.constantFrom<[number, number]>([-1, 1], [1, -1], [-1, -1])

test('property: the last line is the product or quotient worked out independently', () => {
  fc.assert(fc.property(nz, nz, signs, fc.boolean(), (p, q, [sa, sb], divide) => {
    const a = sa * (divide ? p * q : p)
    const b = sb * q
    const l = negMulDivLesson(a, divide ? '÷' : '×', b)
    const written = lines(l)
    expect(value(written[2])).toBe(divide ? a / b : a * b)
    // The side line has no signs and is true.
    const [left, right] = written[1].split(' = ')
    expect(left).not.toContain('−')
    expect(value(right)).toBe(Math.abs(divide ? a / b : a * b))
    for (const s of l.steps) {
      expect(s.say.split(/\s+/).length).toBeLessThanOrEqual(40)
      expect(s.say).not.toContain('!')
    }
  }))
})

test('neg-mul-div has three registered examples covering each sign pattern and both operations', () => {
  expect([0, 1, 2].map(k => lessonFor('neg-mul-div', k)?.title)).toEqual(['−6 × 7', '−8 × (−5)', '72 ÷ (−9)'])
})
