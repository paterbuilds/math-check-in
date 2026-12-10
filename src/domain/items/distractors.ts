import type { Rng } from '../rng'
import type { Choice, ErrorType, Op } from '../types'

export type { Op }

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

// ---------- whole-number operation distractors (also used to classify typed answers) ----------

/** Digits of n, ones first. */
export const digitsOf = (n: number): number[] => String(n).split('').reverse().map(Number)
const fromDigits = (d: number[]): number => Number([...d].reverse().join('') || '0')

/**
 * Regrouping slip. '+': each column's carry is dropped (47 + 38 -> 75). '×': every single-digit product
 * keeps only its ones digit. '-': see subtractSmallerFromLarger.
 */
export function noCarry(a: number, b: number, op: '+' | '-' | '×'): number {
  if (op === '-') return subtractSmallerFromLarger(a, b)
  const da = digitsOf(a), db = digitsOf(b)
  if (op === '+') {
    const len = Math.max(da.length, db.length)
    return fromDigits(Array.from({ length: len }, (_, i) => ((da[i] ?? 0) + (db[i] ?? 0)) % 10))
  }
  let total = 0
  db.forEach((y, j) => { total += fromDigits(da.map(x => (x * y) % 10)) * 10 ** j })
  return total
}

/** Multiplication where each partial product is added without shifting it to its place: 23 x 14 -> 23*4 + 23*1. */
export function shiftedPartial(a: number, b: number): number {
  return digitsOf(b).reduce((sum, y) => sum + a * y, 0)
}

/** One basic fact is off by one row: the lowest fact in the work is wrong by one (23 x 4 -> 23 x 5). Never the true answer (except 0 x 0). */
export function factSlip(a: number, b: number, op: Op): number {
  switch (op) {
    case '+': return a + b + 1
    case '-': return a - b - 1 >= 0 ? a - b - 1 : a - b + 1
    case '÷': return b === 0 ? 0 : Math.floor(a / b) + 1
    case '×': {
      if (a === 0) return b
      const da = digitsOf(a)
      const i = da.findIndex(x => x !== 0)
      return a * b + da[i] * 10 ** i
    }
  }
}

/** The answer to a different operation (adds when asked to multiply, multiplies when asked to add, and so on). */
export function wrongOp(a: number, b: number, op: Op = '+'): number {
  return op === '×' || op === '-' ? a + b : a * b
}

/** Subtraction that takes the smaller digit from the larger in every column (no borrowing). */
export function subtractSmallerFromLarger(a: number, b: number): number {
  const da = digitsOf(a), db = digitsOf(b)
  const len = Math.max(da.length, db.length)
  return fromDigits(Array.from({ length: len }, (_, i) => Math.abs((da[i] ?? 0) - (db[i] ?? 0))))
}

/**
 * Choice list for a spot-the-mistake item: every worked line is a choice, whatever the choice-count setting
 * (user decision 2026-12-09, supersedes Stage 2 Ruling R6), so no line is left as untappable plain text.
 */
export function lineChoices(total: number, bad: number): { id: string; label: string; error?: 'unknown' }[] {
  return Array.from({ length: total }, (_, k) => k + 1).map(i => ({ id: `line${i}`, label: `Line ${i}`, ...(i === bad ? {} : { error: 'unknown' as const }) }))
}
