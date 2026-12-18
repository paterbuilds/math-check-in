import fc from 'fast-check'
import { pieAmountLesson, pieLargestLesson, pieTogetherLesson } from '../../../src/domain/learn/pie'
import { lastFresh, lines, says, shortSteps } from './figHelpers'

const SALES = { kind: 'pieChart' as const, title: 'Sales by department', slices: [{ label: 'Hats', percent: 30 }, { label: 'Coats', percent: 15 }, { label: 'Jeans', percent: 35 }, { label: 'Shirts', percent: 15 }, { label: 'Socks', percent: 5 }], total: { value: 4000, unit: '$' } }
const BUDGET = { kind: 'pieChart' as const, title: 'Monthly budget', slices: [{ label: 'Savings', percent: 15 }, { label: 'Utilities', percent: 10 }, { label: 'Clothes', percent: 15 }, { label: 'Rent', percent: 25 }, { label: 'Food', percent: 25 }, { label: 'Gas', percent: 10 }], total: { value: 4000, unit: '$' } }

test('the largest share: compare the percents', () => {
  const l = pieLargestLesson('The pie chart shows a clothing store\'s sales last month. Which department had the largest share of sales?', SALES)
  expect(l.skillId).toBe('read-pie-chart')
  expect(l.steps[0].figure).toEqual(SALES)
  expect(says(l).slice(1)).toEqual([
    'Each slice is a percent of the whole. Compare the percents on the slices.',
    'The slices are Hats 30%, Coats 15%, Jeans 35%, Shirts 15% and Socks 5%.',
    'The biggest percent is 35%, for Jeans. It is also the biggest slice.',
    'Jeans had the largest share.',
  ])
  expect(lines(l)).toEqual(['Jeans: 35%'])
})

test('a slice\'s amount, built from 10% or as a decimal', () => {
  const t = pieAmountLesson('Jordan made a pie chart of his monthly budget. How many dollars of the budget go to rent?', BUDGET, 'Rent', 'tens')
  expect(says(t)[1]).toBe('Find the Rent slice: it is 25%. The total under the pie is $4,000.00.')
  expect(lines(t)).toEqual(['25% of $4,000.00', '10% = $4,000.00 ÷ 10 = $400.00', '20% = 2 × $400.00 = $800.00', '5% = $400.00 ÷ 2 = $200.00', '25% = $800.00 + $200.00 = $1,000.00', '$1,000.00'])
  expect(says(t)[says(t).length - 1]).toBe('The answer is $1,000.00.')
  const d = pieAmountLesson('How many dollars of the budget go to rent?', BUDGET, 'Rent', 'decimal')
  expect(lastFresh(d)).toBe('$1,000.00')
})

test('two slices together: add the percents', () => {
  const l = pieTogetherLesson('What percent of the budget goes to rent and food together?', BUDGET, 'Rent', 'Food')
  expect(says(l).slice(1)).toEqual(['Find the two slices: Rent is 25% and Food is 25%.', 'Together means add the percents: 25% + 25% = 50%.', 'The answer is 50%.'])
  expect(() => pieLargestLesson('Q?', BUDGET)).toThrow()
})

test('property: a slice\'s amount is its percent of the total, and every step is short', () => {
  fc.assert(fc.property(fc.integer({ min: 1, max: 19 }), fc.integer({ min: 1, max: 50 }), fc.boolean(), (k, t, tens) => {
    const p = 5 * k, total = 20 * t
    const pie = { kind: 'pieChart' as const, title: 'T', slices: [{ label: 'A', percent: p }, { label: 'B', percent: 100 - p }], total: { value: total, unit: '$' } }
    const l = pieAmountLesson('Q?', pie, 'A', tens ? 'tens' : 'decimal')
    expect(Number(lastFresh(l).replace(/[^0-9.]/g, ''))).toBeCloseTo(total * p / 100, 6); shortSteps(l)
  }))
})
