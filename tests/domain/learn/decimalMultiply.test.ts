import fc from 'fast-check'
import { decimalMultiplyLesson } from '../../../src/domain/learn/decimal'
import { lessonFor } from '../../../src/domain/learn'
import type { Lesson } from '../../../src/domain/learn/types'

/** What a row shows by the end of the lesson, left to right, decimal point included. */
const rowText = (l: Lesson, row: string): string =>
  l.steps.flatMap(s => s.marks).filter(m => m.row === row && !m.strike)
    .sort((x, y) => (y.col - (y.text === '.' ? 0.5 : 0)) - (x.col - (x.text === '.' ? 0.5 : 0))).map(m => m.text).join('')
const says = (l: Lesson): string[] => l.steps.map(s => s.say)

test('3.4 × 2.6 multiplies as 34 × 26, then counts the digits after the points', () => {
  const l = decimalMultiplyLesson('3.4', '2.6')
  expect(l).toMatchObject({ skillId: 'dec-multiply', title: '3.4 × 2.6', sign: '×', cols: 3, decimals: 2, partials: true })
  expect(says(l)).toEqual([
    'Write 3.4 on top and 2.6 under it. Line up the last digits. For now, multiply as if there were no decimal points.',
    'Start with the 6 in 2.6. 6 times 4 is 24. Write 4 and carry the 2.',
    '6 times 3 is 18, plus the carried 2 is 20. There are no more digits, so write 20.',
    'Now multiply by the 2. It is one place to the left, so write a 0 on the right first.',
    '2 times 4 is 8. Write 8.',
    '2 times 3 is 6. Write 6.',
    'Now add the two rows. Start on the right. 4 plus 0 is 4. Write 4.',
    'Next column. 0 plus 8 is 8. Write 8.',
    'Next column. 2 plus 6 is 8. Write 8.',
    'Count the digits after the points. 3.4 has 1 and 2.6 has 1. That makes 2, so put the point 2 digits from the right.',
    '3.4 times 2.6 is 8.84.',
  ])
  expect(l.steps[9].marks).toEqual([{ row: 'sum', col: 2, text: '.' }])
  expect(rowText(l, 'top')).toBe('3.4')
  expect(rowText(l, 'bottom')).toBe('2.6')
  expect(rowText(l, 'part1')).toBe('204')
  expect(rowText(l, 'part2')).toBe('680')
  expect(rowText(l, 'sum')).toBe('8.84')
})

test('one digit is one row; a 0 at the end of the answer can be left off', () => {
  const one = decimalMultiplyLesson('1.2', '4')
  expect(one.partials).toBeUndefined()
  expect(says(one)).toEqual([
    'Write 1.2 on top and 4 under it. Line up the last digits. For now, multiply as if there were no decimal points.',
    'Multiply each digit by 4. 4 times 2 is 8. Write 8.',
    '4 times 1 is 4. Write 4.',
    'Count the digits after the points. 1.2 has 1 and 4 has none. That makes 1, so put the point 1 digit from the right.',
    '1.2 times 4 is 4.8.',
  ])
  expect(rowText(one, 'sum')).toBe('4.8')
  const zero = decimalMultiplyLesson('2.35', '1.8')
  expect(says(zero).at(-2)).toBe('Count the digits after the points. 2.35 has 2 and 1.8 has 1. That makes 3, so put the point 3 digits from the right. The 0 at the end can be left off.')
  expect(says(zero).at(-1)).toBe('2.35 times 1.8 is 4.23.')
  expect(rowText(zero, 'sum')).toBe('4.230')
  expect(rowText(decimalMultiplyLesson('0.6', '4.3'), 'top')).toBe('0.6')
})

/** n with p digits after the point, as written. */
const show = (n: number, p: number): string => p === 0 ? String(n) : `${Math.floor(n / 10 ** p)}.${String(n % 10 ** p).padStart(p, '0')}`

test('every decimal product is right on the board and each step is short', () => {
  const top = fc.tuple(fc.integer({ min: 2, max: 9999 }), fc.integer({ min: 0, max: 2 }))
  const bottom = fc.tuple(fc.integer({ min: 2, max: 99 }).filter(n => n < 10 || n % 10 !== 0), fc.integer({ min: 0, max: 1 }))
  fc.assert(fc.property(top, bottom, ([x, px], [y, py]) => {
    fc.pre(px + py > 0 && String(x * y).length > px + py)
    const l = decimalMultiplyLesson(show(x, px), show(y, py))
    expect(rowText(l, 'sum')).toBe(show(x * y, px + py))
    expect(rowText(l, 'top')).toBe(show(x, px))
    expect(rowText(l, 'bottom')).toBe(show(y, py))
    expect(Number(l.steps.at(-1)!.say.split(' is ')[1].slice(0, -1))).toBeCloseTo((x * y) / 10 ** (px + py), 9)
    for (const s of l.steps) {
      expect(s.say.split(' ').length).toBeLessThanOrEqual(40)
      expect(s.say).not.toContain('!')
      for (const m of s.marks) expect(m.col).toBeLessThan(l.cols)
    }
  }), { numRuns: 300 })
})

test('dec-multiply has three examples, easiest first', () => {
  expect([0, 1, 2].map(n => lessonFor('dec-multiply', n)?.title)).toEqual(['1.2 × 4', '3.4 × 2.6', '2.35 × 1.8'])
})
