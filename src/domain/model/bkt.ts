import { CONFIG } from './config'
import type { Format, Item, Response } from '../types'

const P_MIN = 0.001
const P_MAX = 0.999
const DAY_MS = 86400000

const clamp = (p: number): number => Math.min(P_MAX, Math.max(P_MIN, p))

export function guessFor(item: Item): number {
  return item.choices && item.choices.length > 0 ? Math.min(0.5, 1 / item.choices.length) : CONFIG.guessTyped
}

/** Standard BKT posterior P(known | observation). "I don't know" is an incorrect observation with slip=0, guess=0. */
export function updateP(p: number, r: Response): number {
  const slip = r.idk ? 0 : CONFIG.slip
  const guess = r.idk ? 0 : guessFor(r.item)
  const correct = r.idk ? false : r.correct
  const num = correct ? p * (1 - slip) : p * slip
  const den = correct ? num + (1 - p) * guess : num + (1 - p) * (1 - guess)
  return clamp(den === 0 ? p : num / den)
}

/**
 * formats = distinct formats of correct responses only, in first-seen order. misses = count of responses that were wrong
 * or "I don't know" (not decay-weighted). Computed from responses, never stored.
 */
export interface SkillEvidence { p: number; n: number; formats: Format[]; lastAt: number; misses: number }

export function foldEvidence(prior: number, responses: Response[], now: number): SkillEvidence {
  const sorted = [...responses].sort((a, b) => a.at - b.at)
  let p = clamp(prior)
  const formats: Format[] = []
  let lastAt = 0
  let misses = 0
  for (const r of sorted) {
    const d = Math.max(0, (now - r.at) / DAY_MS)
    const w = Math.pow(0.5, d / CONFIG.decayHalfLifeDays)
    p = clamp(p + w * (updateP(p, r) - p))
    if (r.correct && !r.idk && !formats.includes(r.item.format)) formats.push(r.item.format)
    if (r.idk || !r.correct) misses++
    if (r.at > lastAt) lastAt = r.at
  }
  return { p, n: sorted.length, formats, lastAt, misses }
}

export type SkillStatus = 'mastered' | 'notYet' | 'unsure' | 'assumed' | 'untested'

export function classify(e: SkillEvidence | undefined, assumed: boolean): SkillStatus {
  if (!e || e.n === 0) return assumed ? 'assumed' : 'untested'
  if (e.p >= CONFIG.masteredP && e.n >= CONFIG.masteredMinQ && e.formats.length >= CONFIG.masteredMinFormats) return 'mastered'
  // Stage 3 §9: one slip is never enough for "not yet", however little the right answers on 2–3-choice items count.
  if (e.p <= CONFIG.notYetP && e.n >= CONFIG.notYetMinQ && e.misses >= CONFIG.notYetMinMisses) return 'notYet'
  return 'unsure'
}
