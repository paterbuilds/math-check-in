import fc from 'fast-check'
import { boxSurfaceLesson, cylinderVolumeLesson, trapezoidLesson } from '../../../src/domain/learn/formulaSheet'
import { FEET, INCHES } from '../../../src/domain/items/geometry/geoCommon'
import { lastFresh, lines, says, shortSteps } from './figHelpers'

test('a cylinder: find its line on the sheet, put the numbers in, then round', () => {
  const l = cylinderVolumeLesson('This paint can is a cylinder. How many cubic inches of paint does it hold?', 3, 8, INCHES, 0)
  expect(l.skillId).toBe('formula-sheet')
  expect(l.steps[0].figure).toMatchObject({ kind: 'solid', solid: 'cylinder', labels: { radius: '3 in', height: '8 in' } })
  expect(says(l)).toEqual([
    'This paint can is a cylinder. How many cubic inches of paint does it hold? Round to the nearest whole number.',
    'Find the cylinder on the formula sheet. Its volume is π times the radius times the radius times the height.',
    'Put in the radius, 3, and the height, 8. Use 3.14 for π.',
    'Radius times radius: 3 × 3 = 9. Then times the height: 9 × 8 = 72.',
    'Multiply by 3.14: 3.14 × 72 = 226.08.',
    'Round to the nearest whole number. The next digit is 0, less than 5, so 226.08 is about 226.',
    'The volume is about 226 cubic inches.',
  ])
  expect(lines(l)).toEqual(['3.14 × 3 × 3 × 8', '3.14 × 72', '226.08', '226.08 is about 226'])
})

test('a trapezoid: add the parallel sides, times the height, then half', () => {
  const l = trapezoidLesson('This is a garden bed, shaped like a trapezoid. How many square feet of ground does it cover?', 6, 10, 5, FEET)
  expect(l.steps[0].figure).toMatchObject({ kind: 'shape2d', shape: 'trapezoid', labels: { top: '6 ft', bottom: '10 ft', height: '5 ft' } })
  expect(says(l).slice(1)).toEqual([
    'Find the trapezoid on the formula sheet. Its area is 1/2 times the height times the two parallel sides added together.',
    'Add the parallel sides, top and bottom: 6 + 10 = 16.',
    'Times the height: 16 × 5 = 80.',
    'Half of that: 80 ÷ 2 = 40.',
    'The area is 40 square feet.',
  ])
  expect(lines(l)).toEqual(['(6 + 10) × 5 ÷ 2', '16 × 5 ÷ 2', '80 ÷ 2', '40'])
})

test('a box surface area: three matching pairs of faces, or the formula', () => {
  const f = boxSurfaceLesson('This gift box is a rectangular prism. How many square inches of wrapping paper cover it, with no overlap?', 10, 6, 4, INCHES, 'faces')
  expect(says(f).slice(1)).toEqual([
    'A box has 6 flat faces in 3 matching pairs. Find one face of each pair, then double it.',
    'Top and bottom: 10 × 6 = 60. Two of them make 120.',
    'Front and back: 10 × 4 = 40. Two of them make 80.',
    'The two ends: 6 × 4 = 24. Two of them make 48.',
    'Add the three pairs: 120 + 80 + 48 = 248.',
    'The surface area is 248 square inches.',
  ])
  expect(lines(f)).toEqual(['Top, bottom: 2 × 60 = 120', 'Front, back: 2 × 40 = 80', 'Ends: 2 × 24 = 48', '120 + 80 + 48 = 248'])
  const g = boxSurfaceLesson('This shipping box is a rectangular prism. How many square inches of cardboard make it, with no overlap?', 12, 8, 6, INCHES, 'formula')
  expect(says(g).slice(1, 3)).toEqual([
    'The formula sheet says: 2 times length times width, plus 2 times length times height, plus 2 times width times height.',
    '2 × 12 × 8 = 192.',
  ])
  expect(lines(g)).toEqual(['2 × 12 × 8 = 192', '2 × 12 × 6 = 144', '2 × 8 × 6 = 96', '192 + 144 + 96 = 432'])
})

test('property: the answers on the board match the formulas, and every step is short', () => {
  fc.assert(fc.property(fc.integer({ min: 1, max: 30 }), fc.integer({ min: 1, max: 30 }), fc.integer({ min: 1, max: 30 }), fc.boolean(), (a, b, c, faces) => {
    const s = boxSurfaceLesson('Q?', a, b, c, INCHES, faces ? 'faces' : 'formula')
    expect(lastFresh(s).replace(/,/g, '')).toBe(String(2 * (a * b + a * c + b * c))); shortSteps(s)
    const t = trapezoidLesson('Q?', a, a + b, 2 * c, FEET)
    expect(lastFresh(t).replace(/,/g, '')).toBe(String((2 * a + b) * c)); shortSteps(t)
    const y = cylinderVolumeLesson('Q?', a, c, INCHES, 0)
    expect(lastFresh(y).replace(/,/g, '')).toBe(String(Math.round(Math.round(3.14 * a * a * c * 100) / 100))); shortSteps(y)
  }))
})
