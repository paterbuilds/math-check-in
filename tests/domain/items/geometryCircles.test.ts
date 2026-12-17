import { describe, expect, test } from 'vitest'
import { isCorrect, parseDecimal } from '../../../src/domain/answers'
import { classifyError } from '../../../src/domain/errors/classify'
import { decEq, decNorm, decText } from '../../../src/domain/decimals'
import { createRng } from '../../../src/domain/rng'
import { SKILLS } from '../../../src/domain/skillmap'
import { GEOMETRY_ENTRIES, GEOMETRY_SKILLS } from '../../../src/domain/skillmap/geometry'
import { instantiate, templatesFor } from '../../../src/domain/items/generator'
import type { ItemTemplate } from '../../../src/domain/items/generator'
import { registerAllTemplates } from '../../../src/domain/items'
import { speakPrompt } from '../../../src/domain/items/exponentCommon'
import { circleKeys, geoKey, geoTypedWrongs, geoWrongs, radiusDiameterSwap } from '../../../src/domain/items/geometry/geoCommon'
import type { Dec, GeometryVisual, Item } from '../../../src/domain/types'
import { printedNumbers } from '../../helpers/pictureCues'
import { expectSpeakClean } from '../../helpers/speakClean'

registerAllTemplates()

/** Stage 5 Task G6: circumference and circle-area (design §7.2, §8.4, §10, §12). Calculator on; every answer rounded. */
const G6 = ['circumference', 'circle-area']
const TEMPLATES: ItemTemplate[] = G6.flatMap(id => templatesFor(id))
const build = (t: ItemTemplate, seed: number, n: 2 | 3 | 4): Item => instantiate(t, createRng(seed), seed, n)
/** 500 seeds × n = 2, 3, 4 of every template. */
const ALL: Item[] = TEMPLATES.flatMap(t => [2, 3, 4].flatMap(n => Array.from({ length: 500 }, (_, i) => build(t, i + 1, n as 2 | 3 | 4))))
const where = (i: Item): string => `${i.templateId} seed ${i.seed}: ${i.prompt}`
const num = (label: string): number => Number(label.replace(/,/g, ''))
const isSpot = (i: Item): boolean => i.format === 'spotMistake'
const D = (n: number): Dec => parseDecimal(String(n))!
const placesOf = (n: number): number => (String(n).split('.')[1] ?? '').length

/** The marked answer's value (π-key rounding). */
const keyValue = (i: Item): number => {
  const a = i.answer
  if (a.kind === 'decimal') return Number(decText({ units: a.units, places: a.places }))
  if (a.kind !== 'choice') throw new Error(`${where(i)}: answer kind ${a.kind}`)
  return num(i.choices!.find(c => c.id === a.choiceId)!.label)
}
/** The item typed, with its key and alsoAccept. */
const asTyped = (i: Item): Item => {
  const k = circleKeys(i.geoOperands!)!
  return { ...i, choices: undefined, answer: { kind: 'decimal', units: k.key.units, places: k.key.places, ...(k.alsoAccept ? { alsoAccept: [k.alsoAccept] } : {}) } }
}

/**
 * Reference keys, worked out here on BigInt from the item's geoOperands: c × π rounded half-up, with π = 3.14159265358979
 * and with π = 3.14. c is 2r (circumference) or r² ÷ part (area).
 */
