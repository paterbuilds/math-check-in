import { describe, it, expect } from 'vitest'
import { gcd, lcm, sum } from '../../src/domain/math'

describe('shared math helpers', () => {
  it('gcd', () => {
    expect(gcd(12, 18)).toBe(6)
    expect(gcd(7, 0)).toBe(7)
  })
  it('lcm', () => { expect(lcm(4, 6)).toBe(12) })
  it('sum', () => {
    expect(sum([])).toBe(0)
    expect(sum([1, 2, 3])).toBe(6)
  })
})
