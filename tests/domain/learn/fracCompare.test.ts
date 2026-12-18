import fc from 'fast-check'
import { compareBarsLesson, compareCommonLesson, compareCrossLesson, type Pair } from '../../../src/domain/learn/fracCompare'
import { lessonFor } from '../../../src/domain/learn'
import type { LinesLesson } from '../../../src/domain/learn/types'
import { lastBars, lastLine, lines, says, shortSteps, worth } from './fracHelpers'

test('2/3 or 3/5 with bars: the longer shading is the greater fraction', () => {
  const l = compareBarsLesson([2, 3], [3, 5])
  expect(l).toMatchObject({ board: 'lines', skillId: 'frac-compare', title: '2/3 or 3/5' })
  expect(says(l)).toEqual([
    'Which is greater, 2/3 or 3/5? Draw two bars the same length, one under the other.',
    'Cut the first bar into 3 equal parts and shade 2. That is 2/3.',
    'Cut the second bar into 5 equal parts and shade 3. That is 3/5.',
    'Look where the shading ends. The shading for 2/3 goes further.',
    '2/3 is greater than 3/5. With bars the same length, the longer shading is the greater fraction.',
  ])
  // The bars start uncut, and each is cut and shaded on its own step.
  expect(l.steps.slice(0, 3).map(s => s.bars!.map(b => [b.parts, b.shaded]))).toEqual([[[1, 0], [1, 0]], [[3, 2], [1, 0]], [[3, 2], [5, 3]]])
  expect(lines(l)).toEqual(['2/3 is greater than 3/5'])
})

test('2/3 or 3/5 by a common denominator: each is multiplied by the other bottom number', () => {
  const l = compareCommonLesson([2, 3], [3, 5])
  expect(says(l)).toEqual([
    'Which is greater, 2/3 or 3/5? The bottom numbers are different, so the parts are different sizes. Make the bottom numbers match.',
    'Multiply the top and bottom of 2/3 by 5, the other bottom number. 2 × 5 = 10 and 3 × 5 = 15.',
    'Now multiply the top and bottom of 3/5 by 3. 3 × 3 = 9 and 5 × 3 = 15.',
    'Both bottom numbers are 15 now, so compare the tops. 10 is more than 9.',
    '10/15 is the same amount as 2/3. Write the answer with the fractions you started with.',
    '2/3 is greater than 3/5. When the bottom numbers match, the bigger top number is the greater fraction.',
  ])
  expect(lines(l)).toEqual(['2/3 or 3/5', '2/3 = 2 × 5 over 3 × 5 = 10/15', '3/5 = 3 × 3 over 5 × 3 = 9/15', '10/15 is greater than 9/15', '2/3 is greater than 3/5'])
})

test('when one bottom number is a multiple of the other, only one fraction changes', () => {
  const l = compareCommonLesson([3, 4], [5, 8])
  expect(says(l).slice(1, 4)).toEqual([
    '8 is 4 × 2, so only 3/4 has to change. Multiply its top and bottom by 2. 3 × 2 = 6 and 4 × 2 = 8.',
    'Both bottom numbers are 8 now, so compare the tops. 6 is more than 5.',
    '6/8 is the same amount as 3/4. Write the answer with the fractions you started with.',
  ])
  // The greater fraction is the one that did not change.
  expect(says(compareCommonLesson([3, 4], [7, 8]))[3]).toBe('So 7/8 is the greater one. Write the answer with the fractions you started with.')
  expect(lines(compareCommonLesson([5, 6], [2, 3]))).toEqual(['5/6 or 2/3', '2/3 = 2 × 2 over 3 × 2 = 4/6', '5/6 is greater than 4/6', '5/6 is greater than 2/3'])
})

test('2/3 or 3/5 by cross-multiplying: the bigger answer belongs to the greater fraction', () => {
  const l = compareCrossLesson([2, 3], [3, 5])
  expect(says(l)).toEqual([
    'Which is greater, 2/3 or 3/5? A quick check is to multiply across.',
    'Multiply the top of 2/3 by the bottom of 3/5. 2 × 5 = 10. This answer belongs to 2/3.',
    'Multiply the top of 3/5 by the bottom of 2/3. 3 × 3 = 9. This answer belongs to 3/5.',
    '10 is more than 9, and 10 belongs to 2/3.',
    '2/3 is greater than 3/5. The bigger answer belongs to the greater fraction.',
  ])
  expect(lines(l)).toEqual(['2/3 or 3/5', '2 × 5 = 10   for 2/3', '3 × 3 = 9   for 3/5', '2/3 is greater than 3/5'])
  expect(says(compareCrossLesson([3, 5], [2, 3]))[3]).toBe('10 is more than 9, and 10 belongs to 2/3.')
})

test('a compare lesson refuses equal fractions, and a common denominator lesson refuses matching bottoms', () => {
  expect(() => compareBarsLesson([1, 2], [2, 4])).toThrow()
  expect(() => compareCrossLesson([5, 4], [2, 3])).toThrow()
  expect(() => compareCommonLesson([3, 8], [5, 8])).toThrow()
})

test('property: every method ends by writing the greater fraction first', () => {
  const one = fc.integer({ min: 2, max: 12 }).chain(d => fc.tuple(fc.integer({ min: 1, max: d - 1 }), fc.constant(d)))
  fc.assert(fc.property(fc.tuple(one, one).filter(([a, b]) => a[0] * b[1] !== b[0] * a[1]), ([a, b]: [Pair, Pair]) => {
    const [g, l] = a[0] / a[1] > b[0] / b[1] ? [a, b] : [b, a]
    const lessons = [compareBarsLesson(a, b), compareCrossLesson(a, b), ...(a[1] === b[1] ? [] : [compareCommonLesson(a, b)])]
    for (const lesson of lessons) {
      const fr = lastLine(lesson).filter(p => p.num !== undefined)
      expect(fr.map(p => [Number(p.num), Number(p.den)])).toEqual([g, l])
      // Every "is greater than" line is true.
      for (const s of lesson.steps) {
        const f = (s.line ?? []).filter(p => p.num !== undefined)
        if ((s.line ?? []).some(p => p.text === 'is greater than')) expect(worth(f[0])).toBeGreaterThan(worth(f[1]))
        if ((s.line ?? []).some(p => p.text === '=')) for (const x of f.filter(p => /^\d+$/.test(p.num!))) expect(worth(x)).toBeCloseTo(worth(f[0]), 9)
      }
      shortSteps(lesson)
    }
    expect(lastBars(lessons[0])!.map(x => [x.shaded, x.parts])).toEqual([a, b])
  }))
})

test('frac-compare has four registered examples: bars, a common denominator twice, then cross-multiplying', () => {
  const four = [0, 1, 2, 3].map(k => lessonFor('frac-compare', k) as LinesLesson)
  expect(four.map(l => l.title)).toEqual(['2/3 or 3/5', '3/4 or 5/8', '2/5 or 3/7', '5/6 or 7/9'])
  expect(four.map(l => says(l)[1].split(' ').slice(0, 3).join(' '))).toEqual(['Cut the first', '8 is 4', 'Multiply the top', 'Multiply the top'])
  expect(says(four[3])[0]).toContain('multiply across')
  four.forEach(shortSteps)
})
