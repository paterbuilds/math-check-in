import fc from 'fast-check'
import { takeOneLesson } from '../../../src/domain/learn/takeOne'
import { breakApartMultiplyLesson, placesAddLesson } from '../../../src/domain/learn/breakApart'
import { signRuleAddLesson } from '../../../src/domain/learn/signRule'
import { partialQuotientsLesson } from '../../../src/domain/learn/partialQuotients'
import { lineText } from '../../../src/domain/learn/lines'
import { num } from '../../../src/domain/learn/numberline'
import { lessonFor } from '../../../src/domain/learn'
import type { LinesLesson } from '../../../src/domain/learn/types'

const says = (l: LinesLesson): string[] => l.steps.map(s => s.say)
const lines = (l: LinesLesson): string[] => l.steps.filter(s => s.line).map(s => lineText(s.line!))
const value = (text: string): number => Number(text.replace('−', '-').replace(/,/g, ''))
const lastLine = (l: LinesLesson): string => lines(l).pop()!
/** Every step is short, and the last one only talks. */
const shortSteps = (l: LinesLesson): void => {
  for (const s of l.steps) { expect(s.say.split(/\s+/).length).toBeLessThanOrEqual(40); expect(s.say).not.toContain('!') }
  expect(l.steps[l.steps.length - 1]).toEqual({ say: l.steps[l.steps.length - 1].say })
}

test('700 − 438 by taking 1 off both numbers, so no column needs borrowing', () => {
  const l = takeOneLesson(700, 438)
  expect(l).toMatchObject({ board: 'lines', skillId: 'sub-across-zeros', title: '700 − 438' })
  expect(says(l)).toEqual([
    'Write the problem. 700 ends in 0s, so taking away in columns means a lot of borrowing. There is a way round it.',
    'Take 1 off the top number. 700 − 1 is 699.',
    'Take 1 off the bottom number too. 438 − 1 is 437. Both numbers moved down by 1, so the gap between them is the same.',
    'So 700 − 438 is the same as 699 − 437.',
    'Subtract each place. No borrowing is needed. Ones: 9 − 7 is 2. Tens: 9 − 3 is 6. Hundreds: 6 − 4 is 2.',
    '700 − 438 is 262.',
  ])
  expect(lines(l)).toEqual(['700 − 438', '700 − 1 = 699', '438 − 1 = 437', '699 − 437', '262'])
  expect(l.steps.map(s => s.note)).toEqual([undefined, true, true, undefined, undefined, undefined])
})

test('taking 1 off both is refused when a column would still need borrowing', () => {
  expect(() => takeOneLesson(503, 268)).toThrow()
  expect(() => takeOneLesson(700, 800)).toThrow()
  expect(says(takeOneLesson(5000, 2364))[4]).toBe('Subtract each place. No borrowing is needed. Ones: 9 − 3 is 6. Tens: 9 − 6 is 3. Hundreds: 9 − 3 is 6. Thousands: 4 − 2 is 2.')
})

test('property: taking 1 off both gives the same answer as subtracting', () => {
  fc.assert(fc.property(fc.integer({ min: 1, max: 9 }), fc.integer({ min: 2, max: 4 }), fc.integer({ min: 11, max: 8999 }), (lead, zeros, b) => {
    const a = lead * 10 ** zeros
    fc.pre(b < a && String(b).length >= String(a).length - 1)
    const l = takeOneLesson(a, b)
    expect(value(lastLine(l))).toBe(a - b)
    shortSteps(l)
  }))
})

test('46 × 8 by breaking 46 into tens and ones', () => {
  const l = breakApartMultiplyLesson(46, 8)
  expect(l).toMatchObject({ board: 'lines', skillId: 'mul-multidigit', title: '46 × 8' })
  expect(says(l)).toEqual([
    'Write the problem. 46 is 40 and 6, so you can multiply each part by 8 and add the answers.',
    'Break 46 apart. Write 40 × 8 plus 6 × 8.',
    'Work out 40 × 8. 4 × 8 is 32, so 40 × 8 is 320.',
    'Work out 6 × 8. That is 48.',
    'Add the parts. 320 + 48 is 368.',
    '46 × 8 is 368.',
  ])
  expect(lines(l)).toEqual(['46 × 8', '40 × 8 + 6 × 8', '320 + 6 × 8', '320 + 48', '368'])
  expect(l.steps.map(s => s.under)).toEqual([undefined, undefined, [0, 4], [4, 8], [0, 4], undefined])
})

