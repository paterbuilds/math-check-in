import fc from 'fast-check'
import { decimalDivisionLesson } from '../../../src/domain/learn/division'
import { lessonFor } from '../../../src/domain/learn'
import type { DivisionLesson } from '../../../src/domain/learn/types'

/** What is written in a row by the end of the lesson, read left to right; a point sits after the digit in its col. */
const rowText = (l: DivisionLesson, row: string | number): string =>
  l.steps.flatMap(s => s.marks).filter(m => m.row === row && !m.strike)
    .sort((x, y) => (y.col - (y.text === '.' ? 0.5 : 0)) - (x.col - (x.text === '.' ? 0.5 : 0))).map(m => m.text).join('')
const says = (l: DivisionLesson): string[] => l.steps.map(s => s.say)

test('4.56 ÷ 1.2 moves the point in both numbers, then divides and puts the point in the answer', () => {
  const l = decimalDivisionLesson('4.56', '1.2')
  expect(l).toMatchObject({ board: 'division', skillId: 'dec-divide', title: '4.56 ÷ 1.2', cols: 3, divisorCols: 2, decimals: 1 })
  expect(says(l)).toEqual([
    'Write 4.56 under the bracket and 1.2 outside it.',
    '1.2 is not a whole number. Move the point 1 place right in both numbers. 1.2 becomes 12 and 4.56 becomes 45.6.',
    'Start on the left. 12 does not go into 4, so use the first two digits, 45.',
    '12 goes into 45 three times, because 3 times 12 is 36 and 4 times 12 is 48, which is too big. Write 3 above the 5.',
    '3 times 12 is 36. Write 36 under the 45 and subtract. 45 minus 36 is 9.',
    'Put a point in the answer, straight above the point in 45.6.',
    'Bring down the 6. That makes 96.',
    '12 goes into 96 eight times, because 8 times 12 is 96. Write 8 above the 6.',
    '8 times 12 is 96. Write 96 under the 96 and subtract. 96 minus 96 is 0.',
    'Nothing is left over. 4.56 divided by 1.2 is 3.8.',
  ])
  expect(l.steps[0].marks).toEqual([
    { row: 'dividend', col: 2, text: '4' }, { row: 'dividend', col: 1, text: '5' }, { row: 'dividend', col: 0, text: '6' },
    { row: 'dividend', col: 2, text: '.' },
    { row: 'divisor', col: 1, text: '1' }, { row: 'divisor', col: 0, text: '2' }, { row: 'divisor', col: 1, text: '.' },
  ])
  // The old points are crossed out, each with an arrow to where the point is now (to: the digit it now follows), and the dividend's new point is written one place to the right.
  expect(l.steps[1].marks).toEqual([
    { row: 'divisor', col: 1, text: '.', strike: true, to: 0 }, { row: 'dividend', col: 2, text: '.', strike: true, to: 1 }, { row: 'dividend', col: 1, text: '.' },
  ])
  expect(l.steps[5].marks).toEqual([{ row: 'quotient', col: 1, text: '.' }])
  expect(rowText(l, 'quotient')).toBe('3.8')
})

test('a whole-number divisor needs no move: 9.36 ÷ 4', () => {
  const l = decimalDivisionLesson('9.36', '4')
  expect(says(l).slice(0, 5)).toEqual([
    'Write 9.36 under the bracket and 4 outside it.',
    'Start on the left with the 9. 4 goes into 9 two times. Write 2 above the 9.',
    '2 times 4 is 8. Write 8 under the 9 and subtract. 9 minus 8 is 1.',
    'Put a point in the answer, straight above the point in 9.36.',
    'Bring down the 3. That makes 13.',
  ])
  expect(says(l).at(-1)).toBe('Nothing is left over. 9.36 divided by 4 is 2.34.')
  expect(rowText(l, 'quotient')).toBe('2.34')
})

test('when something is left at the end a 0 is written after the number and brought down', () => {
  const l = decimalDivisionLesson('7.4', '4')
  expect(l.cols).toBe(3)
  expect(says(l).slice(-4)).toEqual([
    '2 is left. Write a 0 after 7.4 and bring it down. That makes 20.',
    '4 goes into 20 five times. Write 5 above the 0.',
    '5 times 4 is 20. Write 20 under the 20 and subtract. 20 minus 20 is 0.',
    'Nothing is left over. 7.4 divided by 4 is 1.85.',
  ])
  expect(l.steps.at(-4)!.marks).toEqual([{ row: 'dividend', col: 0, text: '0' }, { row: 4, col: 0, text: '0' }])
  expect(rowText(l, 'dividend')).toBe('7.40')
  expect(rowText(l, 'quotient')).toBe('1.85')
})

