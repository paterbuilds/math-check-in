import fc from 'fast-check'
import { gridAreaLesson, rectAreaLesson } from '../../../src/domain/learn/areaRect'
import { FEET, METERS } from '../../../src/domain/items/geometry/geoCommon'
import { lastFresh, lines, says, shortSteps } from './figHelpers'

test('a grid: one row counted, then rows times squares in a row', () => {
  const l = gridAreaLesson(6, 4, FEET)
  expect(l.skillId).toBe('area-rect')
  expect(l.steps[0].figure).toEqual({ kind: 'unitGrid', cols: 6, rows: 4 })
  expect(says(l)).toEqual([
    'Each small square is 1 square foot. What is the area of the rectangle, in square feet?',
    'Area is how many squares cover the inside. Count the squares in one row: 1, 2, 3, 4, 5, 6.',
    'Count the rows: 1, 2, 3, 4. There are 4 rows of 6 squares.',
    'Instead of counting every square, multiply: 4 × 6 = 24.',
    'The area is 24 square feet.',
  ])
  expect(lines(l)).toEqual(['1 row = 6 squares', '4 rows', '4 × 6 = 24'])
})

test('a rectangle is length times width, a square is side times side, and a decimal works the same way', () => {
  const r = rectAreaLesson('A rectangular patio is 14 feet long and 9 feet wide. How many square feet of pavers will cover it?', 14, 9, FEET)
  expect(r.steps[0].figure).toEqual({ kind: 'shape2d', shape: 'rectangle', labels: { width: '14 ft', height: '9 ft' } })
  expect(says(r).slice(1)).toEqual([
    'Area is the space inside. For a rectangle, multiply the length by the width: 14 feet and 9 feet.',
    'Multiply: 14 × 9 = 126.',
    'The area is 126 square feet.',
  ])
  expect(lines(r)).toEqual(['14 × 9', '126'])
  const s = rectAreaLesson('A square rug is 7 feet on each side. How many square feet of floor does it cover?', 7, 7, FEET)
  expect(s.steps[0].figure).toEqual({ kind: 'shape2d', shape: 'square', labels: { width: '7 ft' } })
  expect(says(s)[1]).toBe('Area is the space inside. All four sides of a square are the same, so multiply the side by itself.')
  expect(lines(s)).toEqual(['7 × 7', '49'])
  const d = rectAreaLesson('A rectangular lawn is 12.5 meters long and 8 meters wide. How many square meters of sod will cover it?', 12.5, 8, METERS)
  expect(lines(d)).toEqual(['12.5 × 8', '100'])
})

test('property: the answer on the board is the area, and every step is short', () => {
  fc.assert(fc.property(fc.integer({ min: 2, max: 12 }), fc.integer({ min: 2, max: 9 }), fc.integer({ min: 1, max: 999 }), fc.integer({ min: 1, max: 99 }), (c, r, a, b) => {
    const g = gridAreaLesson(c, r, FEET)
    expect(lastFresh(g)).toBe(String(c * r)); shortSteps(g)
    const x = rectAreaLesson('Q?', a / 10, b, FEET)
    expect(Number(lastFresh(x).replace(/,/g, ''))).toBeCloseTo(a * b / 10, 6); shortSteps(x)
  }))
})
