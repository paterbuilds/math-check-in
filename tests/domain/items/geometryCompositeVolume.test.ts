import { describe, expect, test } from 'vitest'
import { isCorrect, parseDecimal } from '../../../src/domain/answers'
import { classifyError } from '../../../src/domain/errors/classify'
import { createRng } from '../../../src/domain/rng'
import { SKILLS } from '../../../src/domain/skillmap'
import { GEOMETRY_ENTRIES, GEOMETRY_SKILLS } from '../../../src/domain/skillmap/geometry'
import { instantiate, templatesFor } from '../../../src/domain/items/generator'
import type { ItemTemplate } from '../../../src/domain/items/generator'
import { registerAllTemplates } from '../../../src/domain/items'
import { speakPrompt } from '../../../src/domain/items/exponentCommon'
import { geoKey, geoWrongs } from '../../../src/domain/items/geometry/geoCommon'
import { drawnToScale } from '../../../src/domain/items/geometry/scale'
import { SHAPE2D_LABEL_KEYS } from '../../../src/domain/types'
import type { GeometryVisual, Item } from '../../../src/domain/types'
import { printedNumbers } from '../../helpers/pictureCues'
import { expectSpeakClean } from '../../helpers/speakClean'

registerAllTemplates()

/** Stage 5 Task G5: area-composite and volume-box (design §7.2, §8.4, §10, §12). Calculator on. */
const G5 = ['area-composite', 'volume-box']
const TEMPLATES: ItemTemplate[] = G5.flatMap(id => templatesFor(id))
const build = (t: ItemTemplate, seed: number, n: 2 | 3 | 4): Item => instantiate(t, createRng(seed), seed, n)
/** 500 seeds × n = 2, 3, 4 of every template. */
const ALL: Item[] = TEMPLATES.flatMap(t => [2, 3, 4].flatMap(n => Array.from({ length: 500 }, (_, i) => build(t, i + 1, n as 2 | 3 | 4))))
const where = (i: Item): string => `${i.templateId} seed ${i.seed}: ${i.prompt}`
const num = (label: string): number => Number(label.replace(/,/g, ''))
const keyValue = (i: Item): number => {
  const a = i.answer
  if (a.kind === 'number') return a.value
  if (a.kind === 'decimal') return Number(String(a.units).padStart(a.places + 1, '0').replace(new RegExp(`(\\d{${a.places}})$`), a.places ? '.$1' : '$1'))
  if (a.kind !== 'choice') throw new Error(`${where(i)}: answer kind ${a.kind}`)
  return num(i.choices!.find(c => c.id === a.choiceId)!.label)
}
const isSpot = (i: Item): boolean => i.format === 'spotMistake'
/** Places in a number's shortest decimal form. */
const placesOf = (n: number): number => (String(n).split('.')[1] ?? '').length
/** The typed answer kind of each template (fixed per template: the pad never says "this one is whole"). */
const typedKind = new Map<string, string>()
for (const i of ALL) if (i.answer.kind !== 'choice') typedKind.set(i.templateId, typedKind.get(i.templateId) ?? i.answer.kind)
/** The item as its template types it, with the same key. */
const asTyped = (i: Item): Item => {
  const v = keyValue(i)
  const d = parseDecimal(String(v))!
  return { ...i, choices: undefined, answer: typedKind.get(i.templateId) === 'number' ? { kind: 'number', value: v } : { kind: 'decimal', units: d.units, places: d.places } }
}
const UNIT = /\b(feet|inches|yards|meters)\b/

