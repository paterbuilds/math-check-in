import { describe, expect, test } from 'vitest'
import { createRng } from '../../../src/domain/rng'
import { SKILLS } from '../../../src/domain/skillmap'
import { instantiate, templatesFor } from '../../../src/domain/items/generator'
import type { ItemTemplate } from '../../../src/domain/items/generator'
import { registerAllTemplates } from '../../../src/domain/items'
import { NAMES } from '../../../src/domain/items/geometry/geoCommon'
import type { Item } from '../../../src/domain/types'

registerAllTemplates()

/**
 * Task G9 sample review (review-sample-questions skill): one property per class of problem found by reading real items,
 * so it cannot come back. Over every Geometry template at n = 2, 3, 4.
 */
const TEMPLATES: ItemTemplate[] = [...new Map(SKILLS.filter(s => s.strand === 'geometry')
  .flatMap(s => templatesFor(s.id)).map(t => [t.id, t])).values()]
const build = (t: ItemTemplate, seed: number, n: 2 | 3 | 4): Item => instantiate(t, createRng(seed), seed, n)
const ALL: Item[] = TEMPLATES.flatMap(t => [2, 3, 4].flatMap(n => Array.from({ length: 400 }, (_, i) => build(t, i + 1, n as 2 | 3 | 4))))
const where = (i: Item): string => `${i.templateId} seed ${i.seed}: ${i.prompt}`
const num = (label: string): number => Number(label.replace(/,/g, ''))
const placesOf = (label: string): number => (label.split('.')[1] ?? '').length
const CALCULATOR_OFF = new Set(SKILLS.filter(s => s.strand === 'geometry' && !s.calculator).map(s => s.id))
const nameIn = (prompt: string): string | undefined => NAMES.find(n => new RegExp(`(^|\\s)${n}\\s`).test(prompt))

