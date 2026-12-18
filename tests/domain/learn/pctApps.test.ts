import fc from 'fast-check'
import { appLesson, saleOneStepLesson } from '../../../src/domain/learn/pctApps'
import { lessonFor } from '../../../src/domain/learn'
import type { LinesLesson } from '../../../src/domain/learn/types'
import { lines, says, shortSteps } from './fracHelpers'

const freshes = (l: LinesLesson): number[] =>
  l.steps.flatMap(s => s.line ?? []).filter(p => p.fresh).map(p => Math.round(Number(p.text.replace(/[$,%]/g, '')) * 100))

test('sale price: find the discount, then take it away', () => {
  const l = appLesson('discount', 25, 4800)
  expect(l).toMatchObject({ board: 'lines', skillId: 'pct-applications', title: 'Sale price: 25% off $48.00' })
  expect(says(l)).toEqual([
    'Find the sale price: 25% off $48.00. First find the discount, then take it away from the price.',
    '25% of $48.00 = 0.25 × $48.00 = $12.00. That is the discount.',
    'Take the discount away from the price. $48.00 − $12.00 = $36.00.',
    'The sale price is $36.00.',
  ])
  expect(lines(l)).toEqual(['25% off $48.00', '25% of $48.00 = 0.25 × $48.00 = $12.00', '$48.00 − $12.00 = $36.00'])
  expect(l.steps.filter(s => s.line).every(s => s.note)).toBe(true)
  shortSteps(l)
})

test('sales tax: find the tax, then add it; a tip works the same way', () => {
  const l = appLesson('tax', 6, 3500)
  expect(says(l)).toEqual([
    'Find the total with 6% sales tax on $35.00. First find the tax, then add it to the price.',
    '6% of $35.00 = 0.06 × $35.00 = $2.10. That is the tax.',
    'Add the tax to the price. $35.00 + $2.10 = $37.10.',
    'The total is $37.10. A tip works the same way: find it, then add it to the bill.',
  ])
  expect(lines(l)[0]).toBe('6% sales tax on $35.00')
})

test('simple interest: 1 year, then times the years, then what you pay back', () => {
  const l = appLesson('interest', 4, 200000, 3)
  expect(says(l)).toEqual([
    'Find the simple interest on $2,000.00 at 4% a year for 3 years. Find 1 year of interest, then multiply by the years.',
    '4% of $2,000.00 = 0.04 × $2,000.00 = $80.00. That is the interest for 1 year.',
    'For 3 years: 3 × $80.00 = $240.00.',
    'To find what you pay back, add the interest to the amount. $2,000.00 + $240.00 = $2,240.00.',
    'The simple interest is $240.00, so you pay back $2,240.00.',
  ])
  expect(lines(l)).toEqual(['4% a year on $2,000.00 for 3 years', '4% of $2,000.00 = 0.04 × $2,000.00 = $80.00', '3 × $80.00 = $240.00', '$2,000.00 + $240.00 = $2,240.00'])
  expect(() => appLesson('interest', 4, 200000, 1)).toThrow()
  expect(() => appLesson('tax', 7, 3550)).toThrow()
})

test('sale price in one step: pay what is left', () => {
  const l = saleOneStepLesson(30, 6500)
  expect(l.title).toBe('Sale price in one step: 30% off $65.00')
  expect(says(l)).toEqual([
    'Find the sale price: 30% off $65.00, in one step.',
    'You pay what is left after the discount: 100% − 30% = 70% of the price.',
    '70% = 0.7. 0.7 × $65.00 = $45.50.',
    'The sale price is $45.50. Taking 30% off is the same as paying 70%.',
  ])
  expect(lines(l)).toEqual(['30% off $65.00', '100% − 30% = 70%', '0.7 × $65.00 = $45.50'])
})

test('property: two steps and one step give the same sale price', () => {
  fc.assert(fc.property(fc.integer({ min: 1, max: 9 }).map(n => n * 5), fc.integer({ min: 1, max: 400 }), (p, d) => {
    const price = d * 100
    const two = appLesson('discount', p, price)
    const one = saleOneStepLesson(p, price)
    const sale = price - (price * p) / 100
    expect(freshes(two).pop()).toBe(sale)
    expect(freshes(one).pop()).toBe(sale)
    const tax = appLesson('tax', p, price)
    expect(freshes(tax).pop()).toBe(price + (price * p) / 100)
    for (const l of [two, one, tax]) shortSteps(l)
  }))
})

test('pct-applications has four examples, the one-step sale price last', () => {
  expect([0, 1, 2, 3].map(n => lessonFor('pct-applications', n)!.title)).toEqual([
    'Sale price: 25% off $48.00', 'Total with 6% sales tax on $35.00', 'Simple interest: $2,000.00 at 4% for 3 years', 'Sale price in one step: 30% off $65.00',
  ])
})