function reference(i: Item): { pi: Dec; p314: Dec; raw: (pi: 'key' | '3.14', places: number) => string } {
  const d = i.geoOperands!.dims
  const places = d.roundPlaces
  // r in hundredths (a diameter with one place halves to two places).
  const r100 = d.r !== undefined ? BigInt(Math.round(d.r * 100)) : BigInt(Math.round(d.d * 100)) / 2n
  if (d.d !== undefined) expect(BigInt(Math.round(d.d * 100)) % 2n, where(i)).toBe(0n)
  const part = BigInt(d.part ?? 1)
  // c scaled by 10^4 / part handled as a fraction: value = cNum × π / (cDen).
  const cNum = i.geoOperands!.ask === 'area' ? r100 * r100 : 2n * r100
  const cDen = i.geoOperands!.ask === 'area' ? 10000n * part : 100n
  const text = (q: bigint, to: number): string => {
    const s = q.toString().padStart(to + 1, '0')
    return to === 0 ? s : `${s.slice(0, -to)}.${s.slice(-to)}`
  }
  const round = (piUnits: bigint, piPlaces: number): Dec => {
    // value = cNum × piUnits / (cDen × 10^piPlaces), rounded half-up to `places`.
    const num = cNum * piUnits * 10n ** BigInt(places)
    const den = cDen * 10n ** BigInt(piPlaces)
    return parseDecimal(text((2n * num + den) / (2n * den), places))!
  }
  /** The value cut off (not rounded) at `to` places: an unrounded entry, which still rounds as the value does. */
  const raw = (pi: 'key' | '3.14', to: number): string => {
    const [u, p] = pi === 'key' ? [314159265358979n, 14] : [314n, 2]
    return text((cNum * u * 10n ** BigInt(to)) / (cDen * 10n ** BigInt(p)), to)
  }
  return { pi: round(314159265358979n, 14), p314: round(314n, 2), raw }
}

describe('G6 skill rows (design §7.2)', () => {
  test('circumference and circle-area as in the design table; calculator on; formula sheet on', () => {
    const rows = GEOMETRY_SKILLS.filter(s => G6.includes(s.id)).map(({ id, strand, prereqs, formats, calculator, formulaSheet }) => ({ id, strand, prereqs, formats, calculator, formulaSheet }))
    expect(rows).toEqual([
      { id: 'circumference', strand: 'geometry', prereqs: ['dec-multiply'], formats: ['visual', 'symbolic', 'word'], calculator: true, formulaSheet: true },
      { id: 'circle-area', strand: 'geometry', prereqs: ['circumference', 'exp-evaluate'], formats: ['visual', 'word', 'spotMistake'], calculator: true, formulaSheet: true },
    ])
    for (const s of GEOMETRY_SKILLS) expect(SKILLS).toContain(s)
    for (const s of GEOMETRY_SKILLS) for (const p of s.prereqs) expect([s.id, p, SKILLS.some(x => x.id === p)]).toEqual([s.id, p, true])
  })
  test('GEOMETRY_ENTRIES has area-triangle then circle-area (design §7.2: the circles cluster; Task G8 adds pythagorean)', () => {
    expect(GEOMETRY_ENTRIES.slice(0, 2)).toEqual(['area-triangle', 'circle-area'])
  })
  test('every format of each skill has a template, and every template is in one of its skill’s formats', () => {
    for (const id of G6) {
      const skill = SKILLS.find(s => s.id === id)!
      expect([id, [...new Set(templatesFor(id).map(t => t.format))].sort()]).toEqual([id, [...skill.formats].sort()])
    }
  })
})