describe('G5 skill rows (design §7.2)', () => {
  test('area-composite and volume-box as in the design table; calculator on; formula sheet on', () => {
    const rows = GEOMETRY_SKILLS.filter(s => G5.includes(s.id)).map(({ id, strand, prereqs, formats, calculator, formulaSheet }) => ({ id, strand, prereqs, formats, calculator, formulaSheet }))
    expect(rows).toEqual([
      { id: 'area-composite', strand: 'geometry', prereqs: ['area-triangle'], formats: ['visual', 'word', 'spotMistake'], calculator: true, formulaSheet: true },
      { id: 'volume-box', strand: 'geometry', prereqs: ['area-rect'], formats: ['visual', 'symbolic', 'word'], calculator: true, formulaSheet: true },
    ])
    for (const s of GEOMETRY_SKILLS) expect(SKILLS).toContain(s)
  })
  test('area-composite and volume-box are not entries (reached by moving up)', () => {
    expect(GEOMETRY_ENTRIES).not.toContain('area-composite')
    expect(GEOMETRY_ENTRIES).not.toContain('volume-box')
  })
  test('every format of each skill has a template, and every template is in one of its skill’s formats', () => {
    for (const id of G5) {
      const skill = SKILLS.find(s => s.id === id)!
      expect([id, [...new Set(templatesFor(id).map(t => t.format))].sort()]).toEqual([id, [...skill.formats].sort()])
    }
  })
})

describe('G5 answer keys (≥ 500 seeds × n = 2–4)', () => {
  test('solve() matches the marked answer, which is graded correct', () => {
    for (const i of ALL) {
      const t = TEMPLATES.find(x => x.id === i.templateId)!
      const s = t.solve(i)
      expect(isCorrect(i, s), where(i)).toBe(true)
      if (i.answer.kind === 'choice') expect(s, where(i)).toBe(i.answer.choiceId)
    }
  })
  test('the key is geoKey of geoOperands, worked out exactly', () => {
    for (const i of ALL.filter(x => !isSpot(x))) {
      expect(i.geoOperands, where(i)).toBeDefined()
      expect(keyValue(i), where(i)).toBe(geoKey(i.geoOperands!))
    }
  })
  test('choice items: labels distinct, every wrong choice tagged, never the key, and typed it classifies to its own tag', () => {
    let n = 0
    for (const i of ALL.filter(x => x.choices && !isSpot(x))) {
      const key = keyValue(i)
      const labels = i.choices!.map(c => c.label)
      expect(new Set(labels.map(num)).size, where(i)).toBe(labels.length)
      const typed = asTyped(i)
      for (const c of i.choices!) {
        if (c.id === (i.answer as { choiceId: string }).choiceId) { expect(c.error, where(i)).toBeUndefined(); continue }
        expect(c.error, `${where(i)} ${c.label}`).toBeDefined()
        expect(c.error, `${where(i)} ${c.label}`).not.toBe('unknown')
        expect(num(c.label), where(i)).not.toBe(key)
        expect(classifyError(typed, c.label), `${where(i)} ${c.label}`).toBe(c.error)
        n++
      }
    }
    expect(n).toBeGreaterThan(3000)
  })
  test('every tagged wrong, typed, classifies to its tag (typed items too)', () => {
    for (const i of ALL.filter(x => !isSpot(x) && x.answer.kind !== 'choice')) {
      for (const w of geoWrongs(i.geoOperands!, i.visual !== undefined)) expect(classifyError(i, String(w.value)), `${where(i)} typed ${w.value}`).toBe(w.error)
    }
  })
  test('prompts ≤ 40 words, sentence case, no exclamation marks; read-aloud speaks words, not symbols', () => {
    for (const i of ALL) {
      expect(i.prompt.split(/\s+/).length, where(i)).toBeLessThanOrEqual(40)
      expect(i.prompt, where(i)).toMatch(/^[A-Z]/)
      expect(i.prompt, where(i)).not.toMatch(/!/)
      expectSpeakClean(i.speak)
      expect(i.speak, where(i)).not.toMatch(/[²³π√½]/)
      expect(i.speak, where(i)).not.toMatch(/\d/)
    }
  })
  test('typed items occur in every non-spot template, and each template types one answer kind', () => {
    for (const t of TEMPLATES.filter(x => x.format !== 'spotMistake')) {
      const kinds = new Set(ALL.filter(i => i.templateId === t.id && i.answer.kind !== 'choice').map(i => i.answer.kind))
      expect([t.id, kinds.size]).toEqual([t.id, 1])
    }
  })
})

