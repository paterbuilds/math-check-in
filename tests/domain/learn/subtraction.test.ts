import fc from 'fast-check'
import { subtractionLesson } from '../../../src/domain/learn/subtraction'
import { lessonFor } from '../../../src/domain/learn'
import type { Lesson } from '../../../src/domain/learn/types'

/** The digits written in a row by the end of the lesson, read left to right. */
const rowText = (l: Lesson, row: string): string =>
  l.steps.flatMap(s => s.marks).filter(m => m.row === row).sort((x, y) => y.col - x.col).map(m => m.text).join('')
const says = (l: Lesson): string[] => l.steps.map(s => s.say)

test('82 − 47 takes 1 ten, crosses out and then subtracts', () => {
  const l = subtractionLesson(82, 47, 'sub-multidigit')
  expect(l).toMatchObject({ skillId: 'sub-multidigit', title: '82 − 47', sign: '−', cols: 2 })
  expect(says(l)).toEqual([
    'Write 82 on top and 47 under it. Line up the ones and the tens.',
    'Start with the ones. 2 is smaller than 7, so take 1 ten from the 8. Cross out 8 and write 7. The 2 ones become 12, so cross out 2 and write 12.',
    'Now subtract the ones. 12 minus 7 is 5. Write 5.',
    'Now the tens. 7 minus 4 is 3. Write 3.',
    '82 minus 47 is 35.',
  ])
  expect(l.steps[1].marks).toEqual([
    { row: 'top', col: 1, text: '', strike: true },
    { row: 'carry', col: 1, text: '7' },
    { row: 'top', col: 0, text: '', strike: true },
    { row: 'carry', col: 0, text: '12' },
  ])
  expect(l.steps[1].focusCol).toBe(0)
  expect(rowText(l, 'top')).toBe('82')
  expect(rowText(l, 'bottom')).toBe('47')
  expect(rowText(l, 'sum')).toBe('35')
})

test('503 − 268 goes to the hundreds when the tens has 0', () => {
  const l = subtractionLesson(503, 268, 'sub-across-zeros')
  expect(l.skillId).toBe('sub-across-zeros')
  expect(says(l)).toEqual([
    'Write 503 on top and 268 under it. Line up the ones, the tens and the hundreds.',
    'Start with the ones. 3 is smaller than 8, so we need more ones. There are 0 tens to take from, so go to the hundreds.',
    'Take 1 hundred from the 5. Cross out 5 and write 4. That 1 hundred is 10 tens.',
    'Now take 1 ten from the 10 tens. That leaves 9 tens, so cross out 0 and write 9. The 3 ones become 13, so cross out 3 and write 13.',
    'Now subtract the ones. 13 minus 8 is 5. Write 5.',
    'Now the tens. 9 minus 6 is 3. Write 3.',
    'Now the hundreds. 4 minus 2 is 2. Write 2.',
    '503 minus 268 is 235.',
  ])
  expect(l.steps[1].marks).toEqual([])
  expect(l.steps[2].marks).toEqual([{ row: 'top', col: 2, text: '', strike: true }, { row: 'carry', col: 2, text: '4' }])
  expect(l.steps[3].marks).toEqual([
    { row: 'top', col: 1, text: '', strike: true },
    { row: 'carry', col: 1, text: '9' },
    { row: 'top', col: 0, text: '', strike: true },
    { row: 'carry', col: 0, text: '13' },
  ])
  expect(rowText(l, 'sum')).toBe('235')
})

test('two zeros in a row are both named, and each becomes 9 in its own step', () => {
  const l = subtractionLesson(3004, 1278, 'sub-across-zeros')
  expect(says(l).slice(1, 5)).toEqual([
    'Start with the ones. 4 is smaller than 8, so we need more ones. There are 0 tens and 0 hundreds to take from, so go to the thousands.',
    'Take 1 thousand from the 3. Cross out 3 and write 2. That 1 thousand is 10 hundreds.',
    'Now take 1 hundred from the 10 hundreds. That leaves 9 hundreds, so cross out 0 and write 9. That 1 hundred is 10 tens.',
    'Now take 1 ten from the 10 tens. That leaves 9 tens, so cross out 0 and write 9. The 4 ones become 14, so cross out 4 and write 14.',
  ])
  expect(rowText(l, 'sum')).toBe('1726')
})