describe('G6 answer keys: π key and 3.14 (≥ 500 seeds × n = 2–4; Review Focus #2)', () => {
  test('solve() matches the marked answer, which is graded correct', () => {
    for (const i of ALL) {
      const t = TEMPLATES.find(x => x.id === i.templateId)!
      const s = t.solve(i)
      expect(isCorrect(i, s), where(i)).toBe(true)
      if (i.answer.kind === 'choice') expect(s, where(i)).toBe(i.answer.choiceId)
    }
  })
  test('every non-spot item asks a rounding place, and roundPlaces (Ruling G5) says which', () => {
    for (const i of ALL.filter(x => !isSpot(x))) {
      const p = i.geoOperands!.dims.roundPlaces
      expect([0, 1], where(i)).toContain(p)
      expect(i.prompt, where(i)).toMatch(p === 1 ? /Round to the nearest tenth\.$/ : /Round to the nearest whole number\.$/)
    }
    const places = new Set(ALL.filter(x => !isSpot(x)).map(i => i.geoOperands!.dims.roundPlaces))
    expect([...places].sort()).toEqual([0, 1])
  })
  test('the key is the π-key rounding; alsoAccept is the 3.14 rounding, present exactly when the two differ (Ruling G7)', () => {
    let differ = 0, same = 0
    for (const i of ALL.filter(x => !isSpot(x))) {
      const ref = reference(i)
      expect(decText(D(keyValue(i))), where(i)).toBe(decText(ref.pi))
      expect(keyValue(i), where(i)).toBe(geoKey(i.geoOperands!))
      const k = circleKeys(i.geoOperands!)!
      expect(decEq(k.key, ref.pi), where(i)).toBe(true)
      if (decEq(ref.pi, ref.p314)) { expect(k.alsoAccept, where(i)).toBeUndefined(); same++ }
      else { expect(decEq(k.alsoAccept!, ref.p314), where(i)).toBe(true); differ++ }
      if (i.answer.kind === 'decimal') {
        expect(i.answer.alsoAccept?.map(decText), where(i)).toEqual(k.alsoAccept ? [decText(k.alsoAccept)] : undefined)
      }
    }
    expect(differ).toBeGreaterThan(100)
    expect(same).toBeGreaterThan(100)
  })
  test('a student who presses π and rounds is right; so is one who uses 3.14; the unrounded value is wrong and unknown', () => {
    let checked = 0
    for (const i of ALL.filter(x => !isSpot(x))) {
      const t = asTyped(i)
      const ref = reference(i)
      expect(isCorrect(t, decText(ref.pi)), where(i)).toBe(true)
      expect(isCorrect(t, decText(ref.p314)), where(i)).toBe(true)
      // Unrounded: c × π to more places than asked, with the π key and with 3.14.
      const places = i.geoOperands!.dims.roundPlaces
      for (const unrounded of [ref.raw('key', places + 1), ref.raw('key', places + 3), ref.raw('3.14', places + 2)]) {
        if (decNorm(parseDecimal(unrounded)!).places <= places) continue
        expect(isCorrect(t, unrounded), `${where(i)} typed ${unrounded}`).toBe(false)
        expect(classifyError(t, unrounded), `${where(i)} typed ${unrounded}`).toBe('unknown')
        checked++
      }
    }
    expect(checked).toBeGreaterThan(5000)
  })
  test('the pad is the decimal pad on every typed item (it never says "this one is whole")', () => {
    for (const i of ALL.filter(x => !isSpot(x) && x.answer.kind !== 'choice')) expect(i.answer.kind, where(i)).toBe('decimal')
  })
  test('choice items: labels distinct; every wrong tagged, never the key or the 3.14 value; typed, it classifies to its own tag', () => {
    let n = 0
    for (const i of ALL.filter(x => x.choices && !isSpot(x))) {
      const k = circleKeys(i.geoOperands!)!
      const labels = i.choices!.map(c => c.label)
      expect(new Set(labels.map(num)).size, where(i)).toBe(labels.length)
      const typed = asTyped(i)
      for (const c of i.choices!) {
        if (c.id === (i.answer as { choiceId: string }).choiceId) { expect(c.error, where(i)).toBeUndefined(); continue }
        expect(c.error, `${where(i)} ${c.label}`).toBeDefined()
        expect(c.error, `${where(i)} ${c.label}`).not.toBe('unknown')
        expect(decEq(D(num(c.label)), k.key), `${where(i)} ${c.label}`).toBe(false)
        if (k.alsoAccept) expect(decEq(D(num(c.label)), k.alsoAccept), `${where(i)} ${c.label}`).toBe(false)
        expect(isCorrect(typed, c.label), `${where(i)} ${c.label}`).toBe(false)
        expect(classifyError(typed, c.label), `${where(i)} ${c.label}`).toBe(c.error)
        n++
      }
    }
    expect(n).toBeGreaterThan(3000)
  })
  test('every tagged wrong (π key and 3.14 versions), typed, is graded wrong and classifies to its tag', () => {
    let n = 0
    for (const i of ALL.filter(x => !isSpot(x))) {
      const t = asTyped(i)
      const ws = geoTypedWrongs(i.geoOperands!, i.visual !== undefined)
      expect(ws.length, where(i)).toBeGreaterThanOrEqual(geoWrongs(i.geoOperands!, i.visual !== undefined).length)
      for (const w of ws) {
        expect(isCorrect(t, String(w.value)), `${where(i)} typed ${w.value}`).toBe(false)
        expect(classifyError(t, String(w.value)), `${where(i)} typed ${w.value}`).toBe(w.error)
        expect(placesOf(w.value) <= i.geoOperands!.dims.roundPlaces, `${where(i)} ${w.value}`).toBe(true)
        n++
      }
    }
    expect(n).toBeGreaterThan(10000)
  }, 60_000)
  test('choice and typed items both occur in every non-spot template', () => {
    for (const t of TEMPLATES.filter(x => x.format !== 'spotMistake')) {
      const its = ALL.filter(i => i.templateId === t.id)
      expect([t.id, its.some(i => i.answer.kind === 'decimal'), its.some(i => i.answer.kind === 'choice')]).toEqual([t.id, true, true])
    }
  })
})

