import fc from 'fast-check'
import { boxVolumeLesson, cubesLesson } from '../../../src/domain/learn/volumeBox'
import { FEET, INCHES } from '../../../src/domain/items/geometry/geoCommon'
import { lastFresh, lines, says, shortSteps } from './figHelpers'

test('a stack of cubes: one layer, then the layers', () => {
  const l = cubesLesson(4, 3, 3, FEET)
  expect(l.skillId).toBe('volume-box')
  expect(l.steps[0].figure).toEqual({ kind: 'unitGrid', cols: 4, rows: 3, layers: 3 })
  expect(says(l)).toEqual([
    'Each small cube is 1 cubic foot. What is the volume of the whole stack, in cubic feet?',
    'Volume is how many cubes fill the space. Look at the top layer: 4 cubes across and 3 going back.',
    'One layer: 4 × 3 = 12 cubes.',
    'Count the layers going down: 1, 2, 3.',
    '3 layers of 12 cubes: 3 × 12 = 36.',
    'The volume is 36 cubic feet.',
  ])
  expect(lines(l)).toEqual(['1 layer: 4 × 3 = 12', '3 layers', '3 × 12 = 36'])
})

test('a box: the bottom first, then its height in layers', () => {
  const l = boxVolumeLesson('This is a wooden crate. What is its volume, in cubic feet?', 6, 4, 3, FEET, 'base')
  expect(l.steps[0].figure).toMatchObject({ kind: 'solid', solid: 'box', labels: { length: '6 ft', width: '4 ft', height: '3 ft' } })
  expect(says(l).slice(1)).toEqual([
    'Find the area of the bottom first: length × width, 6 × 4 = 24. That many cubes cover the bottom.',
    'The box is 3 feet tall, so it holds 3 layers like that: 24 × 3 = 72.',
    'The volume is 72 cubic feet.',
  ])
  expect(lines(l)).toEqual(['Bottom: 6 × 4 = 24', '24 × 3 = 72'])
})

test('length times width times height, two numbers at a time', () => {
  const l = boxVolumeLesson('This is a toolbox. What is its volume, in cubic inches?', 20, 8, 10, INCHES, 'lwh')
  expect(says(l).slice(1)).toEqual([
    'The formula sheet says the volume of a box is length × width × height.',
    'Multiply two at a time: 20 × 8 = 160.',
    'Then 160 × 10 = 1,600.',
    'The volume is 1,600 cubic inches.',
  ])
  expect(lines(l)).toEqual(['20 × 8 × 10', '160 × 10', '1,600'])
})

test('property: the answer on the board is the volume, and every step is short', () => {
  fc.assert(fc.property(fc.integer({ min: 1, max: 40 }), fc.integer({ min: 1, max: 40 }), fc.integer({ min: 1, max: 40 }), fc.boolean(), (a, b, c, base) => {
    const l = boxVolumeLesson('Q?', a, b, c, FEET, base ? 'base' : 'lwh')
    expect(lastFresh(l).replace(/,/g, '')).toBe(String(a * b * c)); shortSteps(l)
    const k = cubesLesson(a, b, 1 + (c % 9), FEET)
    expect(lastFresh(k).replace(/,/g, '')).toBe(String(a * b * (1 + (c % 9)))); shortSteps(k)
  }))
})
