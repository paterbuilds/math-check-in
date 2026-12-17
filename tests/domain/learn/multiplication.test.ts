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

test('multiplying by one digit has three examples, and the first carries', () => {
  expect([0, 1, 2].map(n => lessonFor('mul-multidigit', n)?.title)).toEqual(['23 × 4', '68 × 7', '306 × 8'])
  expect(lessonFor('mul-multidigit', 0)?.steps[1].say).toContain('carry the 1')
})