describe('G6 tags (design §10, Rulings G12, G18)', () => {
  const op = (ask: 'area' | 'circumference', dims: Record<string, number>) => ({ figure: 'circle', ask, dims: { roundPlaces: 1, ...dims } })
  const tagOf = (o: ReturnType<typeof op>, value: number) => geoTypedWrongs(o, false).find(w => w.value === value)?.error
  test('radiusDiameterSwap: the diameter used as the radius and the radius as the diameter are formula, the shown one first', () => {
    // Area, radius 6 shown: the radius as the diameter, π × 3² = 28.3; the diameter (12) as the radius, π × 12² = 452.4.
    expect(radiusDiameterSwap(op('area', { r: 6 }))).toEqual([{ value: 28.3, error: 'formula' }, { value: 452.4, error: 'formula' }])
    // Area, diameter 12 shown: the diameter as the radius first.
    expect(radiusDiameterSwap(op('area', { d: 12 }))).toEqual([{ value: 452.4, error: 'formula' }, { value: 28.3, error: 'formula' }])
    // Circumference, radius 5 shown: π × 5 = 15.7 (the radius as the diameter); 2 × π × 10 = 62.8.
    expect(radiusDiameterSwap(op('circumference', { r: 5 }))).toEqual([{ value: 15.7, error: 'formula' }, { value: 62.8, error: 'formula' }])
    expect(radiusDiameterSwap(op('circumference', { d: 10 }))).toEqual([{ value: 62.8, error: 'formula' }, { value: 15.7, error: 'formula' }])
  })
  test('Ruling G21: on a whole circle π × 2r (the circumference, also r × 2 for r²) is formula; r × 2 stays concept on a part circle', () => {
    // r = 6: π × 12 = 37.7.
    expect(tagOf(op('area', { r: 6 }), 37.7)).toBe('formula')
    expect(tagOf(op('area', { d: 12 }), 37.7)).toBe('formula')
    // 3.14 version: 37.68 → 37.7, same tag.
    expect(tagOf(op('area', { r: 6, roundPlaces: 0 }), 38)).toBe('formula')
    // Half circle r = 6: r × 2 for r², halved, 6π = 18.8 (concept), apart from the whole circumference 37.7 (formula).
    expect(tagOf(op('area', { r: 6, part: 2 }), 18.8)).toBe('concept')
  })
  test('no whole-circle area item has a concept wrong other than (π × r)²; no value carries two tags', () => {
    for (const i of ALL.filter(x => !isSpot(x))) {
      const ws = geoTypedWrongs(i.geoOperands!, i.visual !== undefined)
      expect(new Set(ws.map(w => w.value)).size, where(i)).toBe(ws.length)
      const d = i.geoOperands!.dims
      if (i.geoOperands!.ask !== 'area' || d.part !== undefined) continue
      const r = d.r ?? d.d / 2
      const twoPiR = ws.find(w => Math.abs(w.value - 2 * Math.PI * r) < 0.6 && w.value === Number((2 * Math.PI * r).toFixed(d.roundPlaces)))
      if (twoPiR) expect(twoPiR.error, where(i)).toBe('formula')
    }
  })
  test('the area given for the circumference is formula; on a half circle the whole circle’s circumference is formula', () => {
    // Circumference r = 5: π × 25 = 78.5.
    expect(tagOf(op('circumference', { r: 5 }), 78.5)).toBe('formula')
    // The diameter given for the circumference (π left out): another measure, formula.
    expect(tagOf(op('circumference', { r: 5 }), 10)).toBe('formula')
    expect(tagOf(op('circumference', { d: 7.5, roundPlaces: 0 }), 8)).toBe('formula')
    // Half circle r = 6, area: π × 6 × 2 ÷ 2 = 18.8 (r × 2, concept); the full circumference 37.7 is formula.
    expect(tagOf(op('area', { r: 6, part: 2 }), 18.8)).toBe('concept')
    expect(tagOf(op('area', { r: 6, part: 2 }), 37.7)).toBe('formula')
  })
  test('a half or quarter circle given as the whole circle is formula (as the ½ dropped in a triangle)', () => {
    expect(tagOf(op('area', { r: 6, part: 2 }), 113.1)).toBe('formula')
    expect(tagOf(op('area', { r: 6, part: 4 }), 113.1)).toBe('formula')
    expect(tagOf(op('area', { r: 6, part: 4 }), 56.5)).toBe('formula')
  })
  test('Ruling G19: a wrong typed with more places than asked is rounded first and keeps its tag', () => {
    // Circumference d = 7.5 to the whole number: the diameter given (π left out) is 7.5 → 8, formula; typed "7.5".
    const o = op('circumference', { d: 7.5, roundPlaces: 0 })
    const k = circleKeys(o)!
    const item = { id: 'g', skillId: 'circumference', format: 'symbolic', prompt: '', speak: '', seed: 1, templateId: 'g', geoOperands: o,
      answer: { kind: 'decimal', units: k.key.units, places: k.key.places, ...(k.alsoAccept ? { alsoAccept: [k.alsoAccept] } : {}) } } as Item
    expect(decText(k.key)).toBe('24')
    expect(isCorrect(item, '7.5')).toBe(false)
    expect(classifyError(item, '7.5')).toBe('formula')
    expect(classifyError(item, '8')).toBe('formula')
    // The area given for it, unrounded: 14.0625π = 44.178… typed 44.18 → 44, formula.
    expect(classifyError(item, '44.18')).toBe('formula')
  })
  test('the 3.14 version of a wrong carries the same tag', () => {
    // Area r = 4 to the tenth: d as r, 64π = 201.06… → 201.1; 64 × 3.14 = 200.96 → 201.
    expect(tagOf(op('area', { r: 4 }), 201.1)).toBe('formula')
    expect(tagOf(op('area', { r: 4 }), 201)).toBe('formula')
  })
  test('no wrong equals the key or the 3.14 value (r = 4 area to the tenth: 50.3 and 50.2)', () => {
    const o = op('area', { r: 4 })
    expect(geoTypedWrongs(o, true).map(w => w.value)).not.toContain(50.3)
    expect(geoTypedWrongs(o, true).map(w => w.value)).not.toContain(50.2)
  })
  test('circles never carry misread (a radius label read as the diameter is the swap, formula)', () => {
    for (const i of ALL.filter(x => !isSpot(x))) for (const w of geoTypedWrongs(i.geoOperands!, true)) expect(w.error, where(i)).not.toBe('misread')
  })
})

