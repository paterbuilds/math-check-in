import { describe, test, expect } from 'vitest'
import fc from 'fast-check'
import { CONFIG } from '../../src/domain/model/config'
import { foldEvidence, classify, updateP, guessFor } from '../../src/domain/model/bkt'
import type { Format, Item, Response } from '../../src/domain/types'

const NOW = Date.UTC(2026, 11, 8)
const DAY = 86400000

function item(format: Format, choices: number): Item {
  return {
    id: 'i', skillId: 's', format, prompt: 'p', speak: 'p',
    answer: choices ? { kind: 'choice', choiceId: 'c0' } : { kind: 'number', value: 1 },
    choices: choices ? Array.from({ length: choices }, (_, k) => ({ id: `c${k}`, label: `${k}` })) : undefined,
    seed: 1, templateId: 't',
  }
}
function resp(it: Item, correct: boolean, idk = false, at = NOW): Response {
  return { id: 'r', itemId: it.id, item: it, given: idk ? null : 'x', idk, correct: idk ? false : correct, ms: 1000, at, sessionId: 's', context: 'diagnostic' }
}
const mcResp = (correct: boolean, f: Format = 'symbolic', at = NOW) => resp(item(f, 4), correct, false, at)
const typedResp = (correct: boolean, f: Format = 'symbolic', at = NOW) => resp(item(f, 0), correct, false, at)
const idkResp = (at = NOW) => resp(item('symbolic', 4), false, true, at)

test('guessFor: typed vs choice', () => {
  expect(guessFor(item('symbolic', 0))).toBe(CONFIG.guessTyped)
  expect(guessFor(item('symbolic', 4))).toBe(0.25)
})

test('one lucky right answer on 4-choice MC is not mastery', () => {
  const e = foldEvidence(0.3, [mcResp(true, 'symbolic')], NOW)
  expect(classify(e, false)).toBe('unsure')
})

test('4 correct in one format is not mastery (needs 2 formats)', () => {
  const e = foldEvidence(0.3, Array(4).fill(typedResp(true, 'symbolic')), NOW)
  expect(e.p).toBeGreaterThanOrEqual(CONFIG.masteredP)
  expect(classify(e, false)).not.toBe('mastered')
})

test('4 correct typed across 2 formats is mastery', () => {
  const rs = [typedResp(true, 'symbolic'), typedResp(true, 'word'), typedResp(true, 'symbolic'), typedResp(true, 'word')]
  const e = foldEvidence(0.3, rs, NOW)
  expect(e.formats).toEqual(['symbolic', 'word'])
  expect(classify(e, false)).toBe('mastered')
})

test('3 correct across 2 formats is not yet mastery (needs 4 questions)', () => {
  const e = foldEvidence(0.3, [typedResp(true, 'symbolic'), typedResp(true, 'word'), typedResp(true, 'word')], NOW)
  expect(classify(e, false)).toBe('unsure')
})

test('3 IDK answers give notYet', () => {
  const e = foldEvidence(0.3, [idkResp(), idkResp(), idkResp()], NOW)
  expect(classify(e, false)).toBe('notYet')
})

test('IDK lowers p more than a wrong MC answer', () => {
  const pIdk = updateP(0.5, idkResp())
  const pWrongMc = updateP(0.5, mcResp(false))
  expect(pIdk).toBeLessThan(pWrongMc)
})

test('evidence 240 days old moves p less than evidence today', () => {
  const today = foldEvidence(0.3, [typedResp(true, 'symbolic', NOW)], NOW)
  const old = foldEvidence(0.3, [typedResp(true, 'symbolic', NOW - 240 * DAY)], NOW)
  expect(Math.abs(old.p - 0.3)).toBeLessThan(Math.abs(today.p - 0.3))
  expect(old.lastAt).toBe(NOW - 240 * DAY)
})

test('untested + assumed → assumed; untested → untested', () => {
  expect(classify(undefined, true)).toBe('assumed')
  expect(classify(undefined, false)).toBe('untested')
  expect(classify(foldEvidence(0.3, [], NOW), true)).toBe('assumed')
  expect(classify(foldEvidence(0.3, [], NOW), false)).toBe('untested')
})

test('p always stays within [0.001, 0.999]', () => {
  const arbResp = fc.record({
    correct: fc.boolean(), idk: fc.boolean(), typed: fc.boolean(), age: fc.integer({ min: 0, max: 1000 }),
  })
  fc.assert(
    fc.property(fc.double({ min: 0, max: 1, noNaN: true }), fc.array(arbResp, { maxLength: 30 }), (prior, rs) => {
      const responses = rs
        .map(x => resp(item('symbolic', x.typed ? 0 : 4), x.correct, x.idk, NOW - x.age * DAY))
      const e = foldEvidence(prior, responses, NOW)
      expect(e.p).toBeGreaterThanOrEqual(0.001)
      expect(e.p).toBeLessThanOrEqual(0.999)
      for (const r of responses) {
        const q = updateP(prior, r)
        expect(q).toBeGreaterThanOrEqual(0.001)
        expect(q).toBeLessThanOrEqual(0.999)
      }
    }),
  )
})

