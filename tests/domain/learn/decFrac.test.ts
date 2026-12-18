import fc from 'fast-check'
import { decToFracLesson, fracToDecByTenLesson, fracToDecDivideLesson } from '../../../src/domain/learn/decFrac'
import { gcd } from '../../../src/domain/learn/fracSimplify'
import { lessonFor } from '../../../src/domain/learn'
import type { LinesLesson } from '../../../src/domain/learn/types'
import { lastLine, lines, says, shortSteps, worth } from './fracHelpers'

test('0.75 as a fraction: place value, then simplest form', () => {
  const l = decToFracLesson('0.75')
  expect(l).toMatchObject({ board: 'lines', skillId: 'dec-frac-convert', title: '0.75 as a fraction' })
  expect(says(l)).toEqual([
    'Write 0.75 as a fraction. Look at the last digit: 5 is in the hundredths place.',
    'So 0.75 is 75 hundredths. Write 75 on top and 100 on the bottom.',
    '25 goes into both 75 and 100. Divide both by 25 to get the simplest form.',
    '0.75 = 3/4.',
  ])
  expect(lines(l)).toEqual(['0.75', '75/100', '3/4'])
  expect(lines(decToFracLesson('0.3'))).toEqual(['0.3', '3/10'])
  expect(says(decToFracLesson('0.05'))[1]).toBe('So 0.05 is 5 hundredths. Write 5 on top and 100 on the bottom.')
  expect(lines(decToFracLesson('0.125'))).toEqual(['0.125', '125/1000', '1/8'])
  expect(() => decToFracLesson('1.5')).toThrow()
  expect(() => decToFracLesson('0.0')).toThrow()
})

test('3/5 as a decimal: make the bottom number 10', () => {
  const l = fracToDecByTenLesson(3, 5)
  expect(says(l)).toEqual([
    'Write 3/5 as a decimal. Decimals count tenths, hundredths and thousandths, so make the bottom number 10.',
    '10 is 5 × 2, so multiply the top and bottom by 2. 3 × 2 = 6 and 5 × 2 = 10.',
    '6/10 is 6 tenths. Written as a decimal, that is 0.6.',
    '3/5 = 0.6.',
  ])
  expect(lines(l)).toEqual(['3/5', '3/5 = 3 × 2 over 5 × 2 = 6/10', '0.6'])
  expect(lines(fracToDecByTenLesson(3, 4))).toEqual(['3/4', '3/4 = 3 × 25 over 4 × 25 = 75/100', '0.75'])
  expect(lines(fracToDecByTenLesson(7, 100))).toEqual(['7/100', '0.07'])
  expect(() => fracToDecByTenLesson(1, 3)).toThrow()
})

test('3/8 as a decimal: divide the top by the bottom', () => {
  const l = fracToDecDivideLesson(3, 8)
  expect(says(l)).toEqual([
    'Write 3/8 as a decimal. A fraction is its top divided by its bottom, so work out 3 ÷ 8.',
    '8 does not go into 3, so the answer starts with 0 and a point. Put a 0 after the 3 to make 30. 30 ÷ 8 = 3 with 6 left over.',
    'Bring down a 0 next to the 6 left over to make 60. 60 ÷ 8 = 7 with 4 left over.',
    'Bring down a 0 next to the 4 left over to make 40. 40 ÷ 8 = 5 with nothing left over, so stop.',
    'The digits after the point are 3, 7, 5. So 3/8 = 0.375.',
    '3/8 = 0.375.',
  ])
  expect(lines(l)).toEqual(['3/8', '30 ÷ 8 = 3 with 6 left over', '60 ÷ 8 = 7 with 4 left over', '40 ÷ 8 = 5', '0.375'])
  expect(lines(fracToDecDivideLesson(1, 20))).toEqual(['1/20', '10 ÷ 20 = 0 with 10 left over', '100 ÷ 20 = 5', '0.05'])
  expect(() => fracToDecDivideLesson(1, 3)).toThrow()
})

const decWorth = (text: string): number => Number(text)

test('property: every way writes the same amount it started with', () => {
  fc.assert(fc.property(fc.integer({ min: 1, max: 3 }).chain(p => fc.tuple(fc.integer({ min: 1, max: 10 ** p - 1 }), fc.constant(p))), ([u, p]) => {
    const text = `0.${String(u).padStart(p, '0')}`
    const l = decToFracLesson(text)
    const ans = lastLine(l)[0]
    expect(worth(ans)).toBeCloseTo(Number(text), 9)
    expect(gcd(Number(ans.num), Number(ans.den))).toBe(1)
    shortSteps(l)
  }))
  const ends = fc.constantFrom(2, 4, 5, 8, 10, 20, 25, 40, 50, 100, 125, 200, 250, 500).chain(d => fc.tuple(fc.integer({ min: 1, max: d - 1 }), fc.constant(d)))
  fc.assert(fc.property(ends, ([n, d]) => {
    for (const l of [fracToDecByTenLesson(n, d), ...(d <= 100 ? [fracToDecDivideLesson(n, d)] : [])]) {
      expect(decWorth(lastLine(l)[0].text)).toBeCloseTo(n / d, 9)
      shortSteps(l)
    }
  }))
})

test('dec-frac-convert has three examples: to a fraction, then both ways to a decimal', () => {
  const three = [0, 1, 2].map(k => lessonFor('dec-frac-convert', k) as LinesLesson)
  expect(three.map(l => l.title)).toEqual(['0.75 as a fraction', '3/5 as a decimal', '3/8 as a decimal'])
  three.forEach(shortSteps)
})