describe('G5 ranges (design §7.2: calculator on, at most 1 decimal place in given lengths; §8.4 exact answers)', () => {
  test('every given length has at most one decimal place; keys are exact with at most 3 places (the pad’s limit)', () => {
    for (const i of ALL.filter(x => !isSpot(x))) {
      for (const [k, v] of Object.entries(i.geoOperands!.dims)) if (k !== 'missing') expect([where(i), k, v > 0 && placesOf(v) <= 1]).toEqual([where(i), k, true])
      const key = keyValue(i)
      expect(key > 0 && placesOf(key) <= 3, where(i)).toBe(true)
      expect(i.geoOperands!.dims.roundPlaces, where(i)).toBeUndefined()
    }
  })
  test('one-place decimals occur in both skills, and some keys have places', () => {
    for (const id of G5) {
      const its = ALL.filter(i => i.skillId === id && !isSpot(i))
      expect([id, its.some(i => Object.values(i.geoOperands!.dims).some(v => placesOf(v) === 1))]).toEqual([id, true])
      expect([id, its.some(i => placesOf(keyValue(i)) > 0)]).toEqual([id, true])
    }
  })
  test('a template whose lengths can have places types on the decimal pad, always (never told "this one is whole")', () => {
    for (const t of TEMPLATES.filter(x => x.format !== 'spotMistake')) {
      const its = ALL.filter(i => i.templateId === t.id)
      const decimals = its.some(i => Object.values(i.geoOperands!.dims).some(v => placesOf(v) > 0) || placesOf(keyValue(i)) > 0)
      if (decimals) expect([t.id, typedKind.get(t.id)]).toEqual([t.id, 'decimal'])
    }
  })
  test('the key is worked out exactly, not in floating point (12.5 × 4.1 × 3.3 = 169.125)', () => {
    expect(geoKey({ figure: 'box', ask: 'volume', dims: { l: 12.5, w: 4.1, h: 3.3 } })).toBe(169.125)
    expect(geoKey({ figure: 'house', ask: 'area', dims: { w: 12.5, h: 7, r: 4.5 } })).toBe(115.625)
    expect(geoKey({ figure: 'yard', ask: 'area', dims: { l: 40.5, w: 22.3, a: 12, b: 9.5 } })).toBe(789.15)
  })
})

describe('G5 L-shapes', () => {
  const lShapes = ALL.filter(i => i.visual?.kind === 'shape2d' && i.visual.shape === 'lShape')
  test('every side is labelled but one of a–d, which is worked out from two others (e = a + c, f = b + d)', () => {
    expect(lShapes.length).toBeGreaterThan(1000)
    const missing = new Set<string>()
    for (const i of lShapes) {
      const v = i.visual as Extract<GeometryVisual, { kind: 'shape2d' }>
      const d = i.geoOperands!.dims
      const shown = Object.keys(v.labels).sort()
      expect(shown.length, where(i)).toBe(5)
      const gone = ['a', 'b', 'c', 'd'].find(k => !shown.includes(k))!
      expect(gone, where(i)).toBeDefined()
      missing.add(gone)
      const lab = (k: string): number => parseFloat((v.labels as Record<string, string>)[k])
      for (const k of shown) if (k !== 'e' && k !== 'f') expect([where(i), k, lab(k)]).toEqual([where(i), k, d[k]])
      expect(lab('e'), where(i)).toBeCloseTo(d.a + d.c, 9)
      expect(lab('f'), where(i)).toBeCloseTo(d.b + d.d, 9)
    }
    expect([...missing].sort()).toEqual(['a', 'b', 'c', 'd'])
  })
  test('the key is a × f + c × d; the full side used for the missing one is misread', () => {
    for (const i of lShapes) {
      const d = i.geoOperands!.dims
      expect(keyValue(i), where(i)).toBeCloseTo(d.a * (d.b + d.d) + d.c * d.d, 6)
      const e = d.a + d.c, f = d.b + d.d
      const gone = ['a', 'b', 'c', 'd'][d.missing]
      // The split that needs the missing side, with the whole side beside it in its place.
      const used = gone === 'a' ? e * f + d.c * d.d : gone === 'd' ? d.a * d.b + e * f : d.a * f + e * d.d
      const w = geoWrongs(i.geoOperands!, true).find(x => Math.abs(x.value - used) < 1e-6)
      expect(w?.error, where(i)).toBe('misread')
    }
  })
})

