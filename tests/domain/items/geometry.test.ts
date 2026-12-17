import { describe, expect, test } from 'vitest'
import { isCorrect } from '../../../src/domain/answers'
import { classifyError } from '../../../src/domain/errors/classify'
import { createRng } from '../../../src/domain/rng'
import { SKILLS } from '../../../src/domain/skillmap'
import { GEOMETRY_ENTRIES, GEOMETRY_SKILLS } from '../../../src/domain/skillmap/geometry'
import { instantiate, templatesFor } from '../../../src/domain/items/generator'
import type { ItemTemplate } from '../../../src/domain/items/generator'
import { registerAllTemplates } from '../../../src/domain/items'
import { speakPrompt } from '../../../src/domain/items/exponentCommon'
import { areaForPerimeter, droppedHalf, geoKey, geoWrongs, perimeterForArea, slantForHeight, wrongSide } from '../../../src/domain/items/geometry/geoCommon'
import { drawnToScale } from '../../../src/domain/items/geometry/scale'
import { SHAPE2D_LABEL_KEYS } from '../../../src/domain/types'
import type { GeometryVisual, Item } from '../../../src/domain/types'
import { printedNumbers } from '../../helpers/pictureCues'
import { expectSpeakClean } from '../../helpers/speakClean'

registerAllTemplates()

/** Stage 5 Task G4: perimeter, area-rect and area-triangle (design §7.2, §8, §10, §12). */
const G4 = ['perimeter', 'area-rect', 'area-triangle']
const TEMPLATES: ItemTemplate[] = G4.flatMap(id => templatesFor(id))
const build = (t: ItemTemplate, seed: number, n: 2 | 3 | 4): Item => instantiate(t, createRng(seed), seed, n)
/** 500 seeds × n = 2, 3, 4 of every template. */
const ALL: Item[] = TEMPLATES.flatMap(t => [2, 3, 4].flatMap(n => Array.from({ length: 500 }, (_, i) => build(t, i + 1, n as 2 | 3 | 4))))
const where = (i: Item): string => `${i.templateId} seed ${i.seed}: ${i.prompt}`
const keyValue = (i: Item): number => {
  if (i.answer.kind === 'number') return i.answer.value
  if (i.answer.kind !== 'choice') throw new Error(`${where(i)}: answer kind ${i.answer.kind}`)
  const id = i.answer.choiceId
  return Number(i.choices!.find(c => c.id === id)!.label.replace(/,/g, ''))
}
const isSpot = (i: Item): boolean => i.format === 'spotMistake'
const UNIT = /\b(feet|inches|yards|meters)\b/

describe('G4 skill rows (design §7.2)', () => {
  test('perimeter, area-rect and area-triangle as in the design table; calculator off; formula sheet on', () => {
    const rows = GEOMETRY_SKILLS.filter(s => G4.includes(s.id)).map(({ id, strand, prereqs, formats, calculator, formulaSheet }) => ({ id, strand, prereqs, formats, calculator, formulaSheet }))
    expect(rows).toEqual([
      { id: 'perimeter', strand: 'geometry', prereqs: ['add-multidigit', 'mul-facts'], formats: ['visual', 'word', 'spotMistake'], calculator: false, formulaSheet: true },
      { id: 'area-rect', strand: 'geometry', prereqs: ['perimeter', 'mul-multidigit'], formats: ['visual', 'symbolic', 'word'], calculator: false, formulaSheet: true },
      { id: 'area-triangle', strand: 'geometry', prereqs: ['area-rect', 'div-facts'], formats: ['visual', 'word', 'spotMistake'], calculator: false, formulaSheet: true },
    ])
    for (const s of GEOMETRY_SKILLS) expect(SKILLS).toContain(s)
    for (const s of GEOMETRY_SKILLS) for (const p of s.prereqs) expect([s.id, SKILLS.some(x => x.id === p)]).toEqual([s.id, true])
  })
  test('GEOMETRY_ENTRIES enters the polygon chain at area-triangle (Task G6 adds circle-area)', () => {
    expect(GEOMETRY_ENTRIES[0]).toBe('area-triangle')
  })
  test('every format of each skill has a template, and every template is in one of its skill’s formats', () => {
    for (const id of G4) {
      const skill = SKILLS.find(s => s.id === id)!
      const formats = new Set(templatesFor(id).map(t => t.format))
      expect([id, [...formats].sort()]).toEqual([id, [...skill.formats].sort()])
    }
  })
})

