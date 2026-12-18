import fc from 'fast-check'
import { tableCellLesson, tableTwoLesson } from '../../../src/domain/learn/dataTable'
import { lastFresh, lines, says, shortSteps } from './figHelpers'

const BILLS = { kind: 'dataTable' as const, title: 'Monthly bills', columns: ['Bill', 'March', 'April', 'May'], rows: [['Phone', '$40', '$30', '$80'], ['Internet', '$60', '$35', '$45'], ['Water', '$40', '$60', '$40']] }

test('one cell: the row first, then the column, then where they meet', () => {
  const l = tableCellLesson('The table shows monthly bills. How many dollars was the water bill in April?', BILLS, 'Water', 'April')
  expect(l.skillId).toBe('read-table')
  expect(l.steps[0].figure).toEqual(BILLS)
  expect(says(l)).toEqual([
    'The table shows monthly bills. How many dollars was the water bill in April?',
    'Find the row first. Go down the first column to the Water row.',
    'Then find the column. Go across the top to the April column.',
    'Where the Water row meets the April column, the table shows $60.',
    'The answer is $60.',
  ])
  expect(lines(l)).toEqual(['Row: Water', 'Column: April', 'Water, April: $60'])
  expect(lastFresh(l)).toBe('$60')
})

test('two cells, then a difference or a total', () => {
  const d = tableTwoLesson('How many dollars more was the internet bill than the phone bill in March?', BILLS, ['Internet', 'March'], ['Phone', 'March'], '−')
  expect(says(d).slice(1)).toEqual([
    'Find each number the same way: its row, then its column.',
    'The Internet row meets the March column at $60.',
    'The Phone row meets the March column at $40.',
    'How many more means take away: $60 − $40 = $20.',
    'The answer is $20.',
  ])
  expect(lines(d)).toEqual(['Internet, March: $60', 'Phone, March: $40', '$60 − $40 = $20'])
  const t = tableTwoLesson('How many dollars were the phone bills in April and May together?', BILLS, ['Phone', 'April'], ['Phone', 'May'], '+')
  expect(says(t)[4]).toBe('Together means add: $30 + $80 = $110.')
  expect(() => tableCellLesson('Q?', BILLS, 'Gas', 'May')).toThrow()
})

test('property: the answer is the cells read off the table, and every step is short', () => {
  fc.assert(fc.property(fc.array(fc.integer({ min: 1, max: 999 }), { minLength: 6, maxLength: 6 }), fc.boolean(), (v, money) => {
    const cell = (n: number) => (money ? `$${n}` : String(n))
    const t = { kind: 'dataTable' as const, title: 'T', columns: ['Name', 'A', 'B'], rows: [['X', cell(v[0]), cell(v[1])], ['Y', cell(v[2]), cell(v[3])], ['Z', cell(v[4]), cell(v[5])]] }
    const a = tableTwoLesson('Q?', t, ['X', 'A'], ['Z', 'B'], '+')
    expect(Number(lastFresh(a).replace(/[^0-9]/g, ''))).toBe(v[0] + v[5]); shortSteps(a)
    const b = tableCellLesson('Q?', t, 'Y', 'B')
    expect(lastFresh(b)).toBe(cell(v[3])); shortSteps(b)
  }))
})