describe('G5 other composite shapes', () => {
  test('yard minus patio: a rectangleWithHole picture or words; the key is the yard less the patio', () => {
    const yards = ALL.filter(i => i.geoOperands?.figure === 'yard')
    expect(yards.some(i => i.visual?.kind === 'shape2d' && i.visual.shape === 'rectangleWithHole')).toBe(true)
    expect(yards.some(i => i.visual === undefined && /patio/.test(i.prompt))).toBe(true)
    for (const i of yards) {
      const d = i.geoOperands!.dims
      expect(keyValue(i), where(i)).toBeCloseTo(d.l * d.w - d.a * d.b, 6)
      expect(d.a < d.l && d.b < d.w, where(i)).toBe(true)
      const ws = geoWrongs(i.geoOperands!, i.visual !== undefined)
      expect(ws.find(x => Math.abs(x.value - (d.l * d.w + d.a * d.b)) < 1e-6)?.error, where(i)).toBe('concept')
    }
  })
  test('Ruling G13: at 3 or 4 choices a yard item shows at least 3 choices or is typed; the patio is at most 40% of the yard', () => {
    const yards = ALL.filter(i => i.geoOperands?.figure === 'yard')
    for (const i of yards) {
      const d = i.geoOperands!.dims
      expect(d.a * d.b <= 0.4 * d.l * d.w, where(i)).toBe(true)
    }
    for (const t of templatesFor('area-composite').filter(x => /yard/.test(x.id))) {
      for (const n of [3, 4] as const) {
        for (let s = 1; s <= 1000; s++) {
          const i = build(t, s, n)
          if (i.choices) expect(i.choices.length, where(i)).toBeGreaterThanOrEqual(3)
        }
      }
    }
  })
  test('the house shape: ½ × w × roof height on top of the wall; the ½ dropped is formula', () => {
    const houses = ALL.filter(i => i.geoOperands?.figure === 'house')
    expect(houses.some(i => i.visual?.kind === 'shape2d' && i.visual.shape === 'houseShape')).toBe(true)
    for (const i of houses) {
      const d = i.geoOperands!.dims
      expect(keyValue(i), where(i)).toBeCloseTo(d.w * d.h + (d.w * d.r) / 2, 6)
      const w = geoWrongs(i.geoOperands!, i.visual !== undefined).find(x => Math.abs(x.value - (d.w * d.h + d.w * d.r)) < 1e-6)
      expect(w?.error, where(i)).toBe('formula')
      if (i.visual) expect(Object.keys((i.visual as { labels: object }).labels).sort(), where(i)).toEqual(['height', 'slant', 'width'])
    }
  })
  test('a rectangle with a triangle at each end (a trapezoid as a rectangle plus triangles) in words', () => {
    const its = ALL.filter(i => i.geoOperands?.figure === 'rectTris')
    expect(its.length).toBeGreaterThan(100)
    for (const i of its) {
      const d = i.geoOperands!.dims
      expect(keyValue(i), where(i)).toBeCloseTo(d.w * d.h + d.t * d.h, 6)
      expect(i.prompt, where(i)).toMatch(/triangle/)
      // Final review I2 item 5: the triangle's sides are named by where they lie, so the shape can be pictured — it runs
      // the rectangle's full end (h) and reaches t out from it (numbers in the order w, h, t, h, as the classifier reads).
      const fmt = (n: number): string => n.toLocaleString('en-US')
      expect(i.prompt, where(i)).toContain(`Each one reaches ${fmt(d.t)} feet out and runs ${fmt(d.h)} feet along the end.`)
    }
  })
})

