import { expect, test } from 'vitest'
import fc from 'fast-check'
import { addF, divF, fracText, fracValueEq, isSimplest, mulF, simplify, subF, toImproper, toMixed } from '../../src/domain/fractions'
import type { Frac } from '../../src/domain/types'

const f = (whole: number, num: number, den: number): Frac => ({ whole, num, den })

test('6/8 equals 3/4 and 1 2/4 equals 3/2', () => {
  expect(fracValueEq(f(0, 6, 8), f(0, 3, 4))).toBe(true)
  expect(fracValueEq(f(1, 2, 4), f(0, 3, 2))).toBe(true)
  expect(fracValueEq(f(0, 3, 4), f(0, 2, 3))).toBe(false)
})
test('toImproper and toMixed convert the shape, not the value', () => {
  expect(toImproper(f(1, 3, 4))).toEqual(f(0, 7, 4))
  expect(toMixed(f(0, 7, 4))).toEqual(f(1, 3, 4))
  expect(toMixed(f(0, 4, 4))).toEqual(f(1, 0, 4))
  expect(toMixed(f(0, 3, 4))).toEqual(f(0, 3, 4))
})
test('simplify keeps shape', () => {
  expect(simplify(f(0, 6, 8))).toEqual(f(0, 3, 4))
  expect(simplify(f(1, 2, 4))).toEqual(f(1, 1, 2))
  expect(simplify(f(0, 12, 8))).toEqual(f(0, 3, 2))
  expect(simplify(f(2, 0, 5))).toEqual(f(2, 0, 1))
})
test('isSimplest is lowest terms', () => {
  expect(isSimplest(f(0, 3, 4))).toBe(true)
  expect(isSimplest(f(0, 6, 8))).toBe(false)
  expect(isSimplest(f(1, 2, 4))).toBe(false)
  expect(isSimplest(f(2, 0, 1))).toBe(true)
  expect(isSimplest(f(0, 0, 5))).toBe(false)
})
test('addF(1/2, 1/3) = 5/6; subF(2 1/4, 3/4) = 1 1/2; mulF(2/3, 3/4) = 1/2; divF(6, 3/4) = 8', () => {
  expect(addF(f(0, 1, 2), f(0, 1, 3))).toEqual(f(0, 5, 6))
  expect(subF(f(2, 1, 4), f(0, 3, 4))).toEqual(f(1, 1, 2))
  expect(mulF(f(0, 2, 3), f(0, 3, 4))).toEqual(f(0, 1, 2))
  expect(divF(f(6, 0, 1), f(0, 3, 4))).toEqual(f(8, 0, 1))
  expect(addF(f(0, 3, 4), f(0, 3, 4))).toEqual(f(1, 1, 2))
})
test('fracText', () => {
  expect(fracText(f(0, 3, 4))).toBe('3/4')
  expect(fracText(f(1, 3, 4))).toBe('1 3/4')
  expect(fracText(f(2, 0, 1))).toBe('2')
  expect(fracText(f(0, 0, 1))).toBe('0')
})

const frac = fc.record({ whole: fc.integer({ min: 0, max: 5 }), num: fc.integer({ min: 0, max: 12 }), den: fc.integer({ min: 1, max: 12 }) })
const big = (x: Frac): [bigint, bigint] => [BigInt(x.whole * x.den + x.num), BigInt(x.den)]

test('arithmetic agrees with exact rationals over random fractions', () => {
  fc.assert(fc.property(frac, frac, (a, b) => {
    const [an, ad] = big(a)
    const [bn, bd] = big(b)
    const same = (r: Frac, n: bigint, d: bigint): boolean => { const [rn, rd] = big(r); return rn * d === n * rd }
    expect(same(addF(a, b), an * bd + bn * ad, ad * bd)).toBe(true)
    expect(same(mulF(a, b), an * bn, ad * bd)).toBe(true)
    if (an * bd >= bn * ad) expect(same(subF(a, b), an * bd - bn * ad, ad * bd)).toBe(true)
    if (bn > 0n) expect(same(divF(a, b), an * bd, ad * bn)).toBe(true)
    for (const r of [addF(a, b), mulF(a, b)]) {
      expect(isSimplest(r)).toBe(true)
      expect(r.num < r.den).toBe(true)
    }
  }))
})
test('simplify and shape conversion preserve value', () => {
  fc.assert(fc.property(frac, x => {
    expect(fracValueEq(simplify(x), x)).toBe(true)
    expect(fracValueEq(toImproper(x), x)).toBe(true)
    expect(fracValueEq(toMixed(x), x)).toBe(true)
    expect(isSimplest(simplify(x))).toBe(true)
  }))
})
