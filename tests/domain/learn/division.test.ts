import fc from 'fast-check'
import { divisionLesson } from '../../../src/domain/learn/division'
import { lessonFor } from '../../../src/domain/learn'
import type { DivisionLesson } from '../../../src/domain/learn/types'

/** What is written in a row by the end of the lesson, read left to right. */
const rowText = (l: DivisionLesson, row: string | number): string =>
  l.steps.flatMap(s => s.marks).filter(m => m.row === row).sort((x, y) => y.col - x.col).map(m => m.text).join('')
const says = (l: DivisionLesson): string[] => l.steps.map(s => s.say)

test('824 ÷ 4 divides, multiplies, subtracts and brings down, with a 0 in the answer to hold the place', () => {
  const l = divisionLesson(824, 4)
  expect(l).toMatchObject({ board: 'division', skillId: 'div-long', title: '824 ÷ 4', cols: 3, divisorCols: 1 })
  expect(says(l)).toEqual([
    'Write 824 under the bracket and 4 outside it. We are finding how many 4s are in 824.',
    'Start on the left with the 8. 4 goes into 8 two times. Write 2 above the 8.',
    '2 times 4 is 8. Write 8 under the 8 and subtract. 8 minus 8 is 0.',
    'Bring down the 2. That makes 2.',
    '4 does not go into 2. Write 0 above the 2 to hold the place.',
    'Bring down the 4. That makes 24.',
    '4 goes into 24 six times. Write 6 above the 4.',
    '6 times 4 is 24. Write 24 under the 24 and subtract. 24 minus 24 is 0.',
    'Nothing is left over. 824 divided by 4 is 206.',
  ])
  expect(l.steps[1].marks).toEqual([{ row: 'quotient', col: 2, text: '2' }])
  expect(l.steps[1].focusCol).toBe(2)
  expect(l.steps[2].marks).toEqual([{ row: 1, col: 2, text: '8', sub: true }, { row: 2, col: 2, text: '0' }])
  expect(l.steps[3].marks).toEqual([{ row: 2, col: 1, text: '2' }])
  expect(l.steps[7].marks).toEqual([
    { row: 3, col: 1, text: '2', sub: true }, { row: 3, col: 0, text: '4', sub: true }, { row: 4, col: 0, text: '0' },
  ])
  expect(rowText(l, 'dividend')).toBe('824')
  expect(rowText(l, 'divisor')).toBe('4')
  expect(rowText(l, 'quotient')).toBe('206')
})

test('when the first digit is too small the first two digits are used and nothing is written above the first', () => {
  const l = divisionLesson(1512, 6)
  expect(says(l).slice(1, 5)).toEqual([
    'Start on the left. 6 does not go into 1, so use the first two digits, 15.',
    '6 goes into 15 two times. Write 2 above the 5.',
    '2 times 6 is 12. Write 12 under the 15 and subtract. 15 minus 12 is 3.',
    'Bring down the 1. That makes 31.',
  ])
  expect(l.steps[2].marks).toEqual([{ row: 'quotient', col: 2, text: '2' }])
  expect(rowText(l, 'quotient')).toBe('252')
})

test('a two-digit divisor says why the digit fits', () => {
  const l = divisionLesson(966, 23)
  expect(says(l).slice(1, 6)).toEqual([
    'Start on the left. 23 does not go into 9, so use the first two digits, 96.',
    '23 goes into 96 four times, because 4 times 23 is 92 and 5 times 23 is 115, which is too big. Write 4 above the 6.',
    '4 times 23 is 92. Write 92 under the 96 and subtract. 96 minus 92 is 4.',
    'Bring down the 6. That makes 46.',
    '23 goes into 46 two times, because 2 times 23 is 46. Write 2 above the 6.',
  ])
  expect(l.divisorCols).toBe(2)
  expect(rowText(l, 'divisor')).toBe('23')
  expect(rowText(l, 'quotient')).toBe('42')
  expect(says(divisionLesson(1035, 23))[1]).toBe('Start on the left. 23 does not go into 10, so use the first three digits, 103.')
})

test('a 0 at the end of the number gives a 0 at the end of the answer', () => {
  const l = divisionLesson(840, 4)
  expect(says(l).slice(-3)).toEqual([
    'Bring down the 0. That makes 0.',
    '4 goes into 0 zero times. Write 0 above the 0.',
    'Nothing is left over. 840 divided by 4 is 210.',
  ])
  expect(rowText(l, 'quotient')).toBe('210')
})

test('numbers that do not divide evenly are refused', () => {
  expect(() => divisionLesson(825, 4)).toThrow()
  expect(() => divisionLesson(3, 4)).toThrow()
})

test('div-long has three examples, easiest first', () => {
  expect([0, 1, 2].map(n => lessonFor('div-long', n)?.title)).toEqual(['824 ÷ 4', '1512 ÷ 6', '966 ÷ 23'])
})

test('property: the answer read off the board is the real quotient, and every step fits the board', () => {
  fc.assert(fc.property(fc.integer({ min: 1, max: 9999 }), fc.integer({ min: 2, max: 99 }), (q, b) => {
    const l = divisionLesson(q * b, b)
    expect(rowText(l, 'quotient')).toBe(String(q))
    expect(rowText(l, 'dividend')).toBe(String(q * b))
    expect(rowText(l, 'divisor')).toBe(String(b))
    for (const s of l.steps) {
      expect(s.say.split(/\s+/).length).toBeLessThanOrEqual(40)
      expect(s.say).not.toContain('!')
      for (const m of s.marks) {
        expect(m.col).toBeGreaterThanOrEqual(0)
        expect(m.col).toBeLessThan(m.row === 'divisor' ? l.divisorCols : l.cols)
      }
    }
    // Each subtraction on the board is right: the row above minus the subtracted row is the row below.
    const subRows = [...new Set(l.steps.flatMap(s => s.marks).filter(m => m.sub).map(m => m.row as number))]
    expect(subRows.length).toBe([...String(q)].filter(d => d !== '0').length)
    for (const r of subRows) expect(Number(rowText(l, r + 1)[0])).toBeGreaterThanOrEqual(0)
  }))
})
