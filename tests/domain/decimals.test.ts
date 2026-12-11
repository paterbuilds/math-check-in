import { expect, test } from 'vitest'
import fc from 'fast-check'
import {
  centsOf, dec, decAdd, decCmp, decDiv, decEq, decLabel, decMul, decNorm, decShift, decSub, decText, decToFrac, fracToDec, moneyLabel,
} from '../../src/domain/decimals'
import type { Dec, Frac } from '../../src/domain/types'

/** A Dec from a decimal string, for readable tests ("0.375" -> 375 / 10^3). */
const d = (s: string): Dec => {
  const [i, f = ''] = s.split('.')
  return dec(Number(i + f), f.length)
}
const fr = (whole: number, num: number, den: number): Frac => ({ whole, num, den })

test('0.1 + 0.2 is exactly 0.3', () => {
  expect(decEq(decAdd(d('0.1'), d('0.2')), d('0.3'))).toBe(true)
  expect(decAdd(d('0.1'), d('0.2'))).toEqual(d('0.3'))
})
test('1.1 × 1.1 is 1.21', () => expect(decMul(d('1.1'), d('1.1'))).toEqual(d('1.21')))
test('4.35 shifted two places left of the point is 435', () => {
  expect(decShift(d('4.35'), 2)).toEqual(d('435'))
  expect(decShift(d('4.35'), -2)).toEqual(d('0.0435'))
  expect(decShift(d('3'), 3)).toEqual(d('3000'))
})
test('0.3 ÷ 0.1 is 3; 1 ÷ 3 does not end within 3 places', () => {
  expect(decDiv(d('0.3'), d('0.1'), 3)).toEqual(d('3'))
  expect(decDiv(d('1'), d('3'), 3)).toBeNull()
  expect(decDiv(d('1'), d('8'), 3)).toEqual(d('0.125'))
  expect(decDiv(d('1'), d('16'), 3)).toBeNull()
  expect(() => decDiv(d('1'), d('0'), 3)).toThrow(RangeError)
})
test('subtraction never goes below zero', () => {
  expect(decSub(d('5'), d('2.75'))).toEqual(d('2.25'))
  expect(() => decSub(d('2.75'), d('5'))).toThrow(RangeError)
})
test('decNorm strips trailing zeros; decEq and decCmp ignore them', () => {
  expect(decNorm(d('0.500'))).toEqual(d('0.5'))
  expect(decNorm(d('3.00'))).toEqual({ units: 3, places: 0 })
  expect(decNorm(d('0'))).toEqual({ units: 0, places: 0 })
  expect(decEq(d('0.30'), d('0.3'))).toBe(true)
  expect(decCmp(d('0.5'), d('0.45'))).toBe(1)
  expect(decCmp(d('0.45'), d('0.5'))).toBe(-1)
  expect(decCmp(d('2.50'), d('2.5'))).toBe(0)
})
test('dec rejects negative, fractional or unsafe units and places outside 0–6', () => {
  expect(() => dec(-1, 0)).toThrow(RangeError)
  expect(() => dec(1.5, 0)).toThrow(RangeError)
  expect(() => dec(2 ** 53, 0)).toThrow(RangeError)
  expect(() => dec(1, 7)).toThrow(RangeError)
  expect(() => dec(1, -1)).toThrow(RangeError)
})
test('decToFrac is simplified and mixed; fracToDec ends or is null', () => {
  expect(decToFrac(d('0.375'))).toEqual(fr(0, 3, 8))
  expect(decToFrac(d('2.5'))).toEqual(fr(2, 1, 2))
  expect(decToFrac(d('4'))).toEqual(fr(4, 0, 1))
  expect(decToFrac(d('0'))).toEqual(fr(0, 0, 1))
  expect(fracToDec(fr(0, 3, 8), 3)).toEqual(d('0.375'))
  expect(fracToDec(fr(1, 1, 4), 3)).toEqual(d('1.25'))
  expect(fracToDec(fr(0, 6, 8), 3)).toEqual(d('0.75'))
  expect(fracToDec(fr(0, 1, 3), 6)).toBeNull()
  expect(fracToDec(fr(0, 1, 16), 3)).toBeNull()
  expect(fracToDec(fr(0, 1, 16), 4)).toEqual(d('0.0625'))
})
test.each([
  ['0.375', '0.375', '0.375'],
  ['3', '3', '3'],
  ['3.00', '3', '3'],
  ['1250.75', '1250.75', '1,250.75'],
  ['1234567.5', '1234567.5', '1,234,567.5'],
  ['0.05', '0.05', '0.05'],
  ['0', '0', '0'],
  ['100', '100', '100'],
])('decText(%s) is %s and decLabel is %s', (s, text, label) => {
  expect(decText(d(s))).toBe(text)
  expect(decLabel(d(s))).toBe(label)
})

