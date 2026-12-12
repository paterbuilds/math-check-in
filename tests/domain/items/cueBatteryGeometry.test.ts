import { describe, expect, test } from 'vitest'
import { createRng } from '../../../src/domain/rng'
import { SKILLS } from '../../../src/domain/skillmap'
import { instantiate, templatesFor } from '../../../src/domain/items/generator'
import { registerAllTemplates } from '../../../src/domain/items'
import { cueBound, cueRates } from '../../helpers/cueBattery'
import { pictureCueRates } from '../../helpers/pictureCues'

registerAllTemplates()

/**
 * The cue battery (rulings 4-T7, 4-T8, 4-T10, 4-T12) and the picture cue rules (design §12; the printed-value rule reads
 * side labels) over every Geometry choice template: all formats but spot-the-mistake, whose choices are its worked lines.
 */
const GEOMETRY = [...new Map(SKILLS.filter(s => s.strand === 'geometry')
  .flatMap(s => templatesFor(s.id)).filter(t => t.format !== 'spotMistake').map(t => [t.id, t])).values()]

describe('cue battery over every Geometry choice template', () => {
  test('there are Geometry choice templates', () => {
    expect(GEOMETRY.length).toBeGreaterThanOrEqual(10)
  })
  test('no single-rule guess, on the values or on the picture, beats chance + 15 points at n = 2, 3, 4 (1000 seeds, grouped by choice count)', () => {
    const bad: string[] = []
    for (const t of GEOMETRY) {
      for (const n of [2, 3, 4] as const) {
        const its = Array.from({ length: 1000 }, (_, i) => instantiate(t, createRng(i + 1), i + 1, n)).filter(i => i.choices)
        for (const size of [2, 3, 4]) {
          const group = its.filter(i => i.choices!.length === size)
          for (const [rule, v] of [...Object.entries(cueRates(group)), ...Object.entries(pictureCueRates(group))]) {
            if (v > cueBound(size) + 1e-9) bad.push(`${t.id} n=${n} (${size} choices, ${group.length} items): ${rule} ${(100 * v).toFixed(0)}%`)
          }
        }
      }
    }
    expect(bad).toEqual([])
  }, 300_000)
  /**
   * Templates that are always typed (their format kept). Every other template must keep a share of choice items, so a
   * template that goes fully typed by accident is caught here.
   */
  const ALWAYS_TYPED = [
    // Ruling G10: every honest slip in adding three sides is smaller than the sum (a side missed, a carry dropped), and
    // every honest slip on a missing side is larger than it, so the key would sit at one end of its choices: typed (as
    // 4-T7). A typed slip still gets its tag (geoWrongs).
    'perimeter.visual.triangle', 'perimeter.visual.missingSide', 'perimeter.story.missingSide',
  ]
  test('always-typed templates are exactly the list; every other template keeps a share of choice items', () => {
    const seen: string[] = []
    for (const t of GEOMETRY) {
      const share = Array.from({ length: 500 }, (_, i) => instantiate(t, createRng(i + 1), i + 1, 4)).filter(i => i.choices).length / 500
      if (ALWAYS_TYPED.includes(t.id)) expect([t.id, share]).toEqual([t.id, 0])
      else expect([t.id, share >= 0.1], `${t.id}: ${share}`).toEqual([t.id, true])
      seen.push(t.id)
    }
    expect(ALWAYS_TYPED.filter(id => !seen.includes(id))).toEqual([])
  }, 60_000)
})
