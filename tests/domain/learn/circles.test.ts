import fc from 'fast-check'
import { circleLesson } from '../../../src/domain/learn/circles'
import { FEET, INCHES } from '../../../src/domain/items/geometry/geoCommon'
import { lastFresh, lines, says, shortSteps } from './figHelpers'

test('circumference: 3.14 times the diameter, then round', () => {
  const l = circleLesson('circumference', 'This is a round rug. How many feet of binding go around its edge?', 'diameter', 8, FEET, 1, '3.14')
  expect(l.skillId).toBe('circumference')
  expect(l.steps[0].figure).toEqual({ kind: 'circle', show: 'diameter', label: '8 ft' })
  expect(says(l)).toEqual([
    'This is a round rug. How many feet of binding go around its edge? Round to the nearest tenth.',
    'Circumference is the distance around a circle. The formula sheet says it is π times the diameter. Use 3.14 for π.',
    'Multiply: 3.14 × 8 = 25.12.',
    'Round to the nearest tenth. The next digit is 2, less than 5, so 25.12 is about 25.1.',
    'The circumference is about 25.1 feet.',
  ])
  expect(lines(l)).toEqual(['3.14 × 8', '25.12', '25.12 is about 25.1'])
})

test('a radius is doubled first; rounding up to a whole number', () => {
  const l = circleLesson('circumference', 'This is a pizza seen from above. How many inches long is the crust around its edge?', 'radius', 7, INCHES, 0, '3.14')
  expect(says(l).slice(1, 3)).toEqual([
    'The picture shows the radius, 7 inches, from the middle to the edge. The diameter goes all the way across: 2 × 7 = 14.',
    'Circumference is the distance around a circle. The formula sheet says it is π times the diameter. Use 3.14 for π.',
  ])
  expect(says(l)[4]).toBe('Round to the nearest whole number. The next digit is 9, 5 or more, so 43.96 is about 44.')
  expect(lastFresh(l)).toBe('44')
})

test('the π key gives the same rounded answer as 3.14', () => {
  const l = circleLesson('circumference', 'This is the drum of a garden hose reel. How many inches of hose does one full wrap around the drum take?', 'diameter', 12, INCHES, 1, 'key')
  expect(says(l).slice(2)).toEqual([
    'On the calculator, press π, then × 12, then =. It shows 37.699 and more digits.',
    'Round to the nearest tenth. The next digit is 9, 5 or more, so 37.699 is about 37.7.',
    'Using 3.14 for π gives 37.68, which also rounds to 37.7.',
    'The circumference is about 37.7 inches.',
  ])
  expect(lines(l)).toEqual(['π × 12', '37.699…', '37.699 is about 37.7'])
})

test('area: radius times radius, never radius times 2; a diameter is halved first', () => {
  const l = circleLesson('area', 'This is a round lid seen from above. What is the area of its top, in square inches?', 'radius', 5, INCHES, 1, '3.14')
  expect(says(l).slice(1)).toEqual([
    'The area of a circle is π times the radius times the radius. Use 3.14 for π.',
    'Radius times radius first: 5 × 5 = 25. That is not 5 × 2.',
    'Then multiply by 3.14: 3.14 × 25 = 78.5. It already has one place after the point.',
    'The area is about 78.5 square inches.',
  ])
  expect(lines(l)).toEqual(['3.14 × 5 × 5', '3.14 × 25', '78.5'])
  const d = circleLesson('area', 'This is a pizza seen from above. How many square inches of pizza is it?', 'diameter', 12, INCHES, 0, '3.14')
  expect(says(d)[1]).toBe('The picture shows the diameter, 12 inches, all the way across. The radius is half of it: 12 ÷ 2 = 6.')
  expect(lastFresh(d)).toBe('113')
  const k = circleLesson('area', 'This is the circle of lawn a sprinkler waters. How many square feet of lawn does it water?', 'radius', 10, FEET, 0, 'key')
  expect(says(k)[3]).toBe('On the calculator, press π, then × 100, then =. It shows 314.159 and more digits.')
  expect(lastFresh(k)).toBe('314')
})

test('property: the answer is π times the measure rounded half up, and every step is short', () => {
  fc.assert(fc.property(fc.integer({ min: 1, max: 400 }), fc.constantFrom('radius', 'diameter' as const), fc.constantFrom(0, 1 as const), fc.constantFrom('circumference', 'area' as const), (t, shown, places, ask) => {
    const x = t / 10
    const r = shown === 'radius' ? x : x / 2
    const exact = (ask === 'circumference' ? 2 * r : r * r) * 3.14
    const l = circleLesson(ask, 'Q?', shown, x, FEET, places as 0 | 1, '3.14')
    const f = 10 ** places
    expect(Number(lastFresh(l).replace(/,/g, ''))).toBeCloseTo(Math.round(Math.round(exact * 1e6) / 1e6 * f) / f, 6)
    shortSteps(l)
  }))
})
