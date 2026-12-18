import fc from 'fast-check'
import { convertLesson } from '../../../src/domain/learn/convert'
import { CUSTOMARY, METRIC } from '../../../src/domain/items/units'
import { lineText } from '../../../src/domain/learn/lines'
import type { FigureLesson } from '../../../src/domain/learn/types'
import { lines, says, shortSteps } from './figHelpers'

/** The answer on the board: the last span written fresh, as a number. */
const answer = (l: FigureLesson): number => {
  const p = l.steps.flatMap(s => s.line ?? []).filter(s => s.fresh).pop()!
  return p.num === undefined ? Number(p.text.replace(/,/g, '')) : (p.text === '' ? 0 : Number(p.text)) + Number(p.num) / Number(p.den)
}

test('5 gallons to quarts by the fact: quarts are smaller, so multiply', () => {
  const l = convertLesson(5, 'gallons', 'quarts', 'fact')
  expect(l.skillId).toBe('units-customary')
  expect(l.title).toBe('Change 5 gallons to quarts.')
  expect(says(l)).toEqual([
    'Change 5 gallons to quarts.',
    'Find the fact that links the two units: 1 gallon = 4 quarts.',
    'Quarts are smaller than gallons, so there will be more of them. Multiply by 4: 5 × 4 = 20.',
    'So 5 gallons = 20 quarts.',
  ])
  expect(lines(l)).toEqual(['5 gallons = ? quarts', '1 gallon = 4 quarts', '5 × 4 = 20'])
  expect(answer(l)).toBe(20)
})

test('30 inches to feet by the fact: divide, write what is left over as a fraction, then simplify', () => {
  const l = convertLesson(30, 'inches', 'feet', 'fact')
  expect(says(l).slice(2)).toEqual([
    'Feet are bigger than inches, so there will be fewer of them. Divide by 12. 12 goes into 30 2 times with 6 left over, so 30 ÷ 12 = 2 6/12.',
    'Simplify the fraction: 6 and 12 can both be divided by 6. 6/12 = 1/2.',
    'So 30 inches = 2 1/2 feet.',
  ])
  expect(lines(l).slice(2)).toEqual(['30 ÷ 12 = 2 6/12', '2 1/2'])
  expect(l.steps[4].note).toBeUndefined()
  expect(answer(l)).toBe(2.5)
  expect(says(convertLesson(6, 'inches', 'feet', 'fact'))[2]).toBe('Feet are bigger than inches, so there will be fewer of them. Divide by 12. 6 ÷ 12 = 6/12.')
  expect(says(convertLesson(6, 'inches', 'feet', 'fact')).pop()).toBe('So 6 inches = 1/2 foot.')
})

test('a metric fact multiplies or divides by 10, 100 or 1,000 by writing or taking off 0s', () => {
  const l = convertLesson(7, 'kilograms', 'grams', 'fact')
  expect(l.skillId).toBe('units-metric')
  expect(says(l).slice(1)).toEqual([
    'Find the fact that links the two units: 1 kilogram = 1,000 grams.',
    'Grams are smaller than kilograms, so there will be more of them. Multiply by 1,000: write 3 zeros on the end. 7 × 1,000 = 7,000.',
    'So 7 kilograms = 7,000 grams.',
  ])
  const k = convertLesson(2500, 'centimeters', 'meters', 'fact')
  expect(says(k)[2]).toBe('Meters are bigger than centimeters, so there will be fewer of them. Divide by 100: take 2 zeros off the end. 2,500 ÷ 100 = 25.')
  expect(lines(k)[2]).toBe('2,500 ÷ 100 = 25')
})

test('48 ounces to pounds as a proportion: fact on the left, the question on the right, then cross-multiply', () => {
  const l = convertLesson(48, 'ounces', 'pounds', 'proportion')
  expect(says(l).slice(1)).toEqual([
    'Find the fact that links the two units: 1 pound = 16 ounces.',
    'Set up a proportion with pounds on top and ounces on the bottom. The fact goes on the left, and 48 ounces on the right.',
    'Cross-multiply: 16 times the missing number equals 1 × 48, which is 48.',
    'Divide by 16 to find the missing number. 48 ÷ 16 = 3.',
    'So 48 ounces = 3 pounds.',
  ])
  expect(lines(l).slice(2)).toEqual(['1/16 = ? over 48', '16 × ? = 1 × 48 = 48', '? = 48 ÷ 16 = 3'])
  const k = convertLesson(6, 'liters', 'milliliters', 'proportion')
  expect(says(k).slice(2, 4)).toEqual([
    'Set up a proportion with liters on top and milliliters on the bottom. The fact goes on the left, and 6 liters on the right.',
    'Cross-multiply: 1 times the missing number equals 1,000 × 6, which is 6,000. So the missing number is 6,000.',
  ])
  expect(lines(k)[2]).toBe('1/1,000 = 6 over ?')
  expect(answer(k)).toBe(6000)
})

const conv = fc.constantFrom(...CUSTOMARY, ...METRIC)

test('every conversion comes out right both ways, by the fact and as a proportion', () => {
  fc.assert(fc.property(conv, fc.integer({ min: 1, max: 40 }), fc.boolean(), (c, q, toSmall) => {
    const metric = METRIC.includes(c)
    // Customary: any whole amount; metric: whole answers only, as the questions give.
    const n = toSmall ? q : metric ? q * c.factor : q
    const [from, to] = toSmall ? [c.big[1], c.small[1]] : [c.small[1], c.big[1]]
    for (const method of ['fact', 'proportion'] as const) {
      const l = convertLesson(n, from, to, method)
      shortSteps(l)
      expect(answer(l)).toBeCloseTo(toSmall ? n * c.factor : n / c.factor, 9)
      expect(lineText(l.steps[0].line!)).toMatch(/ = \? /)
    }
  }))
})
