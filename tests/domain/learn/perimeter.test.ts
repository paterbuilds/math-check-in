import fc from 'fast-check'
import { missingSideLesson, rectPerimeterLesson, trianglePerimeterLesson } from '../../../src/domain/learn/perimeter'
import { FEET, INCHES } from '../../../src/domain/items/geometry/geoCommon'
import { lastFresh, lines, says, shortSteps } from './figHelpers'

test('adding all four sides of a rectangle, one at a time', () => {
  const l = rectPerimeterLesson('A rectangular garden is 12 feet long and 8 feet wide. How many feet of fencing go all the way around it?', 12, 8, FEET, 'add')
  expect(l.skillId).toBe('perimeter')
  expect(l.steps[0].figure).toEqual({ kind: 'shape2d', shape: 'rectangle', labels: { width: '12 ft', height: '8 ft' } })
  expect(says(l)).toEqual([
    'A rectangular garden is 12 feet long and 8 feet wide. How many feet of fencing go all the way around it?',
    'Perimeter is the distance all the way around. A rectangle has 4 sides: two long sides of 12 feet and two short sides of 8 feet.',
    'Add the sides one at a time: 12 + 8 = 20, 20 + 12 = 32, 32 + 8 = 40.',
    'The perimeter is 40 feet.',
  ])
  expect(lines(l)).toEqual(['12 + 8 + 12 + 8', '40'])
  expect(lastFresh(l)).toBe('40')
})

test('two lengths and two widths: multiply first, then add', () => {
  const l = rectPerimeterLesson('A rectangular parking lot is 15 yards long and 9 yards wide. How many yards of fencing go around it?', 15, 9, { one: 'yard', many: 'yards', sym: 'yd' }, 'double')
  expect(says(l).slice(1)).toEqual([
    'A rectangle has two lengths and two widths, so the perimeter is 2 times the length plus 2 times the width.',
    'Multiply first: 2 × 15 = 30 and 2 × 9 = 18.',
    'Then add: 30 + 18 = 48.',
    'The perimeter is 48 yards.',
  ])
  expect(lines(l)).toEqual(['2 × 15 + 2 × 9', '30 + 18', '48'])
})

test('a triangle adds its three sides', () => {
  const l = trianglePerimeterLesson('A shelf is a triangle with sides of 14, 18 and 21 inches. How many inches of trim go around its edge?', [14, 18, 21], INCHES)
  expect(l.steps[0].figure).toEqual({ kind: 'shape2d', shape: 'triangle', labels: { side: '14 in', base: '18 in', slant: '21 in' }, notToScale: true })
  expect(says(l).slice(1)).toEqual([
    'Perimeter is the distance all the way around. A triangle has 3 sides: 14, 18 and 21 inches.',
    'Add the sides one at a time: 14 + 18 = 32, 32 + 21 = 53.',
    'The perimeter is 53 inches.',
  ])
  expect(lines(l)).toEqual(['14 + 18 + 21', '53'])
})

test('a missing side: take the two known sides off, then halve what is left', () => {
  const l = missingSideLesson(50, 15, FEET)
  expect(l.steps[0].figure).toEqual({ kind: 'shape2d', shape: 'rectangle', labels: { width: '15 ft', height: '?' }, notToScale: true })
  expect(says(l)).toEqual([
    'The perimeter of this rectangle is 50 feet. How long is the side with the question mark, in feet?',
    'There are two sides of 15 feet. Together they are 2 × 15 = 30 feet.',
    'Take them off the perimeter: 50 − 30 = 20. That is the two other sides together.',
    'The two other sides are equal, so each one is 20 ÷ 2 = 10.',
    'The side with the question mark is 10 feet.',
  ])
  expect(lines(l)).toEqual(['2 × 15 = 30', '50 − 30 = 20', '20 ÷ 2 = 10'])
  expect(() => missingSideLesson(30, 15, FEET)).toThrow()
})

test('property: the answer on the board is the perimeter, and every step is short', () => {
  fc.assert(fc.property(fc.integer({ min: 2, max: 99 }), fc.integer({ min: 1, max: 99 }), fc.boolean(), (a, b, add) => {
    const l = rectPerimeterLesson('Q?', a, b, FEET, add ? 'add' : 'double')
    expect(lastFresh(l)).toBe(String(2 * (a + b)))
    shortSteps(l)
    const t = trianglePerimeterLesson('Q?', [a, b, a + b - 1], FEET)
    expect(lastFresh(t)).toBe(String(2 * (a + b) - 1))
    shortSteps(t)
    const m = missingSideLesson(2 * (a + b), a, FEET)
    expect(lastFresh(m)).toBe(String(b))
    shortSteps(m)
  }))
})
