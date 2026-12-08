import fc from 'fast-check'
import { createRng } from '../../src/domain/rng'

test('same seed gives same sequence', () => {
  const a = createRng(42), b = createRng(42)
  expect([a.next(), a.next(), a.int(1, 9)]).toEqual([b.next(), b.next(), b.int(1, 9)])
})
test('int stays in inclusive range', () => fc.assert(fc.property(fc.integer(), s => {
  const r = createRng(s); const v = r.int(3, 7); return v >= 3 && v <= 7 && Number.isInteger(v)
})))
test('next is in [0,1)', () => fc.assert(fc.property(fc.integer(), s => {
  const v = createRng(s).next(); return v >= 0 && v < 1
})))
test('shuffle is a deterministic permutation and does not mutate', () => {
  const xs = [1, 2, 3, 4, 5, 6]
  const s = createRng(7).shuffle(xs)
  expect(xs).toEqual([1, 2, 3, 4, 5, 6])
  expect([...s].sort()).toEqual(xs)
  expect(createRng(7).shuffle(xs)).toEqual(s)
})
test('pick returns a member', () => {
  expect(['a', 'b', 'c']).toContain(createRng(3).pick(['a', 'b', 'c']))
})