describe('G5 volume', () => {
  const cubes = ALL.filter(i => i.skillId === 'volume-box' && i.visual?.kind === 'unitGrid')
  test('visual items count unit cubes on a unitGrid with layers; the key is cols × rows × layers', () => {
    expect(cubes.length).toBeGreaterThan(500)
    for (const i of cubes) {
      const v = i.visual as Extract<GeometryVisual, { kind: 'unitGrid' }>
      expect(v.layers, where(i)).toBeGreaterThanOrEqual(2)
      expect(v.cols <= 24 && v.rows <= 21 && v.cols >= 2 && v.rows >= 2, where(i)).toBe(true)
      expect(keyValue(i), where(i)).toBe(v.cols * v.rows * v.layers!)
      expect(i.prompt, where(i)).toMatch(/cubic/)
    }
  })
  test('boxes: the key is l × w × h; the area of the base given for the volume is formula', () => {
    const boxes = ALL.filter(i => i.geoOperands?.figure === 'box')
    expect(boxes.some(i => i.visual?.kind === 'solid')).toBe(true)
    expect(boxes.some(i => i.format === 'symbolic')).toBe(true)
    expect(boxes.some(i => i.format === 'word')).toBe(true)
    for (const i of boxes) {
      const d = i.geoOperands!.dims
      expect(keyValue(i), where(i)).toBeCloseTo(d.l * d.w * d.h, 6)
      const w = geoWrongs(i.geoOperands!, i.visual !== undefined).find(x => Math.abs(x.value - d.l * d.w) < 1e-6)
      expect(w?.error, where(i)).toBe('formula')
      expect(i.prompt, where(i)).toMatch(/cubic (feet|inches|yards|meters)/)
    }
  })
  test('word problems use the design’s contexts (a moving box, a fish tank, a storage unit, a planter …)', () => {
    const words = ALL.filter(i => i.skillId === 'volume-box' && i.format === 'word').map(i => i.prompt).join(' ')
    for (const thing of ['moving box', 'fish tank', 'storage unit', 'planter']) expect(words).toContain(thing)
  })
})

describe('G5 pictures and wording', () => {
  const visual = ALL.filter(i => i.format === 'visual')
  test('shapes use their own label keys; notToScale exactly when !drawnToScale (Ruling G4)', () => {
    let toScale = 0
    for (const i of visual) {
      const v = i.visual as GeometryVisual
      expect(['shape2d', 'unitGrid', 'solid'], where(i)).toContain(v.kind)
      if (v.kind === 'shape2d') for (const k of Object.keys(v.labels)) expect(SHAPE2D_LABEL_KEYS[v.shape], where(i)).toContain(k)
      if (v.kind === 'shape2d' || v.kind === 'solid') {
        expect(v.notToScale === true, where(i)).toBe(!drawnToScale(v))
        if (!v.notToScale) toScale++
      }
    }
    expect(toScale).toBeGreaterThan(1500)
  })
  test('most L-shapes, houses, yards and boxes are drawn to scale', () => {
    for (const shape of ['lShape', 'houseShape', 'rectangleWithHole', 'box']) {
      const its = visual.filter(i => (i.visual as { shape?: string; solid?: string }).shape === shape || (i.visual as { solid?: string }).solid === shape)
      expect([shape, its.length > 0 && its.filter(i => !(i.visual as { notToScale?: true }).notToScale).length / its.length >= 0.6]).toEqual([shape, true])
    }
  })
  test('read-aloud never says a number printed on the picture; pictures print lengths with one place at most', () => {
    for (const i of visual) {
      const shown = printedNumbers(i.visual!)
      for (const n of (i.prompt.match(/\d[\d,]*(\.\d+)?/g) ?? []).map(num)) expect(shown, where(i)).not.toContain(n)
      expect(i.speak, where(i)).toBe(speakPrompt(i.prompt))
      const labels = i.visual!.kind === 'shape2d' || i.visual!.kind === 'solid' ? Object.values(i.visual!.labels) : []
      for (const s of labels) expect(s, where(i)).toMatch(/^\d+(\.\d)? (ft|in|yd|m)$/)
    }
  })
  test('every item names its unit; area items ask in square units, volume items in cubic units', () => {
    for (const i of ALL) {
      expect(i.prompt, where(i)).toMatch(UNIT)
      if (isSpot(i)) continue
      if (i.skillId === 'area-composite') expect(i.prompt, where(i)).toMatch(/square (feet|inches|yards|meters)/)
      else expect(i.prompt, where(i)).toMatch(/cubic (feet|inches|yards|meters)/)
    }
  })
  test('word problems use adult contexts and never say "you"', () => {
    for (const i of ALL.filter(x => x.format === 'word')) expect(i.prompt, where(i)).not.toMatch(/\byou\b|candy|toy|game/i)
  })
  test('misread needs a picture: no item without one carries a misread choice or classifies a typed wrong misread', () => {
    const unpictured = ALL.filter(i => i.visual === undefined)
    expect(unpictured.length).toBeGreaterThan(3000)
    for (const i of unpictured) {
      for (const c of i.choices ?? []) expect(c.error, `${where(i)} ${c.label}`).not.toBe('misread')
      const t = asTyped(i)
      for (const w of geoWrongs(i.geoOperands!, true)) expect(classifyError(t, String(w.value)), `${where(i)} typed ${w.value}`).not.toBe('misread')
    }
  })
})

