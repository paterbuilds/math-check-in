import { createHash } from 'node:crypto'
import { createRng } from '../../src/domain/rng'
import { SKILLS } from '../../src/domain/skillmap'
import { instantiate, templatesFor } from '../../src/domain/items/generator'
import { registerAllTemplates } from '../../src/domain/items'
import type { StrandId } from '../../src/domain/types'

/** The strands that existed before Stage 4. Stage 4 skills (and their templates) are never in the snapshot. */
export const STAGE3_STRANDS: StrandId[] = ['numberSense', 'wholeOps', 'fractions', 'measurement', 'decimals', 'ratiosPercent']

/** The Stage 4 strands, snapshotted separately (speak-stage4.hashes.json, from master 108ee9b). */
export const STAGE4_STRANDS: StrandId[] = ['negatives', 'exponents']

export const SPEAK_SEEDS = 200

/** SHA-256 hex of a template's speak strings for seeds 1..SPEAK_SEEDS, in seed order, joined by "\n". */
export const hashSpeaks = (speaks: string[]): string => createHash('sha256').update(speaks.join('\n')).digest('hex')

/**
 * Every Stage 1–3 template's `speak` over SPEAK_SEEDS seeds, hashed per template and keyed by template id (not by
 * registration order), so Stage 4 templates registered later neither appear here nor shift any key.
 */
export function speakHashes(strands: StrandId[] = STAGE3_STRANDS): Record<string, string> {
  registerAllTemplates()
  const out: Record<string, string> = {}
  for (const skill of SKILLS.filter(s => strands.includes(s.strand))) {
    for (const t of templatesFor(skill.id)) {
      const speaks: string[] = []
      for (let seed = 1; seed <= SPEAK_SEEDS; seed++) speaks.push(instantiate(t, createRng(seed), seed, 4).speak)
      out[t.id] = hashSpeaks(speaks)
    }
  }
  return out
}
