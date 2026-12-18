import fc from 'fast-check'
import { orderLesson } from '../../../src/domain/learn/order'
import { lineText } from '../../../src/domain/learn/lines'
import { lessonFor } from '../../../src/domain/learn'
import { reduce, render } from '../../../src/domain/items/orderOfOps'
import type { Tok } from '../../../src/domain/items/orderOfOps'
import { evalExpr } from '../../../src/domain/items/wholeOpsCommon'
import type { LinesLesson } from '../../../src/domain/learn/types'

const says = (l: LinesLesson): string[] => l.steps.map(s => s.say)
const lines = (l: LinesLesson): string[] => l.steps.filter(s => s.line).map(s => lineText(s.line!))
/** The underlined part of the line above each step that has one. */
const unders = (l: LinesLesson): string[] => l.steps.flatMap((s, i) => {
  if (!s.under) return []
  const above = l.steps.slice(0, i).reverse().find(p => p.line)!.line!
  return [lineText(above.slice(s.under[0], s.under[1] + 1))]
})

test('18 − 2 × (4 + 3): parentheses, then multiply, then subtract, in the approved words', () => {
  const l = orderLesson([18, '-', 2, '×', '(', 4, '+', 3, ')'])
  expect(l).toMatchObject({ board: 'lines', skillId: 'order-of-ops', title: '18 − 2 × (4 + 3)' })
  expect(says(l)).toEqual([
    'Write the problem. The order matters: parentheses first, then multiply and divide, then add and subtract.',
    'Parentheses first. 4 plus 3 is 7. Write 7 in its place and copy the rest.',
    'No parentheses are left. Multiply before you subtract. 2 times 7 is 14.',
    'Now subtract. 18 minus 14 is 4.',
    '18 − 2 × (4 + 3) is 4.',
  ])
  expect(lines(l)).toEqual(['18 − 2 × (4 + 3)', '18 − 2 × 7', '18 − 14', '4'])
  expect(unders(l)).toEqual(['(4 + 3)', '2 × 7', '18 − 14'])
  // Only the number just worked out is marked fresh.
  expect(l.steps.slice(1, 4).map(s => s.line!.filter(p => p.fresh).map(p => p.text))).toEqual([['7'], ['14'], ['4']])
  expect(l.steps[4].line).toBeUndefined()
})

test('multiply and divide rank the same and go left to right; so do add and subtract', () => {
  const l = orderLesson([12, '÷', 3, '×', 5, '-', 6])
  expect(says(l).slice(1)).toEqual([
    'Multiply and divide rank the same, so go left to right. 12 divided by 3 is 4. Write 4 in its place and copy the rest.',
    'Multiply before you subtract. 4 times 5 is 20.',
    'Now subtract. 20 minus 6 is 14.',
    '12 ÷ 3 × 5 − 6 is 14.',
  ])
  expect(says(orderLesson([20, '-', 5, '+', 2]))[1]).toMatch(/^Add and subtract rank the same, so go left to right\. 20 minus 5 is 15\./)
  expect(says(orderLesson([2, '×', 3, '×', 4]))[1]).toMatch(/^Go left to right\. 2 times 3 is 6\./)
})

test('more than one operation inside parentheses, and a second pair', () => {
  const l = orderLesson(['(', 5, '+', 2, '×', 3, ')', '-', '(', 9, '-', 4, ')'])
  expect(says(l).slice(1, 5)).toEqual([
    'Parentheses first. Multiply before you add. 2 times 3 is 6. Write 6 in its place and copy the rest.',
    'Still inside the parentheses. 5 plus 6 is 11.',
    'Now the next parentheses. 9 minus 4 is 5.',
    'No parentheses are left. Now subtract. 11 minus 5 is 6.',
  ])
  expect(lines(l)).toEqual(['(5 + 2 × 3) − (9 − 4)', '(5 + 6) − (9 − 4)', '11 − (9 − 4)', '11 − 5', '6'])
  expect(unders(l)).toEqual(['2 × 3', '(5 + 6)', '(9 − 4)', '11 − 5'])
})

const n = fc.integer({ min: 1, max: 30 })
const shapes: fc.Arbitrary<Tok[]>[] = [
  fc.tuple(n, n, n).map(([a, b, c]): Tok[] => [a, '+', b, '×', c]),
  fc.tuple(n, n, n, n).map(([a, b, c, d]): Tok[] => [a * b, '÷', b, '×', c, '+', d]),
  fc.tuple(n, n, n, n).map(([a, b, c, d]): Tok[] => ['(', a, '+', b, ')', '×', c, '-', d]),
  fc.tuple(n, n, n, n).map(([a, b, c, d]): Tok[] => [a, '+', '(', b + c, '-', c, ')', '×', d]),
  fc.tuple(n, n, n, n).map(([a, b, c, d]): Tok[] => [a, '×', b, '+', c, '×', d, '-', 1]),
  fc.tuple(n, n, n).map(([a, b, c]): Tok[] => ['(', a, '+', b, '×', c, ')', '+', '(', b, '+', c, ')']),
]

