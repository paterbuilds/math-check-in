import fc from 'fast-check'
import { expEvaluateLesson, expMeaningLesson } from '../../../src/domain/learn/powers'
import { lineText } from '../../../src/domain/learn/lines'
import { lessonFor } from '../../../src/domain/learn'
import { evalExpr } from '../../../src/domain/items/wholeOpsCommon'
import type { LinesLesson } from '../../../src/domain/learn/types'

const says = (l: LinesLesson): string[] => l.steps.map(s => s.say)
const lines = (l: LinesLesson): string[] => l.steps.filter(s => s.line).map(s => lineText(s.line!))
const short = (l: LinesLesson): void => {
  for (const s of l.steps) {
    expect(s.say.split(/\s+/).length).toBeLessThanOrEqual(40)
    expect(s.say).not.toContain('!')
  }
}

test('3⁴ is written out as four 3s multiplied', () => {
  const l = expMeaningLesson(3, 4)
  expect(l).toMatchObject({ board: 'lines', skillId: 'exp-meaning', title: '3⁴' })
  expect(says(l)).toEqual([
    'Write the problem. It has a big 3 and a small 4.',
    'The small 4 says how many 3s to multiply. Write 3 four times with a times sign between them.',
    '3⁴ means 3 × 3 × 3 × 3. It does not mean 3 × 4.',
  ])
  expect(l.steps[0].line).toEqual([{ text: '3', sup: '4' }])
  expect(lines(l)).toEqual(['3⁴', '3 × 3 × 3 × 3'])
  expect(l.steps[1].under).toEqual([0, 0])
  // Every 3 on the new line is new; the times signs are not marked.
  expect(l.steps[1].line!.filter(p => p.fresh).map(p => p.text)).toEqual(['3', '3', '3', '3'])
  expect(l.steps[2].line).toBeUndefined()
})

test('a power lesson refuses a power or base under 2', () => {
  expect(() => expMeaningLesson(3, 1)).toThrow()
  expect(() => expMeaningLesson(1, 3)).toThrow()
  expect(() => expMeaningLesson(2.5, 2)).toThrow()
})

test('property: the written-out line has the power count of the base and is worth the power', () => {
  fc.assert(fc.property(fc.integer({ min: 2, max: 12 }), fc.integer({ min: 2, max: 8 }), (base, exp) => {
    const l = expMeaningLesson(base, exp)
    const out = lines(l)[1]
    expect(out.split(' × ')).toEqual(Array(exp).fill(String(base)))
    expect(evalExpr(out)).toBe(base ** exp)
    short(l)
  }))
})

test('exp-meaning has three registered examples', () => {
  expect([0, 1, 2].map(k => lessonFor('exp-meaning', k)?.title)).toEqual(['3⁴', '7²', '10⁵'])
})

test('3⁴ is worked out one multiplication per line', () => {
  const l = expEvaluateLesson(3, 4)
  expect(l).toMatchObject({ board: 'lines', skillId: 'exp-evaluate', title: '3⁴' })
  expect(says(l)).toEqual([
    'Write the problem. It has a big 3 and a small 4.',
    'The small 4 says how many 3s to multiply. Write 3 four times with a times sign between them.',
    'Multiply the first two. 3 times 3 is 9. Write 9 and copy the rest.',
    'Keep going from the left. 9 times 3 is 27.',
    'One more. 27 times 3 is 81.',
    '3⁴ is 81.',
  ])
  expect(lines(l)).toEqual(['3⁴', '3 × 3 × 3 × 3', '9 × 3 × 3', '27 × 3', '81'])
  // Each step underlines the two numbers it multiplies, and its answer is the new number on the next line.
  expect(l.steps.slice(2, 5).map(s => s.under)).toEqual([[0, 4], [0, 4], [0, 4]])
  expect(l.steps.slice(2, 5).map(s => s.line!.filter(p => p.fresh).map(p => p.text))).toEqual([['9'], ['27'], ['81']])
})

test('a square is one multiplication', () => {
  expect(says(expEvaluateLesson(12, 2)).slice(2)).toEqual(['Multiply. 12 times 12 is 144.', '12² is 144.'])
  expect(says(expEvaluateLesson(6, 3)).slice(2, 4)).toEqual(['Multiply the first two. 6 times 6 is 36. Write 36 and copy the rest.', 'One more. 36 times 6 is 216.'])
})

test('property: the last line is the power worked out independently, and every line is worth the same', () => {
  fc.assert(fc.property(fc.integer({ min: 2, max: 12 }), fc.integer({ min: 2, max: 8 }), (base, exp) => {
    const l = expEvaluateLesson(base, exp)
    const written = lines(l)
    expect(written.length).toBe(exp + 1)
    expect(Number(written[written.length - 1].replace(/,/g, ''))).toBe(base ** exp)
    for (const w of written.slice(1)) expect(evalExpr(w)).toBe(base ** exp)
    l.steps.forEach((s, i) => { if (s.under) expect(s.under[1]).toBeLessThan(l.steps[i - 1].line!.length) })
    short(l)
  }))
})

test('exp-evaluate has three registered examples', () => {
  expect([0, 1, 2].map(k => lessonFor('exp-evaluate', k)?.title)).toEqual(['3⁴', '2⁵', '6³'])
})
