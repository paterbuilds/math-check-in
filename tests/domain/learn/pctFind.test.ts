import fc from 'fast-check'
import { findPctLesson, findWholeLesson } from '../../../src/domain/learn/pctFind'
import { lessonFor } from '../../../src/domain/learn'
import type { LinesLesson } from '../../../src/domain/learn/types'
import { lines, says, shortSteps } from './fracHelpers'

const fresh = (l: LinesLesson): string => l.steps.flatMap(s => s.line ?? []).filter(p => p.fresh).pop()!.text
const hundredths = (t: string): number => Math.round(Number(t.replace(/[$,%]/g, '')) * 100)

test('what percent of 60 is 18: divide, then the point hops 2 places right', () => {
  const l = findPctLesson(1800, 6000, false, 'divide')
  expect(l).toMatchObject({ board: 'lines', skillId: 'pct-find', title: 'What percent of 60 is 18?' })
  expect(says(l)).toEqual([
    'What percent of 60 is 18? The part is 18 and the whole is 60. Divide the part by the whole.',
    '18 ÷ 60 = 0.3.',
    'Change 0.3 to a percent: multiply by 100, so the point hops 2 places to the right. Write a 0 in the empty place.',
    '0.3 = 30%.',
    '18 is 30% of 60.',
  ])
  expect(lines(l)).toEqual(['18 ÷ 60', '0.3', '30%'])
  expect(l.steps[2].hops).toEqual({ digits: '030', from: 1, to: 3, zeros: [2, 2] })
  expect(lines(findPctLesson(900, 3600, true, 'divide'))).toEqual(['$9.00 ÷ $36.00', '0.25', '25%'])
  expect(() => findPctLesson(700, 3000, false, 'divide')).toThrow()
  shortSteps(l)
})

test('what percent of 25 is 9: part over whole, bottom made 100', () => {
  const l = findPctLesson(900, 2500, false, 'hundred')
  expect(says(l)).toEqual([
    'What percent of 25 is 9? Write the part over the whole: 9/25.',
    'Percent means out of 100, so make the bottom number 100. 25 × 4 = 100, so multiply the top and bottom by 4.',
    '9 × 4 = 36, so 9/25 = 36/100.',
    '36 out of 100 is 36%.',
    '9 is 36% of 25.',
  ])
  expect(lines(l)).toEqual(['9/25', '9 × 4 over 25 × 4', '36/100', '36%'])
  expect(() => findPctLesson(900, 3000, false, 'hundred')).toThrow()
})

test('the whole from 20%: work back to 10%, then 100%', () => {
  const l = findWholeLesson(20, 1200, true, 'bill', 'back')
  expect(l.title).toBe('20% of a bill is $12.00')
  expect(says(l)).toEqual([
    '20% of a bill is $12.00. Find the whole bill, which is 100%.',
    'Work back to 10%. 20% is 2 lots of 10%, so 10% is $12.00 ÷ 2 = $6.00.',
    '100% is 10 lots of 10%. 10 × $6.00 = $60.00.',
    'The whole bill is $60.00.',
  ])
  expect(lines(l)).toEqual(['20% = $12.00', '10% = $12.00 ÷ 2 = $6.00', '100% = 10 × $6.00 = $60.00'])
  expect(lines(findWholeLesson(10, 450, true, 'bill', 'back')).slice(1)).toEqual(['100% = 10 × $4.50 = $45.00'])
  expect(says(findWholeLesson(4, 300, true, 'bill', 'back'))[1]).toBe('Work back to 1%. 4% is 4 lots of 1%, so 1% is $3.00 ÷ 4 = $0.75.')
  expect(() => findWholeLesson(25, 1200, true, 'bill', 'back')).toThrow()
})

test('the whole from 35%: divide the part by the decimal', () => {
  const l = findWholeLesson(35, 1400, true, 'price', 'divide')
  expect(says(l)).toEqual([
    '35% of a price is $14.00. Find the whole price, which is 100%.',
    '35% = 0.35. The part is 0.35 times the whole, so divide the part by 0.35 to find the whole.',
    '$14.00 ÷ 0.35 = $40.00.',
    'Check: 0.35 × $40.00 = $14.00.',
    'The whole price is $40.00.',
  ])
  expect(lines(l)).toEqual(['35% = $14.00', '35% = 0.35', '$14.00 ÷ 0.35 = $40.00', '0.35 × $40.00 = $14.00'])
  shortSteps(l)
})

test('property: the percent times the whole gives the part', () => {
  fc.assert(fc.property(fc.integer({ min: 1, max: 99 }), fc.integer({ min: 1, max: 200 }), (p, w) => {
    const whole = w * 100 * 100
    const part = (whole * p) / 100
    expect(fresh(findPctLesson(part, whole, true, 'divide'))).toBe(`${p}%`)
    const back = findWholeLesson(p, part, true, 'bill', p < 10 || p % 10 === 0 ? 'back' : 'divide')
    expect(hundredths(fresh(back))).toBe(whole)
    for (const l of [back, findWholeLesson(p, part, false, 'bill', 'divide')]) shortSteps(l)
  }))
})

test('pct-find has four examples', () => {
  expect([0, 1, 2, 3].map(n => lessonFor('pct-find', n)!.title)).toEqual(['What percent of 60 is 18?', 'What percent of 25 is 9?', '20% of a bill is $12.00', '35% of a price is $14.00'])
})
