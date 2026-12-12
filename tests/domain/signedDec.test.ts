import { expect, test } from 'vitest'
import fc from 'fast-check'
import { sAdd, sCmp, sDiv, sdec, sEq, sLabel, sMoneyLabel, sMul, sNeg, sSub, sText } from '../../src/domain/signedDec'
import type { SDec } from '../../src/domain/signedDec'

test('−0.1 + −0.2 is exactly −0.3', () => expect(sAdd(sdec('-0.1'), sdec('-0.2'))).toEqual(sdec('-0.3')))
test('5 − (−3) is 8', () => expect(sSub(sdec('5'), sdec('-3'))).toEqual(sdec('8')))
test('−6 × 4 is −24', () => expect(sMul(sdec('-6'), sdec('4'))).toEqual(sdec('-24')))
test('−36 ÷ −9 is 4', () => expect(sDiv(sdec('-36'), sdec('-9'), 0)).toEqual(sdec('4')))
test('−1 ÷ 3 does not end; ÷ 0 throws', () => {
  expect(sDiv(sdec('-1'), sdec('3'), 3)).toBeNull()
  expect(() => sDiv(sdec('1'), sdec('0'), 3)).toThrow(RangeError)
})
test('zero is never negative', () => {
  expect(sNeg(sdec('0')).neg).toBe(false)
  expect(sdec('-0').neg).toBe(false)
  expect(sdec('−0.00')).toEqual(sdec('0'))
  expect(sAdd(sdec('-2.5'), sdec('2.5'))).toEqual({ neg: false, d: { units: 0, places: 0 } })
  expect(sMul(sdec('-3'), sdec('0')).neg).toBe(false)
  expect(sDiv(sdec('0'), sdec('-4'), 0)!.neg).toBe(false)
})
test('sdec reads a hyphen or a true minus, normalizes, and refuses junk', () => {
  expect(sdec('-42.50')).toEqual({ neg: true, d: { units: 425, places: 1 } })
  expect(sdec('−42.5')).toEqual(sdec('-42.5'))
  for (const bad of ['', '-', '+5', '--5', '5-', '1,250', 'abc']) expect(() => sdec(bad), bad).toThrow()
})
test('compare and equal', () => {
  expect(sCmp(sdec('-7'), sdec('-2'))).toBe(-1)
  expect(sCmp(sdec('-2'), sdec('-7'))).toBe(1)
  expect(sCmp(sdec('-0.5'), sdec('0.1'))).toBe(-1)
  expect(sCmp(sdec('3.50'), sdec('3.5'))).toBe(0)
  expect(sEq(sdec('-1.50'), sdec('-1.5'))).toBe(true)
  expect(sEq(sdec('-1.5'), sdec('1.5'))).toBe(false)
})
test('text, label and money label', () => {
  expect(sText(sdec('-1.25'))).toBe('-1.25')
  expect(sText(sdec('-1250.50'))).toBe('-1250.5')
  expect(sText(sdec('0'))).toBe('0')
  expect(sLabel(sdec('-1250.75'))).toBe('−1,250.75')
  expect(sLabel(sdec('8'))).toBe('8')
  expect(sMoneyLabel(sdec('-42.5'))).toBe('−$42.50')
  expect(sMoneyLabel(sdec('1250'))).toBe('$1,250.00')
})

/** A signed value as a rational n / den (den a power of ten). */
const rat = (s: SDec): [bigint, bigint] => [BigInt(s.d.units) * (s.neg ? -1n : 1n), 10n ** BigInt(s.d.places)]
const ratEq = ([n1, d1]: [bigint, bigint], [n2, d2]: [bigint, bigint]): boolean => n1 * d2 === n2 * d1
const arbS = fc.record({ units: fc.integer({ min: 0, max: 9_999_999 }), places: fc.integer({ min: 0, max: 6 }), neg: fc.boolean() })
  .map(({ units, places, neg }): SDec => ({ neg: neg && units !== 0, d: { units, places } }))

test('property: every op agrees with BigInt rational arithmetic', () => {
  fc.assert(fc.property(arbS, arbS, (a, b) => {
    const [an, ad] = rat(a)
    const [bn, bd] = rat(b)
    expect(ratEq(rat(sAdd(a, b)), [an * bd + bn * ad, ad * bd])).toBe(true)
    expect(ratEq(rat(sSub(a, b)), [an * bd - bn * ad, ad * bd])).toBe(true)
    expect(ratEq(rat(sMul(a, b)), [an * bn, ad * bd])).toBe(true)
    expect(sNeg(sNeg(a))).toEqual(a)
    expect(ratEq(rat(sNeg(a)), [-an, ad])).toBe(true)
    const diff = an * bd - bn * ad
    expect(sCmp(a, b)).toBe(diff < 0n ? -1 : diff > 0n ? 1 : 0)
    expect(sEq(a, b)).toBe(diff === 0n)
    for (const r of [sAdd(a, b), sSub(a, b), sMul(a, b), sNeg(a)]) if (r.d.units === 0) expect(r.neg).toBe(false)
    if (bn !== 0n) {
      const q = sDiv(a, b, 6)
      // a ÷ b = (an·bd) / (ad·bn); it ends within 6 places exactly when (an·bd·10^6) is a multiple of (ad·bn).
      const ends = (an * bd * 10n ** 6n) % (ad * bn) === 0n
      expect(q !== null).toBe(ends)
      if (q) expect(ratEq(rat(q), [an * bd, ad * bn])).toBe(true)
    }
  }))
})