describe('G6 ranges and shapes (design §7.2: whole radii ≤ 20 or one-place decimals)', () => {
  test('a radius is whole ≤ 20 or has one place; a diameter is ≤ 40 with at most one place', () => {
    for (const i of ALL.filter(x => !isSpot(x))) {
      const d = i.geoOperands!.dims
      expect(i.geoOperands!.figure, where(i)).toBe('circle')
      expect((d.r === undefined) !== (d.d === undefined), where(i)).toBe(true)
      if (d.r !== undefined) expect(d.r > 0 && d.r <= 20 && placesOf(d.r) <= 1, where(i)).toBe(true)
      if (d.d !== undefined) expect(d.d > 0 && d.d <= 40 && placesOf(d.d) <= 1, where(i)).toBe(true)
    }
  })
  test('radius and diameter both occur in each skill; one-place decimals occur', () => {
    for (const id of G6) {
      const its = ALL.filter(i => i.skillId === id && !isSpot(i))
      expect([id, its.some(i => i.geoOperands!.dims.r !== undefined), its.some(i => i.geoOperands!.dims.d !== undefined)]).toEqual([id, true, true])
      expect([id, its.some(i => placesOf(i.geoOperands!.dims.r ?? i.geoOperands!.dims.d) === 1)]).toEqual([id, true])
    }
  })
  test('half and quarter circles appear only in word items that say so; pictures are whole circles', () => {
    const parts = ALL.filter(i => !isSpot(i) && i.geoOperands!.dims.part !== undefined)
    expect(parts.length).toBeGreaterThan(200)
    for (const i of parts) {
      expect(i.format, where(i)).toBe('word')
      expect(i.geoOperands!.ask, where(i)).toBe('area')
      expect(i.prompt, where(i)).toMatch(i.geoOperands!.dims.part === 2 ? /half circle/ : /quarter circle/)
    }
    expect(parts.some(i => i.geoOperands!.dims.part === 2) && parts.some(i => i.geoOperands!.dims.part === 4)).toBe(true)
    for (const i of ALL.filter(x => !isSpot(x) && x.geoOperands!.dims.part === undefined)) expect(i.prompt, where(i)).not.toMatch(/half|quarter/)
    for (const i of ALL.filter(x => x.visual?.kind === 'circle')) expect((i.visual as { part?: string }).part, where(i)).toBeUndefined()
  })
})

