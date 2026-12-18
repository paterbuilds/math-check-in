import fc from 'fast-check'
import { holeLesson, houseLesson, lShapeLesson } from '../../../src/domain/learn/areaComposite'
import { FEET } from '../../../src/domain/items/geometry/geoCommon'
import { lastFresh, lines, says, shortSteps } from './figHelpers'

const ROOM = { a: 10, b: 8, c: 12, d: 10, e: 22, f: 18 }
const DECK = { a: 8, b: 6, c: 10, d: 8, e: 18, f: 14 }

test('an L-shape split into two rectangles, after finding the side with no number', () => {
  const l = lShapeLesson('This is the floor plan of an L-shaped room.', ROOM, 'b', FEET, 'split')
  expect(l.skillId).toBe('area-composite')
  expect(l.steps[0].figure).toMatchObject({ kind: 'shape2d', shape: 'lShape', labels: { a: '10 ft', c: '12 ft', d: '10 ft', e: '22 ft', f: '18 ft' } })
  expect(says(l)).toEqual([
    'This is the floor plan of an L-shaped room. What is its area, in square feet?',
    'One side has no number. Up the left side is 18 feet. On the right, the missing side and 10 feet make the same height. So it is 18 − 10 = 8.',
    'Cut the shape with a line across into two rectangles: a top piece 10 by 8 and a bottom piece 22 by 10.',
    'Top piece: 10 × 8 = 80.',
    'Bottom piece: 22 × 10 = 220.',
    'Add the two pieces: 80 + 220 = 300.',
    'The area is 300 square feet.',
  ])
  expect(lines(l)).toEqual(['18 − 10 = 8', 'Top: 10 × 8 = 80', 'Bottom: 22 × 10 = 220', '80 + 220 = 300'])
})

test('the same kind of L-shape as a big rectangle with the corner taken away', () => {
  const l = lShapeLesson('This drawing shows an L-shaped deck from above.', DECK, 'c', FEET, 'subtract')
  expect(says(l).slice(1)).toEqual([
    'One side has no number. Across the bottom is 18 feet. Across the top, 8 feet and the missing side make the same width. So it is 18 − 8 = 10.',
    'Fill in the missing corner to make one big rectangle, 18 by 14. Its area is 18 × 14 = 252.',
    'The missing corner is 10 by 6: 10 × 6 = 60.',
    'Take the corner away: 252 − 60 = 192.',
    'The area is 192 square feet.',
  ])
  expect(lines(l)).toEqual(['18 − 8 = 10', 'Big: 18 × 14 = 252', 'Corner: 10 × 6 = 60', '252 − 60 = 192'])
})

test('a wall with a roof triangle on top, and a yard less a patio', () => {
  const h = houseLesson('garage', 12, 8, 5)
  expect(h.steps[0].figure).toMatchObject({ kind: 'shape2d', shape: 'houseShape', labels: { width: '12 ft', height: '8 ft', slant: '5 ft' } })
  expect(says(h).slice(1)).toEqual([
    'The wall is a rectangle with a triangle on top. Find each one, then add.',
    'Rectangle: 12 × 8 = 96.',
    'Triangle: the base is 12 and the height is 5. 12 × 5 = 60, and half of that is 60 ÷ 2 = 30.',
    'Add: 96 + 30 = 126.',
    'The area is 126 square feet.',
  ])
  expect(lines(h)).toEqual(['Rectangle: 12 × 8 = 96', 'Triangle: 12 × 5 ÷ 2 = 30', '96 + 30 = 126'])
  const y = holeLesson({ outer: 'yard', inner: 'patio', rest: 'lawn' }, 40, 25, 12, 10, FEET)
  expect(says(y)).toEqual([
    'The shaded part of this yard is lawn; the patio is not. How many square feet of lawn are there?',
    'Find the whole yard, then take the patio away.',
    'Whole yard: 40 × 25 = 1,000.',
    'Patio: 12 × 10 = 120.',
    'Take the patio away: 1,000 − 120 = 880.',
    'The area is 880 square feet.',
  ])
  expect(lastFresh(y)).toBe('880')
})

test('property: both L-shape methods and every missing side give the same area, and every step is short', () => {
  fc.assert(fc.property(fc.integer({ min: 3, max: 30 }), fc.integer({ min: 3, max: 30 }), fc.integer({ min: 3, max: 30 }), fc.integer({ min: 3, max: 30 }), fc.constantFrom('a', 'b', 'c', 'd' as const), (a, b, c, d, m) => {
    const dims = { a, b, c, d, e: a + c, f: b + d }
    for (const method of ['split', 'subtract'] as const) {
      const l = lShapeLesson('Q.', dims, m, FEET, method)
      expect(lastFresh(l).replace(',', '')).toBe(String(a * b + (a + c) * d)); shortSteps(l)
    }
    const h = houseLesson('shed', 2 * a, b, c)
    expect(lastFresh(h).replace(',', '')).toBe(String(2 * a * b + a * c)); shortSteps(h)
  }))
})
