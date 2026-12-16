import { describe, expect, test } from 'vitest'
import { createRng } from '../../../src/domain/rng'
import { SKILLS } from '../../../src/domain/skillmap'
import { instantiate, templatesFor } from '../../../src/domain/items/generator'
import { registerAllTemplates } from '../../../src/domain/items'
import { cueBound, cueRates } from '../../helpers/cueBattery'
import { pictureCueRates } from '../../helpers/pictureCues'
import type { Item } from '../../../src/domain/types'

registerAllTemplates()

/**
 * The cue battery (rulings 4-T7, 4-T8, 4-T10, 4-T12) and the picture cue rules (design §12; the printed-value rule reads
 * side labels) over every Geometry choice template: all formats but spot-the-mistake, whose choices are its worked lines.
 */
const GEOMETRY = [...new Map(SKILLS.filter(s => s.strand === 'geometry')
  .flatMap(s => templatesFor(s.id)).filter(t => t.format !== 'spotMistake').map(t => [t.id, t])).values()]

/** A choice label's number of decimal places ("12.5" 1, "1,250" 0), or null when it is not a plain number. */
const labelPlaces = (label: string): number | null => (/^\d[\d,]*(\.\d+)?$/.test(label.trim()) ? (label.split('.')[1] ?? '').length : null)

/**
 * The answer-form rules (G8 fix round 1, Ruling G27): a test-wise student who looks only at how the choices are written.
 * - placesAsked: the choices written with the places the prompt asks ("Round to the nearest tenth": one place; "… whole
 *   number": none); with no rounding asked, the whole numbers.
 * - oddPlaces: the one choice whose number of places no other choice shares, while another number of places repeats.
 * Scored as cueBattery's rules: even guess within the set, or among all the choices when it is empty. Items with a label
 * that is not a plain number are left out.
 */
export function placesCueRates(items: Item[]): Record<string, number> {
  const sums = { placesAsked: 0, oddPlaces: 0 }
  let n = 0
  for (const it of items) {
    const keyId = (it.answer as { choiceId?: string }).choiceId
    const opts = (it.choices ?? []).map(c => ({ p: labelPlaces(c.label), key: c.id === keyId }))
    if (opts.length === 0 || opts.some(o => o.p === null)) continue
    n++
    const score = (set: typeof opts): number => {
      const s = set.length > 0 ? set : opts
      return s.some(o => o.key) ? 1 / s.length : 0
    }
    const asked = /nearest tenth/.test(it.prompt) ? 1 : /nearest hundredth/.test(it.prompt) ? 2 : 0
    sums.placesAsked += score(opts.filter(o => o.p === asked))
    const count = (p: number | null): number => opts.filter(o => o.p === p).length
    const odd = opts.filter(o => count(o.p) === 1)
    sums.oddPlaces += score(odd.length === 1 && opts.some(o => count(o.p) > 1) ? odd : [])
  }
  return n === 0 ? {} : { placesAsked: sums.placesAsked / n, oddPlaces: sums.oddPlaces / n }
}

describe('cue battery over every Geometry choice template', () => {
  test('there are Geometry choice templates', () => {
    expect(GEOMETRY.length).toBeGreaterThanOrEqual(10)
  })
  test('no single-rule guess, on the values, the picture or the answer form, beats chance + 15 points at n = 2, 3, 4 (1000 seeds, grouped by choice count)', () => {
    const bad: string[] = []
    for (const t of GEOMETRY) {
      for (const n of [2, 3, 4] as const) {
        const its = Array.from({ length: 1000 }, (_, i) => instantiate(t, createRng(i + 1), i + 1, n)).filter(i => i.choices)
        for (const size of [2, 3, 4]) {
          const group = its.filter(i => i.choices!.length === size)
          for (const [rule, v] of [...Object.entries(cueRates(group)), ...Object.entries(pictureCueRates(group)), ...Object.entries(placesCueRates(group))]) {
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
    // Ruling G27 amended (G8 fix round 1): a right triangle's honest wrongs are written unlike the key (whole sums and
    // squares beside a tenth key, tenth roots beside a whole one), so a mixed set is guessed by its form; written like the
    // key they fall on one side of it, so no fair set exists. Typed, each still gets its tag.
    'pythagorean.visual.longSide', 'pythagorean.visual.shortSide', 'pythagorean.symbolic.longSide', 'pythagorean.symbolic.shortSide',
    'pythagorean.story.longSide', 'pythagorean.story.shortSide',
  ]
  /**
   * User decision U5-3 (Ruling F11): since Ruling G30 these perimeter sets only ever had 2 fair choices, so asked at 3 or
   * 4 they are typed; asked at 2 they keep their choice items, so their share is measured at n = 2.
   */
  const TYPED_AT_3_AND_4 = ['perimeter.visual.rectangle', 'perimeter.story.fence', 'perimeter.story.baseboard', 'perimeter.story.trim']
  test('always-typed templates are exactly the list; every other template keeps a share of choice items', () => {
    const seen: string[] = []
    for (const t of GEOMETRY) {
      const share = (n: 2 | 4): number => Array.from({ length: 500 }, (_, i) => instantiate(t, createRng(i + 1), i + 1, n)).filter(i => i.choices).length / 500
      if (ALWAYS_TYPED.includes(t.id)) expect([t.id, share(4)]).toEqual([t.id, 0])
      else if (TYPED_AT_3_AND_4.includes(t.id)) expect([t.id, share(4), share(2) >= 0.1], `${t.id}: ${share(2)}`).toEqual([t.id, 0, true])
      else expect([t.id, share(4) >= 0.1], `${t.id}: ${share(4)}`).toEqual([t.id, true])
      seen.push(t.id)
    }
    expect([...ALWAYS_TYPED, ...TYPED_AT_3_AND_4].filter(id => !seen.includes(id))).toEqual([])
  }, 60_000)
})