test('guessFor caps at 0.5 for degenerate 1-choice items', () => {
  expect(guessFor(item('symbolic', 1))).toBe(0.5)
  expect(guessFor(item('symbolic', 2))).toBe(0.5)
})

test('numeric posteriors', () => {
  expect(updateP(0.3, typedResp(true))).toBeCloseTo(0.9517, 3)
  expect(updateP(0.3, mcResp(true))).toBeCloseTo(0.6120, 3)
  expect(updateP(0.3, idkResp())).toBe(0.001)
})

test('formats counts correct responses only', () => {
  const idkWord = resp(item('word', 0), false, true)
  const e1 = foldEvidence(0.3, [idkWord, ...Array(3).fill(typedResp(true, 'symbolic'))], NOW)
  expect(e1.formats).toEqual(['symbolic'])
  expect(classify(e1, false)).not.toBe('mastered')
  const e2 = foldEvidence(0.3, [idkWord, ...Array(3).fill(typedResp(true, 'symbolic')), typedResp(true, 'word')], NOW)
  expect(classify(e2, false)).toBe('mastered')
})

test('IDK then 3 correct typed across 2 formats is mastered', () => {
  const rs = [idkResp(), typedResp(true, 'symbolic'), typedResp(true, 'word'), typedResp(true, 'word')]
  expect(classify(foldEvidence(0.3, rs, NOW), false)).toBe('mastered')
})

test('out-of-order input gives same result as sorted', () => {
  const rs = [
    typedResp(true, 'symbolic', NOW - 3 * DAY), idkResp(NOW - 2 * DAY),
    typedResp(true, 'word', NOW - 1 * DAY), typedResp(false, 'word', NOW),
  ]
  const a = foldEvidence(0.3, rs, NOW)
  const b = foldEvidence(0.3, [rs[3], rs[1], rs[0], rs[2]], NOW)
  expect(b).toEqual(a)
})

describe('"not yet" needs two misses (Stage 3 §9)', () => {
  const three = (correct: boolean) => resp(item('symbolic', 3), correct)
  const fromPattern = (pattern: string, choices = 3): Response[] =>
    [...pattern].map((c, i) => ({ ...resp(item('symbolic', choices), c === '+'), at: NOW - (pattern.length - i) * 1000 }))

  test('CONFIG.notYetMinMisses is 2', () => {
    expect(CONFIG.notYetMinMisses).toBe(2)
  })

  test.each(['-++', '+-+', '++-'])('one miss then two right on 3-choice items (%s) is not sure yet, not not yet', (pattern) => {
    const e = foldEvidence(0.3, fromPattern(pattern), NOW)
    expect(e.misses).toBe(1)
    expect(classify(e, false)).toBe('unsure')
  })

  test.each(['-++', '+-+', '++-'])('on 2-choice items, %s meets the old p and count test but is not sure yet (the case this fixes)', (pattern) => {
    const e = foldEvidence(0.3, fromPattern(pattern, 2), NOW)
    expect(e.p).toBeLessThanOrEqual(CONFIG.notYetP)
    expect(e.n).toBeGreaterThanOrEqual(CONFIG.notYetMinQ)
    expect(classify(e, false)).toBe('unsure')
  })

  test('three misses is not yet', () => {
    const e = foldEvidence(0.3, fromPattern('---'), NOW)
    expect(e.misses).toBe(3)
    expect(classify(e, false)).toBe('notYet')
  })

  test('IDK counts as a miss', () => {
    const one = foldEvidence(0.3, [idkResp(NOW - 3000), three(true), three(true)].map((r, i) => ({ ...r, at: NOW - 3000 + i })), NOW)
    expect(one.misses).toBe(1)
    const e = foldEvidence(0.3, [idkResp(NOW - 3000), { ...three(false), at: NOW - 2000 }, { ...three(true), at: NOW - 1000 }], NOW)
    expect(e.misses).toBe(2)
    expect(classify(e, false)).toBe('notYet')
  })

  test('misses counts wrong and IDK only', () => {
    expect(foldEvidence(0.3, [], NOW).misses).toBe(0)
    const rs = [typedResp(true), mcResp(false), idkResp(), typedResp(true, 'word'), typedResp(false)]
    expect(foldEvidence(0.3, rs.map((r, i) => ({ ...r, at: NOW - 5000 + i })), NOW).misses).toBe(3)
    // Not decay-weighted: a year-old miss still counts as one.
    expect(foldEvidence(0.3, [typedResp(false, 'symbolic', NOW - 365 * DAY)], NOW).misses).toBe(1)
  })

  test('classify needs all three: p, question count and misses', () => {
    const base = { p: 0.1, n: 3, formats: [], lastAt: NOW, misses: 2 }
    expect(classify(base, false)).toBe('notYet')
    expect(classify({ ...base, misses: 1 }, false)).toBe('unsure')
    expect(classify({ ...base, n: 2 }, false)).toBe('unsure')
    expect(classify({ ...base, p: 0.3 }, false)).toBe('unsure')
  })
})