test('breaking apart three digits, and a 0 digit gives no part', () => {
  expect(lines(breakApartMultiplyLesson(327, 6))).toEqual(['327 × 6', '300 × 6 + 20 × 6 + 7 × 6', '1,800 + 20 × 6 + 7 × 6', '1,800 + 120 + 7 × 6', '1,800 + 120 + 42', '1,962'])
  expect(lines(breakApartMultiplyLesson(406, 3))).toEqual(['406 × 3', '400 × 3 + 6 × 3', '1,200 + 6 × 3', '1,200 + 18', '1,218'])
  expect(() => breakApartMultiplyLesson(46, 12)).toThrow()
  expect(() => breakApartMultiplyLesson(40, 8)).toThrow()
})

test('property: the parts of a break-apart multiplication add to the product', () => {
  fc.assert(fc.property(fc.integer({ min: 11, max: 9999 }), fc.integer({ min: 2, max: 9 }), (a, b) => {
    fc.pre([...String(a)].filter(d => d !== '0').length >= 2)
    const l = breakApartMultiplyLesson(a, b)
    expect(value(lastLine(l))).toBe(a * b)
    shortSteps(l)
  }))
})

test('367 + 258 by adding each place on its own', () => {
  const l = placesAddLesson(367, 258)
  expect(l).toMatchObject({ board: 'lines', skillId: 'add-multidigit', title: '367 + 258' })
  expect(says(l)).toEqual([
    'Write the problem. Add each place on its own, biggest first. Then join the totals.',
    'Add the hundreds. 300 + 200 is 500.',
    'Add the tens. 60 + 50 is 110.',
    'Add the ones. 7 + 8 is 15.',
    'Write the totals in a row.',
    'Add them. 500 + 110 is 610, and 610 + 15 is 625.',
    '367 + 258 is 625.',
  ])
  expect(lines(l)).toEqual(['367 + 258', '300 + 200 = 500', '60 + 50 = 110', '7 + 8 = 15', '500 + 110 + 15', '625'])
})

test('adding by places: four digits, and numbers of different lengths are refused', () => {
  expect(says(placesAddLesson(2745, 1638))[6]).toBe('Add them. 3,000 + 1,300 is 4,300, 4,300 + 70 is 4,370, and 4,370 + 13 is 4,383.')
  expect(() => placesAddLesson(367, 58)).toThrow()
})

test('property: the place totals add to the sum', () => {
  fc.assert(fc.property(fc.integer({ min: 2, max: 4 }).chain(n => fc.tuple(fc.integer({ min: 10 ** (n - 1), max: 10 ** n - 1 }), fc.integer({ min: 10 ** (n - 1), max: 10 ** n - 1 }))), ([a, b]) => {
    const l = placesAddLesson(a, b)
    expect(value(lastLine(l))).toBe(a + b)
    shortSteps(l)
  }))
})

test('−38 + 15 by the sign rule: different signs, so subtract the sizes', () => {
  const l = signRuleAddLesson(-38, 15)
  expect(l).toMatchObject({ board: 'lines', skillId: 'neg-add', title: '−38 + 15' })
  expect(says(l)).toEqual([
    'Write the problem. These numbers are too big to hop one place at a time, so use their sizes and their signs.',
    'The signs are different, so subtract the smaller size from the bigger one. 38 − 15 is 23.',
    'The answer takes the sign of the number with the bigger size. 38 is bigger than 15, and the 38 is negative. Write −23.',
    '−38 + 15 is −23.',
  ])
  expect(lines(l)).toEqual(['−38 + 15', '38 − 15 = 23', '−23'])
})

