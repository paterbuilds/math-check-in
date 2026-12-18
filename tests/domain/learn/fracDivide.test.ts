import fc from 'fast-check'
import { fitLesson, fracDivideLesson } from '../../../src/domain/learn/fracDivide'
import { gcd } from '../../../src/domain/learn/fracSimplify'
import { lessonFor } from '../../../src/domain/learn'
import type { Factor } from '../../../src/domain/learn/fracMultiply'
import type { LinesLesson } from '../../../src/domain/learn/types'
import { lastBars, lastLine, lines, says, shortSteps, worth } from './fracHelpers'

test('3 ÷ 1/4 with a picture: how many fourths fit in 3', () => {
  const l = fitLesson(3, 4)
  expect(l).toMatchObject({ board: 'lines', skillId: 'frac-divide', title: '3 ÷ 1/4' })
  expect(says(l)).toEqual([
    'What is 3 ÷ 1/4? It asks how many fourths fit in 3. Draw 3 wholes.',
    'Cut each whole into 4 equal parts. Each part is 1/4.',
    'Count the parts. Each whole holds 4 fourths, and there are 3 wholes. 3 × 4 = 12.',
    'So 12 fourths fit in 3.',
    '3 ÷ 1/4 = 12. Dividing by 1/4 gives the same answer as multiplying by 4.',
  ])
  expect(lines(l)).toEqual(['3 ÷ 1/4', '3 × 4 = 12', '12'])
  expect(l.steps[2].note).toBe(true)
  expect(l.steps[0].bars!.map(b => [b.parts, b.shaded])).toEqual([[1, 1], [1, 1], [1, 1]])
  expect(lastBars(l)!.map(b => b.cells)).toEqual([['1', '2', '3', '4'], ['5', '6', '7', '8'], ['9', '10', '11', '12']])
  expect(() => fitLesson(4, 4)).toThrow()
  expect(() => fitLesson(2, 6)).toThrow()
})

test('3/4 ÷ 3/8: flip the second fraction and multiply', () => {
  const l = fracDivideLesson([3, 4], [3, 8])
  expect(says(l)).toEqual([
    'What is 3/4 ÷ 3/8? To divide by a fraction, flip the second fraction and multiply.',
    'Flip 3/8 to get 8/3: the top and bottom swap places. Change ÷ to ×.',
    'Top times top: 3 × 8 = 24. Bottom times bottom: 4 × 3 = 12.',
    'Write 24 on top and 12 on the bottom.',
    '24/12 is 24 ÷ 12 = 2 wholes.',
    '3/4 ÷ 3/8 = 2.',
  ])
  expect(lines(l)).toEqual(['3/4 ÷ 3/8', '3/4 × 8/3', '3 × 8 over 4 × 3', '24/12', '2'])
})

test('whole numbers are written over 1 before flipping', () => {
  expect(lines(fracDivideLesson(6, [3, 4]))).toEqual(['6 ÷ 3/4', '6/1 ÷ 3/4', '6/1 × 4/3', '6 × 4 over 1 × 3', '24/3', '8'])
  const l = fracDivideLesson([3, 4], 2)
  expect(says(l)[1]).toBe('2 is 2 wholes, so it is 2/1.')
  expect(says(l)[2]).toBe('Flip 2/1 to get 1/2: the top and bottom swap places. Change ÷ to ×.')
  expect(lastLine(l)).toEqual([{ text: '', num: '3', den: '8', fresh: true }])
})

test('property: the answer on the board is the quotient in simplest form', () => {
  const proper = fc.integer({ min: 2, max: 12 }).chain(d => fc.tuple(fc.integer({ min: 1, max: d - 1 }), fc.constant(d)))
  const side = fc.oneof(proper, fc.integer({ min: 2, max: 9 }))
  fc.assert(fc.property(side, side, (a: Factor, b: Factor) => {
    fc.pre(typeof a !== 'number' || typeof b !== 'number')
    const v = (x: Factor): number => (typeof x === 'number' ? x : x[0] / x[1])
    const l = fracDivideLesson(a, b)
    const ans = lastLine(l)[0]
    expect(worth(ans)).toBeCloseTo(v(a) / v(b), 9)
    if (ans.num !== undefined) {
      expect(gcd(Number(ans.num), Number(ans.den))).toBe(1)
      expect(Number(ans.num)).toBeLessThan(Number(ans.den))
    }
    shortSteps(l)
  }))
  fc.assert(fc.property(fc.integer({ min: 1, max: 3 }), fc.integer({ min: 2, max: 5 }), (k, d) => {
    const l = fitLesson(k, d)
    expect(Number(lastLine(l)[0].text)).toBe(k * d)
    shortSteps(l)
  }))
})

test('frac-divide has three examples, the picture first', () => {
  const three = [0, 1, 2].map(k => lessonFor('frac-divide', k) as LinesLesson)
  expect(three.map(l => l.title)).toEqual(['3 ÷ 1/4', '3/4 ÷ 3/8', '5/6 ÷ 2/3'])
  expect(lines(three[2]).slice(-3)).toEqual(['15/12', '1 3/12', '1 1/4'])
  three.forEach(shortSteps)
})