// ---- Property: every operation agrees with exact BigInt rational arithmetic. ----
const arbDec = fc.record({ units: fc.integer({ min: 0, max: 9_999_999 }), places: fc.integer({ min: 0, max: 6 }) })
const TEN = 10n
/** [numerator, denominator] as BigInt. */
const rat = (x: Dec): [bigint, bigint] => [BigInt(x.units), TEN ** BigInt(x.places)]
const ratEq = ([an, ad]: [bigint, bigint], [bn, bd]: [bigint, bigint]): boolean => an * bd === bn * ad
/** Ends within maxPlaces? (n/d) × 10^maxPlaces is whole. */
const endsWithin = ([n, d]: [bigint, bigint], maxPlaces: number): boolean => (n * TEN ** BigInt(maxPlaces)) % d === 0n

test('every operation agrees with BigInt rational arithmetic', () => {
  fc.assert(fc.property(arbDec, arbDec, (a, b) => {
    const [an, ad] = rat(a), [bn, bd] = rat(b)
    expect(ratEq(rat(decAdd(a, b)), [an * bd + bn * ad, ad * bd])).toBe(true)
    expect(ratEq(rat(decMul(a, b)), [an * bn, ad * bd])).toBe(true)
    const diff = an * bd - bn * ad
    if (diff >= 0n) expect(ratEq(rat(decSub(a, b)), [diff, ad * bd])).toBe(true)
    else expect(() => decSub(a, b)).toThrow(RangeError)
    expect(decCmp(a, b)).toBe(diff > 0n ? 1 : diff < 0n ? -1 : 0)
    expect(decEq(a, b)).toBe(diff === 0n)
    if (b.units > 0) {
      const q: [bigint, bigint] = [an * bd, ad * bn]
      const got = decDiv(a, b, 6)
      if (endsWithin(q, 6)) expect(got !== null && ratEq(rat(got), q)).toBe(true)
      else expect(got).toBeNull()
    }
    for (const k of [-3, -1, 0, 1, 2, 4]) {
      const want: [bigint, bigint] = k >= 0 ? [an * TEN ** BigInt(k), ad] : [an, ad * TEN ** BigInt(-k)]
      expect(ratEq(rat(decShift(a, k)), want)).toBe(true)
    }
    const n = decNorm(a)
    expect(ratEq(rat(n), [an, ad])).toBe(true)
    expect(n.places === 0 || n.units % 10 !== 0).toBe(true)
    const f = decToFrac(a)
    expect(ratEq([BigInt(f.whole * f.den + f.num), BigInt(f.den)], [an, ad])).toBe(true)
    expect(f.num < f.den || f.num === 0).toBe(true)
    expect(fracToDec(f, 6)).toEqual(n)
    expect(decText(a)).toBe(decText(n))
  }))
})

test.each([
  ['12.3', 1230, '$12.30'], ['0.05', 5, '$0.05'], ['1250', 125000, '$1,250.00'], ['1234567.8', 123456780, '$1,234,567.80'],
])('centsOf(%s) is %s and moneyLabel is %s (next to decLabel)', (s, cents, label) => {
  expect(centsOf(d(s))).toBe(cents)
  expect(moneyLabel(d(s))).toBe(label)
})