test('the sign rule with the same signs, and with a positive answer', () => {
  const l = signRuleAddLesson(-24, -17)
  expect(l.title).toBe('−24 + (−17)')
  expect(says(l).slice(1)).toEqual([
    'Both numbers are negative, so add their sizes. 24 + 17 is 41.',
    'Both numbers were negative, so the answer is negative too. Write −41.',
    '−24 + (−17) is −41.',
  ])
  expect(says(signRuleAddLesson(52, -30))[2]).toBe('The answer takes the sign of the number with the bigger size. 52 is bigger than 30, and the 52 is positive. Write 22.')
  expect(() => signRuleAddLesson(24, 17)).toThrow()
  expect(() => signRuleAddLesson(-24, 24)).toThrow()
})

test('property: the sign rule gives the sum', () => {
  fc.assert(fc.property(fc.integer({ min: -99, max: 99 }), fc.integer({ min: -99, max: 99 }), (a, b) => {
    fc.pre(a !== 0 && b !== 0 && (a < 0 || b < 0) && a !== -b)
    const l = signRuleAddLesson(a, b)
    expect(value(lastLine(l))).toBe(a + b)
    shortSteps(l)
  }))
})

test('936 ÷ 4 by partial quotients: take away easy chunks of 4s, then add the chunks', () => {
  const l = partialQuotientsLesson(936, 4)
  expect(l).toMatchObject({ board: 'lines', skillId: 'div-long', title: '936 ÷ 4' })
  expect(says(l)).toEqual([
    'Write the problem. We are finding how many 4s are in 936. Take them away in easy chunks.',
    'Try hundreds. 200 × 4 is 800, which fits in 936. 300 × 4 is 1,200, which is too big.',
    'Take the 800 away. 936 − 800 is 136. That is what is left.',
    'Try tens. 30 × 4 is 120, which fits in 136. 40 × 4 is 160, which is too big.',
    'Take the 120 away. 136 − 120 is 16. That is what is left.',
    'Try ones. 4 × 4 is 16, which is all of it.',
    'Take the 16 away. 16 − 16 is 0. Nothing is left.',
    'Add up how many 4s you took away: 200 + 30 + 4.',
    '200 + 30 + 4 is 234.',
    '936 ÷ 4 is 234.',
  ])
  expect(lines(l)).toEqual(['936 ÷ 4', '200 × 4 = 800', '936 − 800 = 136', '30 × 4 = 120', '136 − 120 = 16', '4 × 4 = 16', '16 − 16 = 0', '200 + 30 + 4', '234'])
})

test('partial quotients skips a place with no chunk and refuses a remainder', () => {
  expect(lines(partialQuotientsLesson(824, 4))).toEqual(['824 ÷ 4', '200 × 4 = 800', '824 − 800 = 24', '6 × 4 = 24', '24 − 24 = 0', '200 + 6', '206'])
  expect(() => partialQuotientsLesson(825, 4)).toThrow()
  expect(() => partialQuotientsLesson(36, 4)).toThrow()
})

test('property: the chunks add to the quotient', () => {
  fc.assert(fc.property(fc.integer({ min: 2, max: 40 }), fc.integer({ min: 11, max: 999 }), (b, q) => {
    fc.pre([...String(q)].filter(d => d !== '0').length >= 2)
    const l = partialQuotientsLesson(b * q, b)
    expect(value(lastLine(l))).toBe(q)
    expect(lines(l).filter(t => t.includes('×')).map(t => value(t.split(' ')[0])).reduce((x, y) => x + y, 0)).toBe(q)
    shortSteps(l)
  }))
})

test('the second methods are registered after the first ones', () => {
  const titles = (skill: string, ks: number[]): (string | undefined)[] => ks.map(k => `${lessonFor(skill, k)?.board ?? 'stacked'} ${lessonFor(skill, k)?.title}`)
  expect(titles('sub-across-zeros', [3, 4])).toEqual(['lines 700 − 438', 'lines 5,000 − 2,364'])
  expect(titles('mul-multidigit', [3, 4])).toEqual(['lines 46 × 8', 'lines 327 × 6'])
  expect(titles('add-multidigit', [3, 4])).toEqual(['lines 367 + 258', 'lines 2,745 + 1,638'])
  expect(titles('neg-add', [4, 5])).toEqual([`lines ${num(-38)} + 15`, 'lines −24 + (−17)'])
  expect(titles('div-long', [3, 4])).toEqual(['lines 936 ÷ 4', 'lines 1,288 ÷ 23'])
})
