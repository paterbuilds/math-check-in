import fc from 'fast-check'
import { fromScientificLesson, toScientificLesson } from '../../../src/domain/learn/sci'
import { lineText } from '../../../src/domain/learn/lines'
import { lessonFor } from '../../../src/domain/learn'
import type { Hops, LinesLesson } from '../../../src/domain/learn/types'

const says = (l: LinesLesson): string[] => l.steps.map(s => s.say)
const lines = (l: LinesLesson): string[] => l.steps.filter(s => s.line).map(s => lineText(s.line!))
const hopsOf = (l: LinesLesson): Hops => l.steps.find(s => s.hops)!.hops!
/** The row of digits as a number with its point after `pos` digits. */
const at = (h: Hops, pos: number): number => Number(`${h.digits.slice(0, pos) || '0'}.${h.digits.slice(pos) || '0'}`)
const short = (l: LinesLesson): void => {
  for (const s of l.steps) {
    expect(s.say.split(/\s+/).length).toBeLessThanOrEqual(40)
    expect(s.say).not.toContain('!')
  }
}

test('4.5 × 10⁶: the point hops 6 places right and 0s fill the empty places', () => {
  const l = fromScientificLesson('4.5', 6)
  expect(l).toMatchObject({ board: 'lines', skillId: 'sci-notation', title: '4.5 × 10⁶' })
  expect(says(l)).toEqual([
    'Write the problem. The small number on the 10 says how many places the point moves.',
    'The small number is 6, so the number gets bigger. Hop the point 6 places to the right, one hop for each place. Write a 0 in each empty place.',
    'The point is now at the end, so it is not written. The number is 4,500,000.',
    '4.5 × 10⁶ is 4,500,000.',
  ])
  expect(l.steps[0].line![4]).toEqual({ text: '10', sup: '6' })
  expect(l.steps[1]).toMatchObject({ hops: { digits: '4500000', from: 1, to: 7, zeros: [2, 6] } })
  expect(l.steps[1].line).toBeUndefined()
  expect(lines(l)).toEqual(['4.5 × 10⁶', '4,500,000'])
})

test('3.2 × 10⁻⁴: the point hops 4 places left, with 0s written in and one in front of the point', () => {
  const l = fromScientificLesson('3.2', -4)
  expect(l.title).toBe('3.2 × 10⁻⁴')
  expect(l.steps[0].line![4]).toEqual({ text: '10', sup: '-4' })
  expect(says(l).slice(1)).toEqual([
    'The small number is negative 4, so the number gets smaller. Hop the point 4 places to the left, one hop for each place. Write a 0 in each empty place and one in front of the point.',
    'Write the number with its point in the new place. It is 0.00032.',
    '3.2 × 10⁻⁴ is 0.00032.',
  ])
  expect(hopsOf(l)).toEqual({ digits: '000032', from: 5, to: 1, zeros: [0, 3] })
})

test('4,500,000 into scientific notation: hop left until one digit is in front of the point', () => {
  const l = toScientificLesson('4,500,000')
  expect(l).toMatchObject({ board: 'lines', skillId: 'sci-notation', title: '4,500,000' })
  expect(says(l)).toEqual([
    'Write the number. Scientific notation has one digit in front of the point, times a power of 10.',
    'The point of a whole number is at the end. Hop the point left until one digit is in front of it. That takes 6 hops.',
    'Drop the 0s at the end. The number is now 4.5. The point hopped 6 places left, so the small number on the 10 is 6.',
    '4,500,000 is 4.5 × 10⁶.',
  ])
  expect(hopsOf(l)).toEqual({ digits: '4500000', from: 7, to: 1 })
  expect(lines(l)).toEqual(['4,500,000', '4.5 × 10⁶'])
})

test('edge cases: no 0s needed, one hop, a whole coefficient, a small number into scientific notation', () => {
  expect(hopsOf(fromScientificLesson('2.75', 2))).toEqual({ digits: '275', from: 1, to: 3 })
  expect(says(fromScientificLesson('2.75', 1))[1]).toBe('The small number is 1, so the number gets bigger. Hop the point 1 place to the right.')
  expect(lines(fromScientificLesson('2.75', 1))[1]).toBe('27.5')
  expect(says(fromScientificLesson('6', -1))[1]).toBe('The small number is negative 1, so the number gets smaller. Hop the point 1 place to the left. Write a 0 in front of the point.')
  expect(lines(fromScientificLesson('7', 3))[1]).toBe('7,000')
  const small = toScientificLesson('0.00032')
  expect(hopsOf(small)).toEqual({ digits: '000032', from: 1, to: 5 })
  expect(says(small).slice(1)).toEqual([
    'Hop the point right until it is just after the first digit that is not 0. That takes 4 hops.',
    'Drop the 0s in front. The number is now 3.2. The point hopped 4 places right, so the small number on the 10 is −4.',
    '0.00032 is 3.2 × 10⁻⁴.',
  ])
  expect(lines(toScientificLesson('186,000'))[1]).toBe('1.86 × 10⁵')
  expect(lines(toScientificLesson('45.6'))[1]).toBe('4.56 × 10¹')
  expect(() => toScientificLesson('4.5')).toThrow()
  expect(() => fromScientificLesson('45', 2)).toThrow()
  expect(() => fromScientificLesson('4.5', 0)).toThrow()
})

const coefArb = fc.tuple(fc.integer({ min: 1, max: 9 }), fc.integer({ min: 0, max: 99 })).map(([d, f]) => (f === 0 ? String(d) : `${d}.${String(f).padStart(2, '0').replace(/0$/, '')}`))
const expArb = fc.integer({ min: -9, max: 9 }).filter(e => e !== 0)
const num = (text: string): number => Number(text.replace(/,/g, ''))

test('property: both directions give the number worked out independently, with one hop for each place', () => {
  fc.assert(fc.property(coefArb, expArb, (coef, exp) => {
    const value = Number(`${coef}e${exp}`)
    const out = fromScientificLesson(coef, exp)
    const result = lines(out)[1]
    expect(num(result)).toBe(value)
    const h = hopsOf(out)
    expect(h.to - h.from).toBe(exp)
    expect(at(h, h.from)).toBe(Number(coef))
    expect(at(h, h.to)).toBe(value)
    for (let i = 0; i < h.digits.length; i++) if (h.zeros && i >= h.zeros[0] && i <= h.zeros[1]) expect(h.digits[i]).toBe('0')
    short(out)

    // And back again: the regular number into scientific notation gives the same coefficient and power.
    if (value >= 10 || value < 1) {
      const back = toScientificLesson(result)
      expect(lines(back)[1]).toBe(lines(out)[0])
      const b = hopsOf(back)
      expect(b.from - b.to).toBe(exp)
      expect(at(b, b.from)).toBe(value)
      expect(at(b, b.to)).toBe(Number(coef))
      short(back)
    }
  }))
})

test('sci-notation has three registered examples: both directions and a negative power', () => {
  expect([0, 1, 2].map(k => lessonFor('sci-notation', k)?.title)).toEqual(['4.5 × 10⁶', '3.2 × 10⁻⁴', '4,500,000'])
})
