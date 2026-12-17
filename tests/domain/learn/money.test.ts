import { decimalLesson } from '../../../src/domain/learn/decimal'
import { lessonFor } from '../../../src/domain/learn'
import type { Lesson } from '../../../src/domain/learn/types'

const rowText = (l: Lesson, row: string): string =>
  l.steps.flatMap(s => s.marks).filter(m => m.row === row && !m.strike)
    .sort((x, y) => (y.col - (y.text === '.' ? 0.5 : 0)) - (x.col - (x.text === '.' ? 0.5 : 0))).map(m => m.text).join('')
const says = (l: Lesson): string[] => l.steps.map(s => s.say)

test('money-change says dollars and ends with the change', () => {
  const l = decimalLesson('20.00', '13.65', '−', 'money-change')
  expect(l.title).toBe('$20.00 − $13.65')
  expect(says(l)).toEqual([
    'Write $20.00 on top and $13.65 under it. Line up the decimal points.',
    'Start with the hundredths. 0 is smaller than 5, so we need more hundredths. There are 0 tenths and 0 ones to take from, so go to the tens.',
    'Take 1 ten from the 2. Cross out 2 and write 1. That 1 ten is 10 ones.',
    'Now take 1 one from the 10 ones. That leaves 9 ones, so cross out 0 and write 9. That 1 one is 10 tenths.',
    'Now take 1 tenth from the 10 tenths. That leaves 9 tenths, so cross out 0 and write 9. The 0 hundredths become 10, so cross out 0 and write 10.',
    'Now subtract the hundredths. 10 minus 5 is 5. Write 5.',
    'Now the tenths. 9 minus 6 is 3. Write 3.',
    'Put the decimal point in the answer, under the other points.',
    'Now the ones. 9 minus 3 is 6. Write 6.',
    'Now the tens. 1 minus 1 is 0. A 0 at the front is not needed, so leave it blank.',
    '$20.00 minus $13.65 is $6.35. That is the change.',
  ])
  expect(rowText(l, 'sum')).toBe('6.35')
})

test('money-change has three examples, easiest first, each ending with the change', () => {
  expect([0, 1, 2].map(n => lessonFor('money-change', n)?.title)).toEqual(['$10.00 − $4.27', '$20.00 − $13.65', '$50.00 − $32.89'])
  expect(lessonFor('money-change', 0)?.steps.at(-1)?.say).toBe('$10.00 minus $4.27 is $5.73. That is the change.')
  expect(lessonFor('money-change', 2)?.steps.at(-1)?.say).toBe('$50.00 minus $32.89 is $17.11. That is the change.')
})