test('a digit that was already made smaller gets a 1 written in front of it', () => {
  const l = subtractionLesson(1526, 378, 'sub-multidigit')
  expect(says(l)[3]).toBe('Now the tens. 1 is smaller than 7, so take 1 hundred from the 5. Cross out 5 and write 4. The 1 ten becomes 11, so write 1 in front of the 1.')
  // The second small mark in the tens sits in front of the first; the 2 is not crossed out again.
  expect(l.steps[3].marks).toEqual([
    { row: 'top', col: 2, text: '', strike: true },
    { row: 'carry', col: 2, text: '4' },
    { row: 'carry', col: 1, text: '1' },
  ])
  expect(says(l)[4]).toBe('Now subtract the tens. 11 minus 7 is 4. Write 4.')
  expect(says(l)[6]).toBe('Now the thousands. Only 1 is here. Write 1.')
  expect(rowText(l, 'sum')).toBe('1148')
})

test('a 0 at the front of the answer is left blank', () => {
  expect(says(subtractionLesson(503, 498, 'sub-across-zeros')).slice(-3)).toEqual([
    'Now the tens. 9 minus 9 is 0. A 0 at the front is not needed, so leave it blank.',
    'Now the hundreds. 4 minus 4 is 0. A 0 at the front is not needed, so leave it blank.',
    '503 minus 498 is 5.',
  ])
  const l = subtractionLesson(123, 45, 'sub-multidigit')
  expect(says(l)[5]).toBe('Now the hundreds. Only 0 is left here. A 0 at the front is not needed, so leave it blank.')
  expect(rowText(l, 'sum')).toBe('78')
})

test('every lesson writes the right difference and keeps each step short', () => {
  const pair = fc.tuple(fc.integer({ min: 10, max: 99_999 }), fc.integer({ min: 1, max: 99_999 })).filter(([a, b]) => a > b)
  fc.assert(fc.property(pair, ([a, b]) => {
    const l = subtractionLesson(a, b, 'sub-multidigit')
    expect(rowText(l, 'sum')).toBe(String(a - b))
    expect(rowText(l, 'top')).toBe(String(a))
    expect(rowText(l, 'bottom')).toBe(String(b))
    for (const s of l.steps) {
      expect(s.say.split(' ').length).toBeLessThanOrEqual(40)
      expect(s.say).not.toContain('!')
      for (const m of s.marks) expect(m.col).toBeLessThan(l.cols)
    }
    // A top digit is crossed out once at most, and a column holds two small marks at most.
    const all = l.steps.flatMap(s => s.marks)
    for (let col = 0; col < l.cols; col++) {
      expect(all.filter(m => m.strike && m.col === col).length).toBeLessThanOrEqual(1)
      expect(all.filter(m => m.row === 'carry' && m.col === col).length).toBeLessThanOrEqual(2)
    }
  }), { numRuns: 500 })
})

test('both subtraction skills have three examples, and the first shows the hard part', () => {
  expect(lessonFor('sub-multidigit', 0)?.title).toBe('82 − 47')
  expect(lessonFor('sub-across-zeros', 0)?.title).toBe('503 − 268')
  expect(lessonFor('sub-across-zeros', 1)?.steps[3].say).toBe('Now take 1 ten from the 10 tens. That leaves 9 tens, so cross out 0 and write 9. The 0 ones become 10, so cross out 0 and write 10.')
  for (const id of ['sub-multidigit', 'sub-across-zeros']) {
    expect(new Set([0, 1, 2].map(n => lessonFor(id, n)?.title)).size).toBe(3)
    expect(lessonFor(id, 0)?.skillId).toBe(id)
  }
})