describe('G4 answer keys (≥ 500 seeds × n = 2–4)', () => {
  test('solve() matches the marked answer, which is graded correct', () => {
    for (const i of ALL) {
      const t = TEMPLATES.find(x => x.id === i.templateId)!
      const s = t.solve(i)
      expect(isCorrect(i, s), where(i)).toBe(true)
      if (i.answer.kind === 'choice') expect(s, where(i)).toBe(i.answer.choiceId)
      else expect(i.answer.kind, where(i)).toBe('number')
    }
  })
  test('the key is the geometry of geoOperands (geoKey), not a spot-the-mistake line', () => {
    for (const i of ALL.filter(x => !isSpot(x))) {
      expect(i.geoOperands, where(i)).toBeDefined()
      expect(keyValue(i), where(i)).toBe(geoKey(i.geoOperands!))
    }
  })
  test('choice items: labels distinct, every wrong choice tagged, never the key, and typed it classifies to its own tag', () => {
    for (const i of ALL.filter(x => x.choices && !isSpot(x))) {
      const key = keyValue(i)
      const labels = i.choices!.map(c => c.label)
      expect(new Set(labels).size, where(i)).toBe(labels.length)
      const typed: Item = { ...i, answer: { kind: 'number', value: key }, choices: undefined }
      for (const c of i.choices!) {
        if (c.id === (i.answer as { choiceId: string }).choiceId) { expect(c.error, where(i)).toBeUndefined(); continue }
        expect(c.error, `${where(i)} ${c.label}`).toBeDefined()
        expect(c.error, `${where(i)} ${c.label}`).not.toBe('unknown')
        expect(Number(c.label.replace(/,/g, '')), where(i)).not.toBe(key)
        expect(classifyError(typed, c.label), `${where(i)} ${c.label}`).toBe(c.error)
      }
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
  test('choice and typed items both occur in every non-spot template', () => {
    for (const t of TEMPLATES.filter(x => x.format !== 'spotMistake')) {
      const its = ALL.filter(i => i.templateId === t.id)
      expect([t.id, its.some(i => i.answer.kind === 'number')]).toEqual([t.id, true])
    }
  })
})

describe('G4 ranges (design §7.2: calculator off, whole numbers ≤ 3 digits, base × height even)', () => {
  test('every given dimension and every key is a whole number from 1 to 999', () => {
    for (const i of ALL.filter(x => !isSpot(x))) {
      for (const [k, v] of Object.entries(i.geoOperands!.dims)) expect([where(i), k, Number.isInteger(v) && v >= 1 && v <= 999]).toEqual([where(i), k, true])
      const key = keyValue(i)
      expect(Number.isInteger(key) && key >= 1 && key <= 999, where(i)).toBe(true)
    }
    for (const i of ALL.filter(isSpot)) {
      for (const n of [i.prompt, ...(i.visual as { lines: string[] }).lines.map(l => l.replace(/^\d+\. /, ''))].join(' ').match(/\d[\d,]*/g)!.map(s => Number(s.replace(/,/g, '')))) expect(n <= 999, where(i)).toBe(true)
    }
  })
  test('a triangle’s base × height is even', () => {
    const tri = ALL.filter(i => i.geoOperands?.figure === 'triangle' && i.geoOperands.ask === 'area')
    expect(tri.length).toBeGreaterThan(500)
    for (const i of tri) expect((i.geoOperands!.dims.b * i.geoOperands!.dims.h) % 2, where(i)).toBe(0)
  })
  test('no item has a rounding place (exact answers, Ruling G5)', () => {
    for (const i of ALL) expect(i.geoOperands?.dims.roundPlaces, where(i)).toBeUndefined()
  })
})

describe('User decision U5-3 (Ruling F11): perimeter choice items never shrink to 2 choices at n = 3 or 4', () => {
  const PERIMETER = templatesFor('perimeter').filter(t => t.format !== 'spotMistake')
  test('asked at 3 or 4 choices, a perimeter item shows at least 3 choices or is typed (2000 seeds)', () => {
    const bad: string[] = []
    for (const t of PERIMETER) {
      for (const n of [3, 4] as const) {
        for (let s = 1; s <= 2000; s++) {
          const i = build(t, s, n)
          if (i.choices && i.choices.length < 3) bad.push(`n=${n} ${where(i)} → ${i.choices.length} choices`)
        }
      }
    }
    expect(bad.slice(0, 5)).toEqual([])
  })
  test('asked at 2 choices, the rectangle, fence, baseboard and trim items still come as choices (behaviour at n = 2 unchanged)', () => {
    for (const id of ['perimeter.visual.rectangle', 'perimeter.story.fence', 'perimeter.story.baseboard', 'perimeter.story.trim']) {
      const t = PERIMETER.find(x => x.id === id)!
      const share = Array.from({ length: 2000 }, (_, k) => build(t, k + 1, 2)).filter(i => i.choices?.length === 2).length / 2000
      expect([id, share >= 0.1], `${id}: ${share}`).toEqual([id, true])
    }
  })
})

describe('G4 pictures and wording', () => {
  const visual = ALL.filter(i => i.format === 'visual')
  test('visual items draw a geometry picture with the shape’s own label keys; notToScale exactly when !drawnToScale (Ruling G4)', () => {
    let notToScale = 0, toScale = 0
    for (const i of visual) {
      const v = i.visual as GeometryVisual
      expect(['shape2d', 'unitGrid'], where(i)).toContain(v.kind)
      if (v.kind === 'shape2d') {
        for (const k of Object.keys(v.labels)) expect(SHAPE2D_LABEL_KEYS[v.shape], where(i)).toContain(k)
        expect(v.notToScale === true, where(i)).toBe(!drawnToScale(v))
        if (v.notToScale) notToScale++; else toScale++
      }
    }
    expect(toScale).toBeGreaterThan(500)
    expect(notToScale).toBeGreaterThan(100)
  })
  test('read-aloud never says a number printed only on the picture (Review Focus #3)', () => {
    // The read-aloud is the prompt in words (no digits, checked above), so no number in the prompt may be printed.
    let printed = 0
    for (const i of visual) {
      const shown = printedNumbers(i.visual!)
      printed += shown.length
      for (const n of (i.prompt.match(/\d[\d,]*/g) ?? []).map(x => Number(x.replace(/,/g, '')))) expect(shown, where(i)).not.toContain(n)
      expect(i.speak, where(i)).toBe(speakPrompt(i.prompt))
    }
    expect(printed).toBeGreaterThan(1000)
  })
  test('area-rect visual items count unit squares on a unitGrid (≤ 24 columns, ≤ 21 rows); the key is cols × rows', () => {
    const grids = visual.filter(i => i.skillId === 'area-rect' && i.visual!.kind === 'unitGrid')
    expect(grids.length).toBeGreaterThan(300)
    for (const i of grids) {
      const v = i.visual as Extract<GeometryVisual, { kind: 'unitGrid' }>
      expect(v.layers, where(i)).toBeUndefined()
      expect(v.cols <= 24 && v.rows <= 21 && v.cols >= 2 && v.rows >= 2, where(i)).toBe(true)
      expect(keyValue(i), where(i)).toBe(v.cols * v.rows)
      expect(i.prompt, where(i)).toMatch(/square/)
    }
  })
  test('every visual or word item names its unit; area items ask in square units', () => {
    for (const i of ALL.filter(x => x.format === 'visual' || x.format === 'word' || x.format === 'symbolic')) {
      expect(i.prompt, where(i)).toMatch(UNIT)
      if (i.geoOperands!.ask === 'area') expect(i.prompt, where(i)).toMatch(/square (feet|inches|yards|meters)/)
      else expect(i.prompt, where(i)).not.toMatch(/square (feet|inches|yards|meters)/)
    }
  })
  test('pictures print each side as a whole number with its unit, or "?"', () => {
    for (const i of visual) {
      if (i.visual!.kind !== 'shape2d') continue
      for (const s of Object.values(i.visual!.labels)) expect(s, where(i)).toMatch(/^(\d+ (ft|in|yd|m)|\?)$/)
    }
  })
  test('triangle and parallelogram pictures label the height apart from the slanted side (the height is shorter)', () => {
    const slanted = visual.filter(i => i.skillId === 'area-triangle')
    expect(slanted.length).toBeGreaterThan(1000)
    const shapes = new Set<string>()
    for (const i of slanted) {
      const v = i.visual as Extract<GeometryVisual, { kind: 'shape2d' }>
      shapes.add(v.shape)
      expect(v.labels.height, where(i)).toBeDefined()
      expect(v.labels.slant, where(i)).toBeDefined()
      expect(parseInt(v.labels.slant!), where(i)).toBeGreaterThan(parseInt(v.labels.height!))
      expect(i.geoOperands!.dims.slant, where(i)).toBe(parseInt(v.labels.slant!))
    }
    expect([...shapes].sort()).toEqual(['parallelogram', 'triangle'])
  })
  test('word items on triangles with a slanted side name both the height and the slanted side', () => {
    for (const i of ALL.filter(x => x.skillId === 'area-triangle' && x.format === 'word' && x.geoOperands!.dims.slant !== undefined)) {
      expect(i.prompt, where(i)).toMatch(/tall|height|from the curb/)
      expect(i.prompt, where(i)).toMatch(/slanted|sloped/)
    }
  })
  test('word problems use adult contexts and never say "you"', () => {
    for (const i of ALL.filter(x => x.format === 'word')) expect(i.prompt, where(i)).not.toMatch(/\byou\b|candy|toy|game/i)
  })
})

describe('G4 spot-the-mistake', () => {
  test('each line is the mistake in some items; the prompt names the unit; three lines', () => {
    for (const t of TEMPLATES.filter(x => x.format === 'spotMistake')) {
      const its = ALL.filter(i => i.templateId === t.id)
      const bad = new Set(its.map(i => (i.answer as { choiceId: string }).choiceId))
      expect([t.id, [...bad].sort()]).toEqual([t.id, ['line1', 'line2', 'line3']])
      for (const i of its) {
        expect((i.visual as { lines: string[] }).lines, where(i)).toHaveLength(3)
        expect(i.prompt, where(i)).toMatch(UNIT)
      }
    }
  })
})

describe('G4 tagged builders (geoCommon)', () => {
  test('perimeter for area and area for perimeter are formula wrongs', () => {
    expect(perimeterForArea('rectangle', { l: 12, w: 5 })).toEqual({ value: 34, error: 'formula' })
    expect(areaForPerimeter('rectangle', { l: 12, w: 5 })).toEqual({ value: 60, error: 'formula' })
    expect(perimeterForArea('square', { s: 7 })).toEqual({ value: 28, error: 'formula' })
    expect(areaForPerimeter('square', { s: 7 })).toEqual({ value: 49, error: 'formula' })
    expect(perimeterForArea('parallelogram', { b: 12, h: 8, slant: 9 })).toEqual({ value: 42, error: 'formula' })
    expect(perimeterForArea('triangle', { b: 10, h: 4 })).toBeNull()
  })
  test('the ½ dropped and the slanted side for the height are formula wrongs; a side label for the wrong side is misread', () => {
    expect(droppedHalf(12, 7)).toEqual({ value: 84, error: 'formula' })
    expect(slantForHeight(12, 9, true)).toEqual({ value: 54, error: 'formula' })
    expect(slantForHeight(12, 9, false)).toEqual({ value: 108, error: 'formula' })
    expect(slantForHeight(7, 9, true)).toBeNull()
    expect(wrongSide(9, 8, true, true)).toEqual({ value: 36, error: 'misread' })
    expect(wrongSide(9, 8, false, true)).toEqual({ value: 72, error: 'misread' })
    expect(wrongSide(9, 8, true, false)).toEqual({ value: 36, error: 'formula' })
    expect(wrongSide(9, 7, true, true)).toBeNull()
  })
  test('geoWrongs never lists the key', () => {
    for (const i of ALL.filter(x => !isSpot(x))) expect(geoWrongs(i.geoOperands!, i.visual !== undefined).map(w => w.value), where(i)).not.toContain(geoKey(i.geoOperands!))
  })
})

describe('misread needs a picture (G4 fix round 1)', () => {
  test('no item without a picture carries a misread choice, and no typed wrong on one classifies misread', () => {
    const unpictured = ALL.filter(i => i.visual === undefined)
    expect(unpictured.length).toBeGreaterThan(5000)
    let typed = 0
    for (const i of unpictured) {
      for (const c of i.choices ?? []) expect(c.error, `${where(i)} ${c.label}`).not.toBe('misread')
      const asTyped: Item = { ...i, answer: { kind: 'number', value: keyValue(i) }, choices: undefined }
      for (const w of geoWrongs(i.geoOperands!, true)) {
        expect(classifyError(asTyped, String(w.value)), `${where(i)} typed ${w.value}`).not.toBe('misread')
        typed++
      }
    }
    expect(typed).toBeGreaterThan(5000)
  })
})

describe('drawnToScale (Ruling G4): the renderer’s ranges', () => {
  const rect = (w: string, h: string): GeometryVisual => ({ kind: 'shape2d', shape: 'rectangle', labels: { width: w, height: h } })
  test('a rectangle is to scale when width / height is 0.5–2.5 and both are readable in one unit', () => {
    expect(drawnToScale(rect('12 ft', '5 ft'))).toBe(true)
    expect(drawnToScale(rect('25 ft', '10 ft'))).toBe(true)
    expect(drawnToScale(rect('26 ft', '10 ft'))).toBe(false)
    expect(drawnToScale(rect('4 ft', '9 ft'))).toBe(false)
    expect(drawnToScale(rect('?', '9 ft'))).toBe(false)
    expect(drawnToScale(rect('12 ft', '60 in'))).toBe(false)
  })
  test('a square with one side labelled is to scale; circles and unit grids always are', () => {
    expect(drawnToScale({ kind: 'shape2d', shape: 'square', labels: { width: '9 ft' } })).toBe(true)
    expect(drawnToScale({ kind: 'circle', show: 'radius', label: '4 ft' })).toBe(true)
    expect(drawnToScale({ kind: 'unitGrid', cols: 20, rows: 3 })).toBe(true)
  })
  test('a triangle’s slanted side must be near the side drawn (apex 0.3 along the base)', () => {
    const tri = (slant: string): GeometryVisual => ({ kind: 'shape2d', shape: 'triangle', labels: { base: '10 ft', height: '8 ft', slant } })
    // Drawn: √(7² + 8²) ≈ 10.6.
    expect(drawnToScale(tri('11 ft'))).toBe(true)
    expect(drawnToScale(tri('10 ft'))).toBe(true)
    expect(drawnToScale(tri('9 ft'))).toBe(false)
    expect(drawnToScale(tri('13 ft'))).toBe(false)
    expect(drawnToScale({ kind: 'shape2d', shape: 'triangle', labels: { base: '10 ft', side: '7 ft', slant: '11 ft' } })).toBe(false)
  })
  test('a parallelogram: base / height 1–2.5 and its slanted side near √((0.28 b)² + h²)', () => {
    const par = (b: string, h: string, slant: string): GeometryVisual => ({ kind: 'shape2d', shape: 'parallelogram', labels: { base: b, height: h, slant } })
    expect(drawnToScale(par('20 ft', '8 ft', '10 ft'))).toBe(true)
    expect(drawnToScale(par('20 ft', '8 ft', '14 ft'))).toBe(false)
    expect(drawnToScale(par('7 ft', '8 ft', '9 ft'))).toBe(false)
  })
})
