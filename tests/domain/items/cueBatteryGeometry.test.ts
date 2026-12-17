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
  /**
   * Ruling D15, ported from the Data battery (final review I2 item 2): every group judged (template × n × choices shown)
   * holds at least MIN_GROUP items, or its verdict is a coin flip. Seeds start at 1000 per template × n and grow in steps of
   * 1000 until every group shown has MIN_GROUP items, up to MAX_SEEDS (the Data cap); a group still smaller fails loudly.
   * GEOMETRY_FIGURES=1 prints each template's seeds, group sizes and worst rule.
   */
  const MIN_GROUP = 150, MAX_SEEDS = 40_000, STEP = 1000
  test('no single-rule guess, on the values, the picture or the answer form, beats chance + 15 points at n = 2, 3, 4 (≥ 150 items per group, grouped by choice count)', () => {
    const bad: string[] = [], small: string[] = [], sizes: string[] = []
    for (const t of GEOMETRY) {
      for (const n of [2, 3, 4] as const) {
        const its: Item[] = []
        let seeds = 0
        const groupSizes = (): number[] => [2, 3, 4].map(size => its.filter(i => i.choices!.length === size).length)
        do {
          for (let s = seeds + 1; s <= seeds + STEP; s++) { const it = instantiate(t, createRng(s), s, n); if (it.choices) its.push(it) }
          seeds += STEP
        } while (seeds < MAX_SEEDS && groupSizes().some(k => k > 0 && k < MIN_GROUP))
        sizes.push(`${t.id} n=${n}: ${seeds} seeds, groups 2/3/4 = ${groupSizes().join('/')}`)
        for (const size of [2, 3, 4]) {
          const group = its.filter(i => i.choices!.length === size)
          if (!group.length) continue
          if (group.length < MIN_GROUP) small.push(`${t.id} n=${n} (${size} choices): ${group.length} items in ${seeds} seeds`)
          const rates = { ...cueRates(group), ...pictureCueRates(group), ...placesCueRates(group) }
          const worst = Object.entries(rates).sort((x, y) => y[1] - x[1])[0]
          if (worst) sizes.push(`  ${size} choices: worst ${worst[0]} ${(100 * worst[1]).toFixed(1)}% (bound ${(100 * cueBound(size)).toFixed(1)}%)`)
          for (const [rule, v] of Object.entries(rates)) {
            if (v > cueBound(size) + 1e-9) bad.push(`${t.id} n=${n} (${size} choices, ${group.length} items): ${rule} ${(100 * v).toFixed(0)}%`)
          }
        }
      }
    }
    if ((globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.GEOMETRY_FIGURES) console.log(sizes.join('\n'))
    expect(small).toEqual([])
    expect(bad).toEqual([])
  }, 600_000)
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
