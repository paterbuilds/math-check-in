import fc from 'fast-check'
import { moneyCountLesson } from '../../../src/domain/learn/moneyCount'
import { moneyText } from '../../../src/domain/items/money'
import { lastFresh, lines, says, shortSteps } from './figHelpers'

test('counting on from the biggest bill to the smallest coin, with the money beside the working', () => {
  const l = moneyCountLesson([2000, 500, 100], [25, 25, 10, 5, 1, 1], 'count')
  expect(l.skillId).toBe('money-count')
  expect(l.steps[0].figure).toEqual({ kind: 'money', bills: [2000, 500, 100], coins: [25, 25, 10, 5, 1, 1] })
  expect(says(l)).toEqual([
    'How much money is shown? Count from the biggest bill to the smallest coin.',
    'Start with the biggest: 1 twenty-dollar bill. That is $20.00.',
    'Count on 1 five-dollar bill: $25.00.',
    'Count on 1 one-dollar bill: $26.00.',
    'Count on 2 quarters, 25 cents each: $26.25, $26.50.',
    'Count on 1 dime, 10 cents: $26.60.',
    'Count on 1 nickel, 5 cents: $26.65.',
    'Count on 2 pennies, 1 cent each: $26.66, $26.67.',
    'There is $26.67 in all.',
  ])
  expect(lines(l)).toEqual(['$20.00', '$20.00 + $5.00 = $25.00', '$25.00 + $1.00 = $26.00', '$26.00 + $0.50 = $26.50', '$26.50 + $0.10 = $26.60', '$26.60 + $0.05 = $26.65', '$26.65 + $0.02 = $26.67'])
  expect(lastFresh(l)).toBe('$26.67')
})

test('grouping the same bills and coins: each group is multiplied, then the groups are added', () => {
  const l = moneyCountLesson([500], [25, 25, 25, 25, 10, 10, 10, 1, 1, 1, 1], 'group')
  expect(says(l)).toEqual([
    'How much money is shown? Group the same bills and coins. Find what each group is worth, then add.',
    '1 five-dollar bill: 1 × $5.00 = $5.00.',
    '4 quarters, 25 cents each: 4 × 25 = 100 cents, which is $1.00.',
    '3 dimes, 10 cents each: 3 × 10 = 30 cents, which is $0.30.',
    '4 pennies, 1 cent each: 4 × 1 = 4 cents, which is $0.04.',
    'Add the groups: $5.00 + $1.00 + $0.30 + $0.04 = $6.34.',
    'There is $6.34 in all.',
  ])
  expect(lines(l)).toEqual(['1 × $5.00 = $5.00', '4 × $0.25 = $1.00', '3 × $0.10 = $0.30', '4 × $0.01 = $0.04', '$6.34'])
})

test('a question in words opens with its words and a picture of the money', () => {
  const l = moneyCountLesson([500, 500, 500], [25, 25, 25, 25, 25, 25, 10, 10, 10, 10], 'group', true)
  expect(says(l)[0]).toBe('How much money is 3 five-dollar bills, 6 quarters and 4 dimes? Group the same bills and coins. Find what each group is worth, then add.')
  expect(l.title).toBe('How much money is 3 five-dollar bills, 6 quarters and 4 dimes?')
  expect(says(l)[2]).toBe('6 quarters, 25 cents each: 6 × 25 = 150 cents, which is $1.50.')
  expect(lastFresh(l)).toBe('$16.90')
  expect(says(moneyCountLesson([], [10], 'count'))[1]).toBe('Start with the biggest: 1 dime, 10 cents. That is $0.10.')
})

const pile = fc.tuple(fc.array(fc.constantFrom(2000, 1000, 500, 100), { maxLength: 6 }), fc.array(fc.constantFrom(25, 10, 5, 1), { maxLength: 10 }))
  .filter(([b, c]) => b.length + c.length > 0)

test('any pile of money is counted to its total both ways, in short plain steps', () => {
  fc.assert(fc.property(pile, fc.boolean(), ([bills, coins], words) => {
    const total = [...bills, ...coins].reduce((a, b) => a + b, 0)
    for (const method of ['count', 'group'] as const) {
      const l = moneyCountLesson(bills, coins, method, words)
      shortSteps(l)
      expect(lastFresh(l)).toBe(moneyText(total))
      expect(says(l)[says(l).length - 1]).toBe(`There is ${moneyText(total)} in all.`)
    }
  }))
})
