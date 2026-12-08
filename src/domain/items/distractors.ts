import type { Rng } from '../rng'
import type { Choice, ErrorType } from '../types'

export interface Wrong { value: number; error: ErrorType }

export function formatNumber(n: number): string {
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',')
}

export const choiceIdFor = (value: number): string => `v${value}`

/**
 * n choices: the correct value plus n-1 wrong ones. Wrongs equal to the correct value or to each other
 * are dropped; if too few remain, near-miss numbers tagged 'unknown' fill the rest. Order is shuffled.
 */
export function buildChoices(rng: Rng, correct: number, wrongs: Wrong[], n: 2 | 3 | 4, label: (v: number) => string = formatNumber): Choice[] {
  const used = new Set<number>([correct])
  const picked: Wrong[] = []
  for (const w of rng.shuffle(wrongs)) {
    if (used.has(w.value) || picked.length >= n - 1) continue
    used.add(w.value)
    picked.push(w)
  }
  for (let step = 1; picked.length < n - 1; step *= 10) {
    for (const v of [correct + step, correct - step]) {
      if (picked.length < n - 1 && v >= 0 && !used.has(v)) { used.add(v); picked.push({ value: v, error: 'unknown' }) }
    }
  }
  const all: Choice[] = [
    { id: choiceIdFor(correct), label: label(correct) },
    ...picked.map(w => ({ id: choiceIdFor(w.value), label: label(w.value), error: w.error })),
  ]
  return rng.shuffle(all)
}

/** Typical place-value slips for a whole number: a dropped zero, an extra zero, swapped neighbouring digits. */
export function placeValueWrongs(n: number): Wrong[] {
  const s = String(n)
  const out = new Set<number>()
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '0') out.add(Number(s.slice(0, i) + s.slice(i + 1)))
  }
  for (let i = 1; i <= s.length; i++) out.add(Number(s.slice(0, i) + '0' + s.slice(i)))
  for (let i = 0; i + 1 < s.length; i++) {
    if (s[i] === s[i + 1]) continue
    const t = s.slice(0, i) + s[i + 1] + s[i] + s.slice(i + 2)
    if (t[0] !== '0') out.add(Number(t))
  }
  out.delete(n)
  return [...out].map(value => ({ value, error: 'placeValue' as const }))
}
