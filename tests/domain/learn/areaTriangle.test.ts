import fc from 'fast-check'
import { parallelogramAreaLesson, triAreaLesson } from '../../../src/domain/learn/areaTriangle'
import { FEET, INCHES } from '../../../src/domain/items/geometry/geoCommon'
import { lastFresh, lines, says, shortSteps } from './figHelpers'

test('half of a rectangle: base times height, then divide by 2', () => {
  const l = triAreaLesson('A triangular sail has a base of 18 feet and a height of 10 feet. How many square feet does it cover?', 18, 10, FEET, 'half')
  expect(l.skillId).toBe('area-triangle')
  expect(l.steps[0].figure).toMatchObject({ kind: 'shape2d', shape: 'triangle', labels: { base: '18 ft', height: '10 ft' } })
  expect(says(l)).toEqual([
    'A triangular sail has a base of 18 feet and a height of 10 feet. How many square feet does it cover?',
    'A triangle is half of a rectangle with the same base and height. So multiply the base by the height, then divide by 2.',
    'Multiply: 18 × 10 = 180. That is the whole rectangle.',
    'Divide by 2 for the half that is the triangle: 180 ÷ 2 = 90.',
    'The area is 90 square feet.',
  ])
  expect(lines(l)).toEqual(['18 × 10 ÷ 2', '180 ÷ 2', '90'])
})

test('one half times base times height, halving the base first', () => {
  const l = triAreaLesson('What is the area of this triangle, in square inches?', 14, 9, INCHES, 'halfFirst')
  expect(says(l).slice(1)).toEqual([
    'The formula sheet says the area of a triangle is 1/2 times the base times the height.',
    'Half of the base first: 14 ÷ 2 = 7.',
    'Then multiply by the height: 7 × 9 = 63.',
    'The area is 63 square inches.',
  ])
  expect(lines(l)).toEqual(['1/2 × 14 × 9', '7 × 9', '63'])
  expect(() => triAreaLesson('Q?', 15, 9, INCHES, 'halfFirst')).toThrow()
})

test('a sloped side is not the height, and a parallelogram is base times height', () => {
  const l = triAreaLesson('The triangle under a garage roof is 16 feet wide and 6 feet tall. Each sloped edge is 10 feet long. How many square feet of siding cover it?', 16, 6, FEET, 'half', 10)
  expect(says(l)[1]).toBe('The height goes straight up from the base: 6 feet. The sloped side, 10 feet, is not used for the area.')
  expect(lastFresh(l)).toBe('48')
  const p = parallelogramAreaLesson(16, 9, 10, FEET)
  expect(says(p)).toEqual([
    'What is the area of this parallelogram, in square feet?',
    'Cut the triangle off one end and move it to the other end: the parallelogram becomes a rectangle 16 feet long and 9 feet high.',
    'So multiply the base by the height. The slanted side, 10 feet, is not used for the area.',
    'Multiply: 16 × 9 = 144.',
    'The area is 144 square feet.',
  ])
  expect(lines(p)).toEqual(['16 × 9', '144'])
})

test('property: the answer on the board is the area, and every step is short', () => {
  fc.assert(fc.property(fc.integer({ min: 1, max: 60 }), fc.integer({ min: 1, max: 60 }), (b, h) => {
    const x = triAreaLesson('Q?', 2 * b, h, FEET, 'half', h + 1)
    expect(lastFresh(x).replace(',', '')).toBe(String(b * h)); shortSteps(x)
    const y = triAreaLesson('Q?', 2 * b, h, FEET, 'halfFirst')
    expect(lastFresh(y).replace(',', '')).toBe(String(b * h)); shortSteps(y)
    const z = parallelogramAreaLesson(b, h, h + 1, FEET)
    expect(lastFresh(z).replace(',', '')).toBe(String(b * h)); shortSteps(z)
  }))
})
