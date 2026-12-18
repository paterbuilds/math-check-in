import fc from 'fast-check'
import { pctOfLesson } from '../../../src/domain/learn/pctOf'
import { lessonFor } from '../../../src/domain/learn'
import type { LinesLesson } from '../../../src/domain/learn/types'
import { lines, says, shortSteps } from './fracHelpers'

const fresh = (l: LinesLesson): string => l.steps.flatMap(s => s.line ?? []).filter(p => p.fresh).pop()!.text
const hundredths = (t: string): number => Math.round(Number(t.replace(/[$,]/g, '')) * 100)

test('30% of $80.00: find 10%, then 3 lots of it', () => {
  const l = pctOfLesson(30, 8000, true, 'tens')
  expect(l).toMatchObject({ board: 'lines', skillId: 'pct-of-number', title: '30% of $80.00' })
  expect(says(l)).toEqual([
    'Find 30% of $80.00. Build it from 10%, which is easy to find.',
    '10% is 1/10. To find 10%, divide by 10: $80.00 ÷ 10 = $8.00.',
    '30% is 3 lots of 10%. 3 × $8.00 = $24.00.',
    'So 30% of $80.00 is $24.00.',
    '30% of $80.00 = $24.00.',
  ])
  expect(lines(l)).toEqual(['30% of $80.00', '10% = $80.00 ÷ 10 = $8.00', '30% = 3 × $8.00 = $24.00', '$24.00'])
  expect(l.steps[3].note).toBeUndefined()
  shortSteps(l)
})

test('15% of $64.00: 10% and half of it for 5%', () => {
  const l = pctOfLesson(15, 6400, true, 'tens')
  expect(says(l).slice(1, 4)).toEqual([
    '10% is 1/10. To find 10%, divide by 10: $64.00 ÷ 10 = $6.40.',
    '5% is half of 10%. Half of $6.40 is $3.20.',
    '15% is 10% + 5%. $6.40 + $3.20 = $9.60.',
  ])
  expect(lines(l)).toEqual(['15% of $64.00', '10% = $64.00 ÷ 10 = $6.40', '5% = $6.40 ÷ 2 = $3.20', '15% = $6.40 + $3.20 = $9.60', '$9.60'])
})

test('6% of $250.00 from 1%, and 23% of 300 from 10% and 1%', () => {
  const l = pctOfLesson(6, 25000, true, 'tens')
  expect(says(l).slice(0, 3)).toEqual([
    'Find 6% of $250.00. Build it from 1%, which is easy to find.',
    '1% is 1/100. To find 1%, divide by 100: $250.00 ÷ 100 = $2.50.',
    '6% is 6 lots of 1%. 6 × $2.50 = $15.00.',
  ])
  expect(lines(pctOfLesson(23, 30000, false, 'tens'))).toEqual(['23% of 300', '10% = 300 ÷ 10 = 30', '20% = 2 × 30 = 60', '1% = 30 ÷ 10 = 3', '3% = 3 × 3 = 9', '23% = 60 + 9 = 69', '69'])
  expect(lines(pctOfLesson(10, 4500, true, 'tens'))).toEqual(['10% of $45.00', '10% = $45.00 ÷ 10 = $4.50', '$4.50'])
  expect(() => pctOfLesson(15, 6450, true, 'tens')).toThrow()
})

test('35% of 240: change the percent to a decimal and multiply', () => {
  const l = pctOfLesson(35, 24000, false, 'decimal')
  expect(says(l)).toEqual([
    'Find 35% of 240. Change the percent to a decimal, then multiply.',
    '35% = 0.35, so 35% of 240 is 0.35 × 240.',
    '0.35 × 240 = 84.',
    '35% of 240 = 84.',
  ])
  expect(lines(l)).toEqual(['35% of 240', '0.35 × 240', '84'])
  expect(lines(pctOfLesson(8, 4550, true, 'decimal'))[1]).toBe('0.08 × $45.50')
})

test('property: both ways write whole × percent ÷ 100', () => {
  fc.assert(fc.property(fc.integer({ min: 1, max: 99 }), fc.integer({ min: 1, max: 500 }), fc.boolean(), (p, w, isMoney) => {
    const whole = w * 200
    const a = pctOfLesson(p, whole, isMoney, 'tens')
    const b = pctOfLesson(p, whole, isMoney, 'decimal')
    expect(hundredths(fresh(a))).toBe((whole * p) / 100)
    expect(hundredths(fresh(b))).toBe((whole * p) / 100)
    shortSteps(a)
    shortSteps(b)
  }))
})

test('pct-of-number has four examples, building from 10% first', () => {
  expect([0, 1, 2, 3].map(n => lessonFor('pct-of-number', n)!.title)).toEqual(['30% of $80.00', '15% of $64.00', '6% of $250.00', '35% of 240'])
})