test('property: the last line is the answer an independent evaluator gets, and every step is short', () => {
  fc.assert(fc.property(fc.oneof(...shapes).filter(t => reduce(t) !== null), toks => {
    const l = orderLesson(toks)
    const written = lines(l)
    expect(written[0]).toBe(render(toks))
    expect(Number(written[written.length - 1].replace(/,/g, ''))).toBe(evalExpr(render(toks)))
    // One operation per line, and every line is worth the same.
    expect(written.length).toBe(toks.filter(t => typeof t === 'string' && '+-×÷'.includes(t)).length + 1)
    for (const w of written) expect(evalExpr(w)).toBe(evalExpr(render(toks)))
    for (const s of l.steps) {
      expect(s.say.split(/\s+/).length).toBeLessThanOrEqual(40)
      expect(s.say).not.toContain('!')
    }
    l.steps.forEach((s, i) => {
      if (!s.under) return
      const above = l.steps[i - 1].line!
      expect(s.under[0]).toBeGreaterThanOrEqual(0)
      expect(s.under[1]).toBeLessThan(above.length)
    })
  }))
})

test('order-of-ops has three registered examples, the approved one first', () => {
  expect([0, 1, 2].map(k => lessonFor('order-of-ops', k)?.title)).toEqual(['18 − 2 × (4 + 3)', '12 ÷ 3 × 5 − 6', '(25 − 7) ÷ 6 + 4 × 9'])
  expect(lessonFor('order-of-ops', 2)?.steps.map(s => s.say).slice(1)).toEqual([
    'Parentheses first. 25 minus 7 is 18. Write 18 in its place and copy the rest.',
    'No parentheses are left. Multiply and divide rank the same, so go left to right. 18 divided by 6 is 3.',
    'Multiply before you add. 4 times 9 is 36.',
    'Now add. 3 plus 36 is 39.',
    '(25 − 7) ÷ 6 + 4 × 9 is 39.',
  ])
})

test('exp-order-of-ops: the same writer with powers after parentheses', () => {
  const l = orderLesson([5, '+', 3, '^', 2, '×', 2], 'exp-order-of-ops')
  expect(l).toMatchObject({ board: 'lines', skillId: 'exp-order-of-ops', title: '5 + 3² × 2' })
  expect(says(l)).toEqual([
    'Write the problem. The order matters: parentheses first, then powers, then multiply and divide, then add and subtract.',
    'Do the power before you multiply. 3² is 3 times 3, which is 9. Write 9 in its place and copy the rest.',
    'Multiply before you add. 9 times 2 is 18.',
    'Now add. 5 plus 18 is 23.',
    '5 + 3² × 2 is 23.',
  ])
  // The power is part of the number's span, so it is underlined with it.
  expect(l.steps[0].line![4]).toEqual({ text: '3', sup: '2' })
  expect(unders(l)).toEqual(['3²', '9 × 2', '5 + 18'])
  expect(says(orderLesson([2, '^', 5, '-', 2]))[1]).toMatch(/^Do the power before you subtract\. 2⁵ is five 2s multiplied, which is 32\./)
})

test('a power on parentheses stays on the board while the parentheses are worked out', () => {
  const l = orderLesson(['(', 9, '-', 5, ')', '^', 2, '÷', 8], 'exp-order-of-ops')
  expect(lines(l)).toEqual(['(9 − 5)² ÷ 8', '4² ÷ 8', '16 ÷ 8', '2'])
  expect(unders(l)).toEqual(['(9 − 5)', '4²', '16 ÷ 8'])
  expect(says(l)[2]).toBe('No parentheses are left. Do the power before you divide. 4² is 4 times 4, which is 16.')
  expect([0, 1, 2].map(k => lessonFor('exp-order-of-ops', k)?.title)).toEqual(['5 + 3² × 2', '(9 − 5)² ÷ 8', '2³ + 4 × (6 − 1)²'])
  expect(lessonFor('exp-order-of-ops', 2)?.steps.map(s => s.say)[2]).toBe('No parentheses are left. Do the power before you multiply. Go left to right. 2³ is 2 times 2 times 2, which is 8.')
})

const small = fc.integer({ min: 1, max: 9 })
const e = fc.integer({ min: 2, max: 4 })
const powerShapes: fc.Arbitrary<Tok[]>[] = [
  fc.tuple(n, small, e, small).map(([a, b, x, c]): Tok[] => [a, '+', b, '^', x, '×', c]),
  fc.tuple(small, small, e, n).map(([a, b, x, c]): Tok[] => ['(', a, '+', b, ')', '^', x, '-', c]),
  fc.tuple(small, e, small, e, n).map(([a, x, b, y, c]): Tok[] => [a, '^', x, '+', c, '×', b, '^', y]),
  fc.tuple(small, e, small).map(([a, x, b]): Tok[] => [a, '^', x, '×', '(', b, '+', 1, ')', '^', 2]),
]

test('property: with powers the last line is still the independent answer, and every line is worth the same', () => {
  fc.assert(fc.property(fc.oneof(...powerShapes).filter(t => reduce(t) !== null), toks => {
    const l = orderLesson(toks, 'exp-order-of-ops')
    const written = lines(l)
    expect(written[0]).toBe(render(toks))
    for (const w of written) expect(evalExpr(w)).toBe(evalExpr(render(toks)))
    expect(written[written.length - 1]).toMatch(/^[\d,]+$/)
    for (const s of l.steps) {
      expect(s.say.split(/\s+/).length).toBeLessThanOrEqual(40)
      expect(s.say).not.toContain('!')
    }
  }))
})
