import fc from 'fast-check'
import { rulerLesson } from '../../../src/domain/learn/ruler'
import { lineText } from '../../../src/domain/learn/lines'
import { gcd } from '../../../src/domain/math'
import { lines, says, shortSteps } from './figHelpers'
import type { FigureLesson } from '../../../src/domain/learn/types'

const answer = (l: FigureLesson): string => lineText(l.steps.flatMap(s => s.line ?? []).filter(s => s.fresh).slice(-1))

test('5 3/4 inches: the whole inches, what one space is worth, the spaces past the 5, then together', () => {
  const l = rulerLesson('bolt', 7, 4, 23)
  expect(l.skillId).toBe('read-ruler')
  expect(l.steps[0].figure).toEqual({ kind: 'ruler', unit: 'in', units: 7, ticksPerUnit: 4, mark: 23 })
  expect(says(l)).toEqual([
    'A bolt lies along the ruler from 0 to the arrow. How long is the bolt, in inches?',
    'Find the last whole inch. The arrow is past the 5 but not yet at the 6. So the bolt is 5 inches and part of an inch.',
    'Each inch is cut into 4 equal spaces. So one small space is 1/4 inch.',
    'Count the spaces from the 5 to the arrow: 1, 2, 3. That is 3/4 inch.',
    'Put the whole inches and the part together: 5 and 3/4 is 5 3/4 inches.',
    'The bolt is 5 3/4 inches long.',
  ])
  expect(lines(l)).toEqual(['Whole inches: 5', 'One space = 1/4 inch', '3 spaces = 3/4 inch', '5 3/4 inches'])
  expect(answer(l)).toBe('5 3/4')
})

test('eighths that simplify, a part under 1 inch, and an arrow on a whole inch', () => {
  const l = rulerLesson('nail', 8, 8, 38)
  expect(says(l).slice(3, 5)).toEqual([
    'Count the spaces from the 4 to the arrow: 1, 2, 3, 4, 5, 6. That is 6/8 inch.',
    'Simplify: 6 and 8 can both be divided by 2. 6/8 = 3/4.',
  ])
  expect(answer(l)).toBe('4 3/4')
  const k = rulerLesson('screw', 6, 8, 3)
  expect(says(k)[1]).toBe('Find the last whole inch. The arrow is before the 1, so the screw is less than 1 inch.')
  expect(says(k).pop()).toBe('The screw is 3/8 inch long.')
  const w = rulerLesson('bolt', 8, 4, 24)
  expect(says(w).slice(1)).toEqual(['Find the last whole inch. The arrow is right on the 6.', 'The bolt is 6 inches long.'])
  expect(answer(w)).toBe('6 inches')
})

test('a centimeter ruler read in millimeters: 10 for each centimeter, then the small spaces', () => {
  const l = rulerLesson('screw', 12, 10, 74, 'cm')
  expect(l.steps[0].figure).toEqual({ kind: 'ruler', unit: 'cm', units: 12, ticksPerUnit: 10, mark: 74 })
  expect(says(l)).toEqual([
    'A screw lies along the ruler from 0 to the arrow. How long is the screw, in millimeters?',
    'Find the last whole centimeter: 7. Each centimeter is 10 millimeters, so that is 7 × 10 = 70 millimeters.',
    'Each small space is 1 millimeter. Count the spaces from the 7 to the arrow: 1, 2, 3, 4.',
    'The screw is 74 millimeters long.',
  ])
  expect(lines(l)).toEqual(['7 × 10 = 70', '70 + 4 = 74'])
  expect(says(rulerLesson('nail', 12, 10, 90, 'cm'))[0]).toMatch(/in centimeters\?$/)
  expect(answer(rulerLesson('nail', 12, 10, 90, 'cm'))).toBe('9 centimeters')
})

test('any arrow on an inch or centimeter ruler is read to its length, in short plain steps', () => {
  fc.assert(fc.property(fc.constantFrom(4, 8), fc.integer({ min: 6, max: 12 }), fc.nat(), (tpu, units, k) => {
    const mark = 1 + (k % (units * tpu - 1))
    const l = rulerLesson('bolt', units, tpu as 4 | 8, mark)
    shortSteps(l)
    const w = Math.floor(mark / tpu), r = mark % tpu, g = gcd(r, tpu)
    expect(answer(l)).toBe(r === 0 ? `${w} ${w === 1 ? "inch" : "inches"}` : `${w > 0 ? `${w} ` : ''}${r / g}/${tpu / g}`)
  }))
  fc.assert(fc.property(fc.integer({ min: 10, max: 15 }), fc.nat(), (units, k) => {
    const mark = 1 + (k % (units * 10 - 1))
    const l = rulerLesson('wire', units, 10, mark, 'cm')
    shortSteps(l)
    expect(answer(l)).toBe(mark % 10 === 0 ? `${mark / 10} ${mark === 10 ? "centimeter" : "centimeters"}` : String(mark))
  }))
})