describe('G6 pictures and wording', () => {
  const visual = ALL.filter(i => i.format === 'visual')
  test('visual items draw a circle with the radius or diameter labelled as in geoOperands; the prompt has no number', () => {
    expect(visual.length).toBeGreaterThan(2000)
    const shows = new Set<string>()
    for (const i of visual) {
      const v = i.visual as GeometryVisual
      expect(v.kind, where(i)).toBe('circle')
      if (v.kind !== 'circle') continue
      shows.add(v.show)
      const d = i.geoOperands!.dims
      expect(v.label, where(i)).toMatch(/^\d+(\.\d)? (ft|in|yd|m|cm)$/)
      expect(parseFloat(v.label), where(i)).toBe(v.show === 'radius' ? d.r : d.d)
      expect(i.prompt.replace(/Round to the nearest (tenth|whole number)\.$/, ''), where(i)).not.toMatch(/\d/)
      expect(i.speak, where(i)).toBe(speakPrompt(i.prompt))
      for (const n of printedNumbers(v)) expect(i.speak, where(i)).not.toContain(String(n))
    }
    expect([...shows].sort()).toEqual(['diameter', 'radius'])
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
  test('every item names its unit; area items ask in square units, circumference items do not', () => {
    for (const i of ALL) {
      expect(i.prompt, where(i)).toMatch(/\b(feet|inches|yards|meters|centimeters)\b/)
      if (isSpot(i)) continue
      if (i.geoOperands!.ask === 'area') expect(i.prompt, where(i)).toMatch(/square (feet|inches|yards|meters|centimeters)/)
      else expect(i.prompt, where(i)).not.toMatch(/square/)
    }
  })
  test('word problems use adult contexts (a pizza, a round table, a sprinkler, a bike wheel, a round rug, a hose reel, a clock face, a lid)', () => {
    const words = ALL.filter(i => i.format !== 'symbolic').map(i => i.prompt).join(' ')
    for (const thing of ['pizza', 'round table', 'sprinkler', 'bike wheel', 'round rug', 'hose reel', 'clock face', 'lid']) expect([thing, words.includes(thing)]).toEqual([thing, true])
    for (const i of ALL.filter(x => x.format === 'word')) expect(i.prompt, where(i)).not.toMatch(/\byou\b|candy|toy|game/i)
  })
})

describe('G6 spot-the-mistake (circle-area)', () => {
  test('each line is the mistake in some items; three distinct lines; the prompt names the unit and 3.14', () => {
    const t = templatesFor('circle-area').find(x => x.format === 'spotMistake')!
    const its = ALL.filter(i => i.templateId === t.id)
    const lines = (i: Item): string[] => (i.visual as { lines: string[] }).lines
    expect([...new Set(its.map(i => (i.answer as { choiceId: string }).choiceId))].sort()).toEqual(['line1', 'line2', 'line3'])
    for (const i of its) {
      expect(lines(i), where(i)).toHaveLength(3)
      expect(i.choices!.length, where(i)).toBe(3)
      expect(new Set(lines(i)).size, where(i)).toBe(3)
      expect(i.prompt, where(i)).toMatch(/3\.14/)
    }
    // A line-2 mistake is r × 2 for r² in some items.
    expect(its.some(i => (i.answer as { choiceId: string }).choiceId === 'line2' && / × 2 = /.test(lines(i)[1]))).toBe(true)
  })
})
