import { describe, expect, test } from 'vitest'
import { createRng } from '../../../src/domain/rng'
import { fairPick, keyScores, minimaxMix } from '../../../src/domain/items/fairChoices'

describe('fairChoices (Ruling T7 sweep)', () => {
  test('minimaxMix: matching pennies is worth 1/2, evenly mixed', () => {
    const { value, p } = minimaxMix([[1, 0], [0, 1]])
    expect(value).toBeCloseTo(0.5)
    expect(p[0]).toBeCloseTo(0.5)
  })
  test('minimaxMix: a dominated column gets no weight', () => {
    const { value, p } = minimaxMix([[1, 0, 1], [0, 1, 1]])
    expect(value).toBeCloseTo(0.5)
    expect(p[2]).toBeCloseTo(0)
  })
  test('keyScores: the key alone in a rule scores 1, in a group of two 1/2, outside it 0', () => {
    const s = keyScores([{ v: -5 }, { v: 5 }, { v: 11 }])
    expect(s.get('rank 1')).toBe(1)
    expect(s.get('negative')).toBe(1)
    expect(s.get('pair')).toBe(0.5)
    expect(s.get('rank 3')).toBe(0)
  })
  test('fairPick: a key below every wrong cannot be fair (null: typed)', () => {
    const pool = [10, 20, 30].map(v => ({ opt: { v }, tagged: true, wrong: v }))
    expect(fairPick(createRng(1), { v: 5 }, pool, 3)).toBeNull()
  })
  test('fairPick: wrongs on both sides give a fair set, every rank used across seeds', () => {
    const pool = [3, 14, 25, 41].map(v => ({ opt: { v }, tagged: true, wrong: v }))
    const ranks = new Set<number>()
    for (let seed = 1; seed <= 200; seed++) {
      const got = fairPick(createRng(seed), { v: 21 }, pool, 3)!
      expect(got).toHaveLength(2)
      ranks.add(got.filter(v => v < 21).length)
    }
    expect([...ranks].sort()).toEqual([0, 1, 2])
  })
  test('fairPick: every set shown holds a tagged wrong', () => {
    const pool = [{ opt: { v: 3 }, tagged: false, wrong: 3 }, { opt: { v: 40 }, tagged: true, wrong: 40 }, { opt: { v: 60 }, tagged: false, wrong: 60 }]
    for (let seed = 1; seed <= 50; seed++) {
      const got = fairPick(createRng(seed), { v: 21 }, pool, 2)
      if (got) expect(got).toContain(40)
    }
  })
})