describe('Geometry sample review (Task G9)', () => {
  test('there are calculator-off geometry skills (perimeter, area-rect, area-triangle)', () => {
    expect([...CALCULATOR_OFF].sort()).toEqual(['area-rect', 'area-triangle', 'perimeter'])
  })

  test('a rounded item’s choices are written with the places the prompt asks ("44.0" for the nearest tenth, never "44")', () => {
    const bad: string[] = []
    let seen = 0
    for (const i of ALL) {
      if (!i.choices || i.format === 'spotMistake') continue
      const asked = /nearest tenth/.test(i.prompt) ? 1 : /nearest whole number/.test(i.prompt) ? 0 : null
      if (asked === null) continue
      seen++
      for (const c of i.choices) if (placesOf(c.label) !== asked) bad.push(`${where(i)} → "${c.label}"`)
    }
    expect(seen).toBeGreaterThan(1000)
    expect(bad.slice(0, 5)).toEqual([])
  })

  test('a calculator-off item never shows a choice above 999 (design §7: whole numbers of at most 3 digits)', () => {
    const bad = ALL.filter(i => CALCULATOR_OFF.has(i.skillId) && i.format !== 'spotMistake' && i.choices?.some(c => num(c.label) > 999))
    expect(bad.slice(0, 5).map(i => `${where(i)} → ${i.choices!.map(c => c.label).join(' | ')}`)).toEqual([])
  })

  test('names vary from one seed to the next, as the teacher preview steps through them (no name on 3 of seeds 1–4)', () => {
    const named = TEMPLATES.filter(t => nameIn(build(t, 1, 3).prompt) !== undefined)
    expect(named.length).toBeGreaterThanOrEqual(6)
    for (const t of named) {
      const names = Array.from({ length: 4 }, (_, k) => nameIn(build(t, k + 1, 3).prompt))
      expect(Math.max(...names.map(n => names.filter(m => m === n).length)), `${t.id}: ${names.join(', ')}`).toBeLessThan(3)
      const counts = new Map<string, number>()
      for (let s = 1; s <= 2000; s++) { const n = nameIn(build(t, s, 3).prompt)!; counts.set(n, (counts.get(n) ?? 0) + 1) }
      for (const n of NAMES) expect((counts.get(n) ?? 0) / 2000, `${t.id} ${n}`).toBeGreaterThan(0.08)
    }
  })

  test('adult settings only: no day care play area (design §4 leaves out playground settings)', () => {
    expect(ALL.filter(i => /day care|play area|playground/.test(i.prompt)).map(where).slice(0, 3)).toEqual([])
  })

  test('a rectangle in fencing words is at most 4 times as long as it is wide (no parking area 41 feet by 6)', () => {
    const bad: string[] = []
    for (const i of ALL.filter(x => x.templateId === 'perimeter.story.fence' || x.templateId === 'perimeter.story.missingSide')) {
      const d = i.geoOperands!.dims
      const [l, w] = i.geoOperands!.ask === 'missingSide' ? [d.l, d.P / 2 - d.l] : [d.l, d.w]
      if (l !== undefined && w !== undefined && Math.max(l, w) > 4 * Math.min(l, w)) bad.push(where(i))
    }
    expect(bad.slice(0, 3)).toEqual([])
  })

  test('an L-shape outdoors is drawn "from above", not as a floor plan, and keeps a realistic size', () => {
    const bad: string[] = []
    for (const i of ALL.filter(x => x.templateId === 'area-composite.visual.lShape')) {
      const outdoor = /garden bed|deck|patio/.test(i.prompt)
      if (outdoor && /floor plan/.test(i.prompt)) bad.push(`wording: ${where(i)}`)
      const labels = (i.visual as { labels: Record<string, string> }).labels
      const across = Math.max(parseFloat(labels.e), parseFloat(labels.f))
      const metres = /square meters/.test(i.prompt)
      const most = metres ? 20 : /garden bed/.test(i.prompt) ? 20 : outdoor || /room/.test(i.prompt) ? 30 : 40
      if (across > most) bad.push(`size ${across}: ${where(i)}`)
      if (metres && !/office|store floor/.test(i.prompt)) bad.push(`metres outdoors or in a room: ${where(i)}`)
    }
    expect(bad.slice(0, 5)).toEqual([])
  })

  test('a building’s end wall is at least 6 feet tall below its roof (picture and words)', () => {
    const bad = ALL.filter(i => i.geoOperands?.figure === 'house' && i.geoOperands.dims.h < 6)
    expect(bad.slice(0, 3).map(where)).toEqual([])
  })

  test('circle spot-the-mistake: no 6–8 foot round tables, and the sprinkler’s worked numbers stay readable (≤ 12,000)', () => {
    const spots = ALL.filter(i => i.templateId === 'circle-area.spotMistake')
    expect(spots.filter(i => /round table/.test(i.prompt)).map(where).slice(0, 3)).toEqual([])
    const big = spots.filter(i => (i.visual as { lines: string[] }).lines.some(l => (l.match(/\d[\d,]*(?:\.\d+)?/g) ?? []).some(s => num(s) > 12_000)))
    expect(big.map(i => `${where(i)} ${(i.visual as { lines: string[] }).lines.join(' / ')}`).slice(0, 3)).toEqual([])
  })

  test('a solid is never named by its own figure ("this traffic cone is a cone")', () => {
    const bad = ALL.filter(i => /\b(cone|sphere|cylinder|pyramid|prism)\b[^.]*\bis an? \1\b/i.test(i.prompt))
    expect(bad.map(where).slice(0, 3)).toEqual([])
  })

  test('no template draws a half or quarter circle picture (Ruling G20: the quarter-with-diameter drawing is unused)', () => {
    expect(ALL.filter(i => i.visual?.kind === 'circle' && (i.visual as { part?: string }).part !== undefined).map(where).slice(0, 3)).toEqual([])
  })
})
