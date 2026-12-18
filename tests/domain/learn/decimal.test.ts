import fc from 'fast-check'
import { decimalLesson } from '../../../src/domain/learn/decimal'
import { lessonFor } from '../../../src/domain/learn'
import type { Lesson } from '../../../src/domain/learn/types'

/** What a row shows by the end of the lesson, left to right, decimal point included. */
const rowText = (l: Lesson, row: string): string =>
  l.steps.flatMap(s => s.marks).filter(m => m.row === row && !m.strike)
    .sort((x, y) => (y.col - (y.text === '.' ? 0.5 : 0)) - (x.col - (x.text === '.' ? 0.5 : 0))).map(m => m.text).join('')
const says = (l: Lesson): string[] => l.steps.map(s => s.say)

test('4.5 + 12.75 fills the hundredths with a 0 and puts the point in its own step', () => {
  const l = decimalLesson('4.5', '12.75', '+', 'dec-add-sub')
  expect(l).toMatchObject({ skillId: 'dec-add-sub', title: '4.5 + 12.75', sign: '+', cols: 4, decimals: 2 })
  expect(says(l)).toEqual([
    'Write 4.5 on top and 12.75 under it. Line up the decimal points.',
    '4.5 has no hundredths, so write a 0 after the 5. Now both numbers have two digits after the point.',
    'Start with the hundredths. 0 plus 5 is 5. Write 5.',
    'Now the tenths. 5 plus 7 is 12. Write 2 and carry the 1 to the ones.',
    'Put the decimal point in the answer, under the other points.',
    'Now the ones. The carried 1 plus 4 plus 2 is 7. Write 7.',
    'Now the tens. Only 1 is here. Write 1.',
    '4.5 plus 12.75 is 17.25.',
  ])
  expect(l.steps[0].marks).toContainEqual({ row: 'top', col: 2, text: '.' })
  expect(l.steps[0].marks).toContainEqual({ row: 'bottom', col: 2, text: '.' })
  expect(l.steps[1].marks).toEqual([{ row: 'top', col: 0, text: '0' }])
  expect(l.steps[4].marks).toEqual([{ row: 'sum', col: 2, text: '.' }])
  expect(rowText(l, 'top')).toBe('4.50')
  expect(rowText(l, 'bottom')).toBe('12.75')
  expect(rowText(l, 'sum')).toBe('17.25')
})

test('12.4 − 3.85 takes from the tenths, the ones and the tens', () => {
  const l = decimalLesson('12.4', '3.85', '−', 'dec-add-sub')
  expect(says(l)).toEqual([
    'Write 12.4 on top and 3.85 under it. Line up the decimal points.',
    '12.4 has no hundredths, so write a 0 after the 4. Now both numbers have two digits after the point.',
    'Start with the hundredths. 0 is smaller than 5, so take 1 tenth from the 4. Cross out 4 and write 3. The 0 hundredths become 10, so cross out 0 and write 10.',
    'Now subtract the hundredths. 10 minus 5 is 5. Write 5.',
    'Now the tenths. 3 is smaller than 8, so take 1 from the 2 ones. Cross out 2 and write 1. The 3 tenths become 13, so write 1 in front of the 3.',
    'Now subtract the tenths. 13 minus 8 is 5. Write 5.',
    'Put the decimal point in the answer, under the other points.',
    'Now the ones. 1 is smaller than 3, so take 1 ten from the 1. Cross out 1 and write 0. The 1 one becomes 11, so write 1 in front of the 1.',
    'Now subtract the ones. 11 minus 3 is 8. Write 8.',
    'Now the tens. Only 0 is left here. A 0 at the front is not needed, so leave it blank.',
    '12.4 minus 3.85 is 8.55.',
  ])
  expect(rowText(l, 'sum')).toBe('8.55')
})

test('a whole number gets a point and 0s, and a 0 in the ones is written', () => {
  const l = decimalLesson('15', '6.38', '−', 'dec-add-sub')
  expect(says(l)[1]).toBe('15 is a whole number, so write a point and two 0s after the 5. Now both numbers have two digits after the point.')
  expect(l.steps[1].marks).toEqual([{ row: 'top', col: 2, text: '.' }, { row: 'top', col: 1, text: '0' }, { row: 'top', col: 0, text: '0' }])
  expect(rowText(l, 'sum')).toBe('8.62')
  expect(rowText(decimalLesson('1.2', '0.75', '−', 'dec-add-sub'), 'sum')).toBe('0.45')
  expect(says(decimalLesson('3.25', '1.5', '+', 'dec-add-sub'))[1]).toBe('1.5 has no hundredths, so write a 0 after the 5. Now both numbers have two digits after the point.')
  expect(says(decimalLesson('3.4', '1.2', '+', 'dec-add-sub'))[1]).toBe('Start with the tenths. 4 plus 2 is 6. Write 6.')
})

/** n with p digits after the point, as written: 1234, 2 -> "12.34". */
const show = (n: number, p: number): string => p === 0 ? String(n) : `${Math.floor(n / 10 ** p)}.${String(n % 10 ** p).padStart(p, '0')}`

test('every decimal lesson writes the right answer and keeps each step short', () => {
  const num = fc.tuple(fc.integer({ min: 1, max: 99_999 }), fc.integer({ min: 0, max: 2 }))
  fc.assert(fc.property(num, num, fc.boolean(), ([x, px], [y, py], add) => {
    fc.pre(px + py > 0)
    const d = Math.max(px, py)
    const X = x * 10 ** (d - px), Y = y * 10 ** (d - py)
    fc.pre(add || X > Y)
    const l = decimalLesson(show(x, px), show(y, py), add ? '+' : '−', 'dec-add-sub')
    expect(rowText(l, 'sum')).toBe(show(add ? X + Y : X - Y, d))
    expect(rowText(l, 'top')).toBe(show(X, d))
    expect(rowText(l, 'bottom')).toBe(show(Y, d))
    for (const s of l.steps) {
      expect(s.say.split(' ').length).toBeLessThanOrEqual(40)
      expect(s.say).not.toContain('!')
      for (const m of s.marks) expect(m.col).toBeLessThan(l.cols)
    }
  }), { numRuns: 500 })
})

test('dec-add-sub has three examples, easiest first', () => {
  expect([0, 1, 2].map(n => lessonFor('dec-add-sub', n)?.title)).toEqual(['4.5 + 12.75', '12.4 − 3.85', '15 − 6.38'])
})
