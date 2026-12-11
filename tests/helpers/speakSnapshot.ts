import { createRng } from '../../src/domain/rng'
import { SKILLS } from '../../src/domain/skillmap'
import { instantiate, templatesFor } from '../../src/domain/items/generator'
import { registerAllTemplates } from '../../src/domain/items'
import type { StrandId } from '../../src/domain/types'

/** The strands that existed before Stage 4. Stage 4 skills (and their templates) are never in the snapshot. */
export const STAGE3_STRANDS: StrandId[] = ['numberSense', 'wholeOps', 'fractions', 'measurement', 'decimals', 'ratiosPercent']

export const SPEAK_SEEDS = 200

/**
 * Every Stage 1–3 template's `speak` over SPEAK_SEEDS seeds, keyed "templateId:seed". Keyed by template id (not by
 * registration order), so Stage 4 templates registered later neither appear here nor shift any key.
 */
export function speakSnapshot(): Record<string, string> {
  registerAllTemplates()
  const out: Record<string, string> = {}
  for (const skill of SKILLS.filter(s => STAGE3_STRANDS.includes(s.strand))) {
    for (const t of templatesFor(skill.id)) {
      for (let seed = 1; seed <= SPEAK_SEEDS; seed++) {
        out[`${t.id}:${seed}`] = instantiate(t, createRng(seed), seed, 4).speak
      }
    }
  }
  return out
}
