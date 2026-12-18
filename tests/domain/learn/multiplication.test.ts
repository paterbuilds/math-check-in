import fc from 'fast-check'
import { multiplicationLesson } from '../../../src/domain/learn/multiplication'
import { lessonFor } from '../../../src/domain/learn'
import type { Lesson } from '../../../src/domain/learn/types'

/** The digits written in a row by the end of the lesson, read left to right. */
const rowText = (l: Lesson, row: string): string =>
  l.steps.flatMap(s => s.marks).filter(m => m.row === row).sort((x, y) => y.col - x.col).map(m => m.text).join('')
const says = (l: Lesson): string[] => l.steps.map(s => s.say)

test('68 × 7 multiplies each digit, adds the carry and writes the last result in full', () => {
  const l = multiplicationLesson(68, 7)
  expect(l).toMatchObject({ skillId: 'mul-multidigit', title: '68 × 7', sign: '×', cols: 3 })
  expect(says(l)).toEqual([
    'Write 68 on top and 7 under it, in the ones column.',
    'Start with the ones. 7 times 8 is 56. Write 6 and carry the 5 to the tens.',
    'Now the tens. 7 times 6 is 42, plus the carried 5 is 47. There are no more columns, so write 47.',
    '68 times 7 is 476.',
  ])
  expect(l.steps[1].marks).toEqual([{ row: 'sum', col: 0, text: '6' }, { row: 'carry', col: 1, text: '5' }])
  expect(l.steps[1].focusCol).toBe(0)
  expect(rowText(l, 'top')).toBe('68')
  expect(rowText(l, 'bottom')).toBe('7')
  expect(rowText(l, 'sum')).toBe('476')
})

test('a 0 in the top number still takes the carried digit', () => {
  const l = multiplicationLesson(306, 8)
  expect(says(l).slice(1, 4)).toEqual([
    'Start with the ones. 8 times 6 is 48. Write 8 and carry the 4 to the tens.',
    'Now the tens. 8 times 0 is 0, plus the carried 4 is 4. Write 4.',
    'Now the hundreds. 8 times 3 is 24. There are no more columns, so write 24.',
  ])
  expect(rowText(l, 'sum')).toBe('2448')
})

test('with nothing to carry each result is just written', () => {
  const l = multiplicationLesson(23, 3)
  expect(says(l).slice(1)).toEqual(['Start with the ones. 3 times 3 is 9. Write 9.', 'Now the tens. 3 times 2 is 6. Write 6.', '23 times 3 is 69.'])
  expect(l.cols).toBe(2)
})

test('every lesson writes the right product and keeps each step short', () => {
  fc.assert(fc.property(fc.integer({ min: 10, max: 999 }), fc.integer({ min: 2, max: 9 }), (a, b) => {
    const l = multiplicationLesson(a, b)
    expect(rowText(l, 'sum')).toBe(String(a * b))
    expect(rowText(l, 'top')).toBe(String(a))
    expect(rowText(l, 'bottom')).toBe(String(b))
    for (const s of l.steps) {
      expect(s.say.split(' ').length).toBeLessThanOrEqual(40)
      expect(s.say).not.toContain('!')
      for (const m of s.marks) expect(m.col).toBeLessThan(l.cols)
    }
  }))
})

test('47 × 36 writes two rows, the second under a 0, then adds them', () => {
  const l = multiplicationLesson(47, 36)
  expect(l).toMatchObject({ title: '47 × 36', sign: '×', cols: 4, partials: true })
  expect(says(l)).toEqual([
    'Write 47 on top and 36 under it. Line up the ones and the tens.',
    'Multiply by the 6 ones first. 6 times 7 is 42. Write 2 and carry the 4.',
    '6 times 4 is 24, plus the carried 4 is 28. There are no more digits, so write 28.',
    'Now multiply by the 3 tens. That is 30, so write a 0 in the ones first.',
    '3 times 7 is 21. Write 1 and carry the 2. Write it above the first carry.',
    '3 times 4 is 12, plus the carried 2 is 14. There are no more digits, so write 14.',
    'Now add the two rows. Start with the ones. 2 plus 0 is 2. Write 2.',
    'Now the tens. 8 plus 1 is 9. Write 9.',
    'Now the hundreds. 2 plus 4 is 6. Write 6.',
    'Now the thousands. Only 1 is here. Write 1.',
    '47 times 36 is 1692.',
  ])
  expect(l.steps[1].marks).toEqual([{ row: 'part1', col: 0, text: '2' }, { row: 'carry', col: 1, text: '4' }])
  expect(l.steps[3].marks).toEqual([{ row: 'part2', col: 0, text: '0' }])
  expect(l.steps[4].marks).toEqual([{ row: 'part2', col: 1, text: '1' }, { row: 'carry2', col: 1, text: '2' }])
  expect(rowText(l, 'part1')).toBe('282')
  expect(rowText(l, 'part2')).toBe('1410')
  expect(rowText(l, 'sum')).toBe('1692')
})

test('a second-row carry with no first carry under it is just written, and adding the rows carries small', () => {
  const l = multiplicationLesson(253, 48)
  // 8 × 3 = 24 carries to the tens; 4 × 3 = 12 carries to the tens too.
  expect(says(l)[5]).toBe('4 times 3 is 12. Write 2 and carry the 1. Write it above the first carry.')
  // 891 + 8910: the tens make 10, so the 1 is carried above the first row.
  const sums = multiplicationLesson(99, 99).steps.flatMap(s => s.marks).filter(m => m.row === 'sumCarry')
  expect(sums.length).toBeGreaterThan(0)
  expect(rowText(l, 'sum')).toBe('12144')
  expect(says(multiplicationLesson(21, 34))[4]).toBe('3 times 1 is 3. Write 3.')
  expect(says(multiplicationLesson(12, 93))[4]).toBe('9 times 2 is 18. Write 8 and carry the 1.')
})

test('every two-digit lesson writes the right rows and product and keeps each step short', () => {
  const b = fc.integer({ min: 11, max: 99 }).filter(n => n % 10 !== 0)
  fc.assert(fc.property(fc.integer({ min: 10, max: 9999 }), b, (a, b) => {
    const l = multiplicationLesson(a, b)
    expect(rowText(l, 'part1')).toBe(String(a * (b % 10)))
    expect(rowText(l, 'part2')).toBe(String(a * Math.floor(b / 10) * 10))
    expect(rowText(l, 'sum')).toBe(String(a * b))
    expect(rowText(l, 'top')).toBe(String(a))
    expect(rowText(l, 'bottom')).toBe(String(b))
    for (const s of l.steps) {
      expect(s.say.split(' ').length).toBeLessThanOrEqual(40)
      expect(s.say).not.toContain('!')
      for (const m of s.marks) expect(m.col).toBeLessThan(l.cols)
    }
  }), { numRuns: 300 })
})

test('multiplying has three examples: one digit, then two', () => {
  expect([0, 1, 2].map(n => lessonFor('mul-multidigit', n)?.title)).toEqual(['68 × 7', '47 × 36', '253 × 48'])
})