describe('G5 spot-the-mistake', () => {
  test('each line is the mistake in some items; the prompt names the unit; every line is a choice', () => {
    const t = templatesFor('area-composite').find(x => x.format === 'spotMistake')!
    const its = ALL.filter(i => i.templateId === t.id)
    const lines = (i: Item): string[] => (i.visual as { lines: string[] }).lines
    expect([...new Set(its.map(i => (i.answer as { choiceId: string }).choiceId))].sort()).toEqual(['line1', 'line2', 'line3'])
    for (const i of its) {
      expect(lines(i), where(i)).toHaveLength(3)
      expect(i.choices!.length, where(i)).toBe(3)
      expect(new Set(lines(i)).size, where(i)).toBe(3)
    }
    expect(its.some(i => /patio/.test(i.prompt))).toBe(true)
    expect(its.some(i => /triangle/.test(i.prompt))).toBe(true)
  })
})

describe('drawnToScale: an L-shape with one side left for the student to work out', () => {
  const L = (labels: Record<string, string>): GeometryVisual => ({ kind: 'shape2d', shape: 'lShape', labels })
  test('a side worked out from the whole side and the other piece keeps the shape to scale', () => {
    // e 24, f 20: a 12 / c 12 (0.5 across), b 9 / d 11 (0.45 down), e / f 1.2.
    const all = { a: '12 ft', b: '9 ft', c: '12 ft', d: '11 ft', e: '24 ft', f: '20 ft' }
    expect(drawnToScale(L(all))).toBe(true)
    for (const gone of ['a', 'b', 'c', 'd']) {
      const labels: Record<string, string> = { ...all }
      delete labels[gone]
      expect([gone, drawnToScale(L(labels))]).toEqual([gone, true])
    }
  })
  test('out of range, or with two sides missing, it is not', () => {
    expect(drawnToScale(L({ a: '4 ft', b: '9 ft', d: '11 ft', e: '24 ft', f: '20 ft' }))).toBe(false)
    expect(drawnToScale(L({ a: '12 ft', b: '9 ft', c: '12 ft', d: '11 ft', e: '24 ft', f: '30 ft' }))).toBe(false)
    expect(drawnToScale(L({ b: '9 ft', d: '11 ft', e: '24 ft', f: '20 ft' }))).toBe(false)
  })
})