test('a whole part smaller than the divisor gets a 0 in the answer, then the next digit is used', () => {
  const l = decimalDivisionLesson('1.2', '4')
  expect(says(l).slice(1, 5)).toEqual([
    'Start on the left. 4 does not go into 1. Write 0 above the 1.',
    'Put a point in the answer, straight above the point in 1.2.',
    'Use the next digit too, the 2. That makes 12.',
    '4 goes into 12 three times. Write 3 above the 2.',
  ])
  expect(rowText(l, 'quotient')).toBe('0.3')
  expect(rowText(decimalDivisionLesson('0.36', '4'), 'quotient')).toBe('0.09')
})

test('moving the point can use up the decimals or need 0s written on the end', () => {
  expect(says(decimalDivisionLesson('4.5', '0.5'))[1]).toBe('0.5 is not a whole number. Move the point 1 place right in both numbers. 0.5 becomes 5 and 4.5 becomes 45.')
  const l = decimalDivisionLesson('6', '0.25')
  expect(says(l)[1]).toBe('0.25 is not a whole number. Move the point 2 places right in both numbers. 0.25 becomes 25 and 6 becomes 600.')
  expect(l.steps[1].marks).toEqual([{ row: 'divisor', col: 2, text: '.', strike: true, to: 0 }, { row: 'dividend', col: 1, text: '0' }, { row: 'dividend', col: 0, text: '0' }])
  expect(rowText(l, 'quotient')).toBe('24')
  expect(says(decimalDivisionLesson('0.96', '0.4')).slice(1, 3)).toEqual([
    '0.4 is not a whole number. Move the point 1 place right in both numbers. 0.4 becomes 4 and 0.96 becomes 9.6.',
    'Start with the 9. 4 goes into 9 two times. Write 2 above the 9.',
  ])
})

test('a whole number that does not divide evenly is refused', () => {
  expect(() => decimalDivisionLesson('3', '4')).toThrow()
  expect(() => decimalDivisionLesson('3', '0.4')).toThrow()
})

test('dec-divide has three examples, easiest first', () => {
  expect([0, 1, 2].map(n => lessonFor('dec-divide', n)?.title)).toEqual(['9.36 ÷ 4', '7.4 ÷ 4', '4.56 ÷ 1.2'])
})

/** An integer with d digits after the point, as written: (1250, 2) -> "12.5". */
const dec = (n: number, d: number): string => {
  const s = String(n).padStart(d + 1, '0')
  const t = d ? `${s.slice(0, -d)}.${s.slice(-d)}`.replace(/0+$/, '').replace(/\.$/, '') : s
  return t
}

test('property: the answer read off the board is the real quotient, and every step fits the board', () => {
  fc.assert(fc.property(
    fc.integer({ min: 1, max: 9999 }), fc.integer({ min: 0, max: 3 }), fc.integer({ min: 2, max: 99 }), fc.integer({ min: 0, max: 2 }),
    (q, dq, b, db) => {
      fc.pre(db === 0 || b % 10 !== 0)
      const a = dec(q * b, dq + db)
      const divisor = dec(b, db)
      // After the point moves, a whole dividend must divide evenly (the writer adds 0s only after a point).
      const shifted = dec(q * b, dq)
      fc.pre(shifted.includes('.') || q % 10 ** dq === 0)
      const l = decimalDivisionLesson(a, divisor)
      expect(Number(rowText(l, 'quotient'))).toBe(Number(dec(q, dq)))
      expect(rowText(l, 'divisor')).toBe(divisor)
      expect(rowText(l, 'dividend').replace(/\./g, '').startsWith(a.replace('.', ''))).toBe(true)
      expect(l.steps.at(-1)!.say).toBe(`Nothing is left over. ${a} divided by ${divisor} is ${dec(q, dq)}.`)
      for (const s of l.steps) {
        expect(s.say.split(/\s+/).length).toBeLessThanOrEqual(40)
        expect(s.say).not.toContain('!')
        for (const m of s.marks) {
          expect(m.col).toBeGreaterThanOrEqual(0)
          expect(m.col).toBeLessThan(m.row === 'divisor' ? l.divisorCols : l.cols)
        }
      }
    },
  ))
})
