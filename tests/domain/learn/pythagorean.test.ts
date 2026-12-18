import fc from 'fast-check'
import { pythagoreanLesson } from '../../../src/domain/learn/pythagorean'
import { FEET, INCHES } from '../../../src/domain/items/geometry/geoCommon'
import { lastFresh, lines, says, shortSteps } from './figHelpers'

test('the long side: square the two short sides, add, then the square root', () => {
  const l = pythagoreanLesson('This ladder leans against a wall. How long is the ladder, in feet?', { up: 12, across: 5 }, FEET)
  expect(l.skillId).toBe('pythagorean')
  expect(l.steps[0].figure).toMatchObject({ kind: 'shape2d', shape: 'rightTriangle', labels: { legA: '12 ft', legB: '5 ft', hyp: '?' } })
  expect(says(l)).toEqual([
    'This ladder leans against a wall. How long is the ladder, in feet?',
    'The question mark is on the long side, across from the square corner. To find it, square the two short sides and add them.',
    'Square each one: 12² = 12 × 12 = 144, and 5² = 5 × 5 = 25.',
    'Add: 144 + 25 = 169. That is the long side squared.',
    'Take the square root to undo the squaring: √169 = 13, because 13 × 13 = 169.',
    'The side with the question mark is 13 feet.',
  ])
  expect(lines(l)).toEqual(['12² + 5²', '144 + 25', '169', '√169 = 13'])
})

test('a root that is not whole is rounded to the tenth', () => {
  const l = pythagoreanLesson('This is a TV screen with its diagonal. How long is the diagonal, in inches?', { up: 12, across: 20 }, INCHES)
  expect(says(l)[0]).toBe('This is a TV screen with its diagonal. How long is the diagonal, in inches? Round to the nearest tenth.')
  expect(says(l).slice(4)).toEqual([
    'Take the square root on the calculator: √544 shows 23.323 and more digits.',
    'Round to the nearest tenth. The next digit is 2, less than 5, so 23.323 is about 23.3.',
    'The side with the question mark is about 23.3 inches.',
  ])
  expect(lines(l).slice(3)).toEqual(['√544 = 23.323…', '23.323 is about 23.3'])
})

test('a short side: the long side squared, take away the other short side squared', () => {
  const l = pythagoreanLesson('This ladder leans against a wall. How high up the wall does it reach, in feet?', { long: 17, across: 8 }, FEET)
  expect(l.steps[0].figure).toMatchObject({ kind: 'shape2d', shape: 'rightTriangle', labels: { legA: '?', legB: '8 ft', hyp: '17 ft' } })
  expect(says(l).slice(1, 5)).toEqual([
    'The question mark is on a short side. The long side, 17, is across from the square corner. Square the long side and take away the other short side squared.',
    'Square each one: 17² = 17 × 17 = 289, and 8² = 8 × 8 = 64.',
    'Take away: 289 − 64 = 225. That is the missing side squared.',
    'Take the square root to undo the squaring: √225 = 15, because 15 × 15 = 225.',
  ])
  expect(lines(l)).toEqual(['17² − 8²', '289 − 64', '225', '√225 = 15'])
})

test('property: the answer is the root rounded to the tenth, and every step is short', () => {
  fc.assert(fc.property(fc.integer({ min: 1, max: 30 }), fc.integer({ min: 1, max: 30 }), (a, b) => {
    const l = pythagoreanLesson('Q?', { up: a, across: b }, FEET)
    expect(Number(lastFresh(l))).toBeCloseTo(Math.round(Math.sqrt(a * a + b * b) * 10) / 10, 6); shortSteps(l)
    const c = a + b
    const s = pythagoreanLesson('Q?', { long: c, up: a }, FEET)
    expect(Number(lastFresh(s))).toBeCloseTo(Math.round(Math.sqrt(c * c - a * a) * 10) / 10, 6); shortSteps(s)
  }))
})
