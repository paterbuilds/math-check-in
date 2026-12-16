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
import { exactRoundedAt, geoKey, geoTypedWrongs, geoWrongs, radiusDiameterSwap, roundedKeys } from '../../../src/domain/items/geometry/geoCommon'
import { drawnToScale } from '../../../src/domain/items/geometry/scale'
import type { Dec, GeometryVisual, Item } from '../../../src/domain/types'
import { printedNumbers } from '../../helpers/pictureCues'
import { expectSpeakClean } from '../../helpers/speakClean'

registerAllTemplates()

/**
 * Stage 5 Task G7: formula-sheet (design §7.2, §8.4, §10, §12): the volume of a cylinder, cone, square pyramid and
 * sphere, the area of a trapezoid, and the surface area of a box and a cylinder. Calculator on; the formula sheet is open.
 */
const SKILL = 'formula-sheet'
const TEMPLATES: ItemTemplate[] = templatesFor(SKILL)
const build = (t: ItemTemplate, seed: number, n: 2 | 3 | 4): Item => instantiate(t, createRng(seed), seed, n)
/** 500 seeds × n = 2, 3, 4 of every template. */
const ALL: Item[] = TEMPLATES.flatMap(t => [2, 3, 4].flatMap(n => Array.from({ length: 500 }, (_, i) => build(t, i + 1, n as 2 | 3 | 4))))
const where = (i: Item): string => `${i.templateId} seed ${i.seed}: ${i.prompt}`
const num = (label: string): number => Number(label.replace(/,/g, ''))
const isSpot = (i: Item): boolean => i.format === 'spotMistake'
const NOT_SPOT = ALL.filter(i => !isSpot(i))
const D = (n: number | string): Dec => parseDecimal(String(n))!
const placesOf = (n: number): number => (String(n).split('.')[1] ?? '').length
const PI_FIGURES = ['cylinder', 'cone', 'sphere']
const isPi = (i: Item): boolean => PI_FIGURES.includes(i.geoOperands!.figure)

/** The marked answer's value. */
const keyValue = (i: Item): number => {
  const a = i.answer
  if (a.kind === 'decimal') return Number(decText({ units: a.units, places: a.places }))
  if (a.kind !== 'choice') throw new Error(`${where(i)}: answer kind ${a.kind}`)
  return num(i.choices!.find(c => c.id === a.choiceId)!.label)
}
/** The item typed, with its key and (on a π item) alsoAccept. */
const asTyped = (i: Item): Item => {
  const k = isPi(i) ? roundedKeys(i.geoOperands!)! : { key: D(geoKey(i.geoOperands!)!) }
  return { ...i, choices: undefined, answer: { kind: 'decimal', units: k.key.units, places: k.key.places, ...(k.alsoAccept ? { alsoAccept: [k.alsoAccept] } : {}) } }
}

// ---------- an independent reference, on BigInt fractions ----------

type Q = { n: bigint; d: bigint }
const q = (x: number): Q => {
  const [w, f = ''] = String(x).split('.')
  return { n: BigInt(w + f), d: 10n ** BigInt(f.length) }
}
const qf = (n: number, d: number): Q => ({ n: BigInt(n), d: BigInt(d) })
const qm = (...xs: Q[]): Q => xs.reduce((a, b) => ({ n: a.n * b.n, d: a.d * b.d }))
const qa = (...xs: Q[]): Q => xs.reduce((a, b) => ({ n: a.n * b.d + b.n * a.d, d: a.d * b.d }))

/** The exact value of an item's measure from its geoOperands: a rational (times π when pi). */
function exactValue(i: Item): { v: Q; pi: boolean } {
  const { figure, ask, dims: d } = i.geoOperands!
  const R = d.r !== undefined ? q(d.r) : d.d !== undefined ? qm(q(d.d), qf(1, 2)) : qf(0, 1)
  switch (`${figure}.${ask}`) {
    case 'cylinder.volume': return { v: qm(R, R, q(d.h)), pi: true }
    case 'cylinder.surfaceArea': return { v: qa(qm(qf(2, 1), R, q(d.h)), qm(qf(2, 1), R, R)), pi: true }
    case 'cone.volume': return { v: qm(qf(1, 3), R, R, q(d.h)), pi: true }
    case 'sphere.volume': return { v: qm(qf(4, 3), R, R, R), pi: true }
    case 'pyramid.volume': return { v: qm(qf(1, 3), q(d.s), q(d.s), q(d.h)), pi: false }
    case 'trapezoid.area': return { v: qm(qf(1, 2), q(d.h), qa(q(d.a), q(d.b))), pi: false }
    case 'box.surfaceArea': return { v: qm(qf(2, 1), qa(qm(q(d.l), q(d.w)), qm(q(d.l), q(d.h)), qm(q(d.w), q(d.h)))), pi: false }
  }
  throw new Error(`${where(i)}: no reference for ${figure}.${ask}`)
}
const text = (n: bigint, to: number): string => {
  const s = n.toString().padStart(to + 1, '0')
  const t = to === 0 ? s : `${s.slice(0, -to)}.${s.slice(-to)}`
  return decText(parseDecimal(t)!)
}
/** v × π (π = piN / piD) rounded half-up to `to` places, or cut off (not rounded) when cut. */
function piRef(v: Q, piN: bigint, piD: bigint, to: number, cut = false): string {
  const N = v.n * piN * 10n ** BigInt(to), Dn = v.d * piD
  return text(cut ? N / Dn : (2n * N + Dn) / (2n * Dn), to)
}
const PI_KEY: [bigint, bigint] = [314159265358979n, 10n ** 14n]
const PI_314: [bigint, bigint] = [314n, 100n]

describe('G7 skill row (design §7.2)', () => {
  test('formula-sheet as in the design table; calculator on; formula sheet on', () => {
    const row = GEOMETRY_SKILLS.find(s => s.id === SKILL)!
    const { id, strand, name, prereqs, formats, calculator, formulaSheet } = row
    expect({ id, strand, name, prereqs, formats, calculator, formulaSheet }).toEqual({
      id: SKILL, strand: 'geometry', name: 'Use the formula sheet', prereqs: ['volume-box', 'circle-area'],
      formats: ['visual', 'word', 'spotMistake'], calculator: true, formulaSheet: true,
    })
    expect(SKILLS).toContain(row)
  }, 60_000)
  test('GEOMETRY_ENTRIES stays area-triangle and circle-area (formula-sheet is reached by moving up)', () => {
    expect(GEOMETRY_ENTRIES).toEqual(['area-triangle', 'circle-area'])
  }, 60_000)
  test('every format has a template, and every template is in one of the skill’s formats', () => {
    expect([...new Set(TEMPLATES.map(t => t.format))].sort()).toEqual(['spotMistake', 'visual', 'word'])
  }, 60_000)
})

describe('G7 shapes (design §3, §7.2)', () => {
  test('cylinder, cone, pyramid and sphere volume; trapezoid area; box and cylinder surface area — and nothing else', () => {
    const asked = new Set(NOT_SPOT.map(i => `${i.geoOperands!.figure}.${i.geoOperands!.ask}`))
    expect([...asked].sort()).toEqual(['box.surfaceArea', 'cone.volume', 'cylinder.surfaceArea', 'cylinder.volume', 'pyramid.volume', 'sphere.volume', 'trapezoid.area'])
  }, 60_000)
  test('each shape occurs both pictured and in words', () => {
    for (const shape of ['box.surfaceArea', 'cone.volume', 'cylinder.surfaceArea', 'cylinder.volume', 'pyramid.volume', 'sphere.volume', 'trapezoid.area']) {
      const its = NOT_SPOT.filter(i => `${i.geoOperands!.figure}.${i.geoOperands!.ask}` === shape)
      expect([shape, its.some(i => i.format === 'visual'), its.some(i => i.format === 'word')]).toEqual([shape, true, true])
    }
  }, 60_000)
})

describe('G7 answer keys (≥ 500 seeds × n = 2–4)', () => {
  test('solve() matches the marked answer, which is graded correct', () => {
    for (const i of ALL) {
      const t = TEMPLATES.find(x => x.id === i.templateId)!
      const s = t.solve(i)
      expect(isCorrect(i, s), where(i)).toBe(true)
      if (i.answer.kind === 'choice') expect(s, where(i)).toBe(i.answer.choiceId)
    }
  }, 60_000)
  test('the key matches the reference: exact items exactly (≤ 2 places), π items the π-key rounding', () => {
    for (const i of NOT_SPOT) {
      const { v, pi } = exactValue(i)
      expect(keyValue(i), where(i)).toBe(geoKey(i.geoOperands!))
      if (pi) {
        expect(decText(D(keyValue(i))), where(i)).toBe(piRef(v, ...PI_KEY, i.geoOperands!.dims.roundPlaces))
      } else {
        expect((v.n * 100n) % v.d, `${where(i)}: more than 2 places`).toBe(0n)
        expect(decText(D(keyValue(i))), where(i)).toBe(text((v.n * 100n) / v.d, 2))
      }
    }
  }, 60_000)
  test('π items (cylinder, cone, sphere) ask a rounding with roundPlaces; exact items (pyramid, trapezoid, box) ask none', () => {
    for (const i of NOT_SPOT) {
      const p = i.geoOperands!.dims.roundPlaces
      if (isPi(i)) {
        expect([0, 1], where(i)).toContain(p)
        expect(i.prompt, where(i)).toMatch(p === 1 ? /Round to the nearest tenth\.$/ : /Round to the nearest whole number\.$/)
      } else {
        expect(p, where(i)).toBeUndefined()
        expect(i.prompt, where(i)).not.toMatch(/Round/)
      }
    }
    for (const fig of PI_FIGURES) {
      const places = new Set(NOT_SPOT.filter(i => i.geoOperands!.figure === fig).map(i => i.geoOperands!.dims.roundPlaces))
      expect([fig, [...places].sort()]).toEqual([fig, [0, 1]])
    }
  }, 60_000)
  test('π answers: the key is the π-key rounding, alsoAccept the 3.14 rounding exactly when they differ (Rulings G7, G24)', () => {
    const differ = new Map<string, number>()
    for (const i of NOT_SPOT.filter(isPi)) {
      const { v } = exactValue(i)
      const places = i.geoOperands!.dims.roundPlaces
      const pi = piRef(v, ...PI_KEY, places), p314 = piRef(v, ...PI_314, places)
      const k = roundedKeys(i.geoOperands!)!
      expect(decText(k.key), where(i)).toBe(pi)
      if (pi === p314) expect(k.alsoAccept, where(i)).toBeUndefined()
      else {
        expect(decText(k.alsoAccept!), where(i)).toBe(p314)
        differ.set(i.geoOperands!.figure, (differ.get(i.geoOperands!.figure) ?? 0) + 1)
      }
      if (i.answer.kind === 'decimal') expect(i.answer.alsoAccept?.map(decText), where(i)).toEqual(k.alsoAccept ? [decText(k.alsoAccept)] : undefined)
    }
    for (const fig of PI_FIGURES) expect([fig, (differ.get(fig) ?? 0) > 20]).toEqual([fig, true])
  }, 60_000)
  test('pressing π and rounding is right; so is 3.14; the unrounded value, or one rounded a place too far, is wrong and unknown', () => {
    let checked = 0
    for (const i of NOT_SPOT.filter(isPi)) {
      const t = asTyped(i)
      const { v } = exactValue(i)
      const places = i.geoOperands!.dims.roundPlaces
      expect(isCorrect(t, piRef(v, ...PI_KEY, places)), where(i)).toBe(true)
      expect(isCorrect(t, piRef(v, ...PI_314, places)), where(i)).toBe(true)
      const entries = [piRef(v, ...PI_KEY, places + 1, true), piRef(v, ...PI_KEY, places + 3, true), piRef(v, ...PI_314, places + 2, true),
        piRef(v, ...PI_KEY, places + 1), piRef(v, ...PI_314, places + 1)]
      for (const e of entries) {
        if (decNorm(parseDecimal(e)!).places <= places) continue
        expect(isCorrect(t, e), `${where(i)} typed ${e}`).toBe(false)
        expect(classifyError(t, e), `${where(i)} typed ${e}`).toBe('unknown')
        checked++
      }
    }
    expect(checked).toBeGreaterThan(3000)
  }, 60_000)
  test('exactRoundedAt covers the π solids (Ruling G23)', () => {
    const cone = { figure: 'cone', ask: 'volume', dims: { r: 2, h: 4, roundPlaces: 1 } }
    // 16π/3 = 16.755…; 16 × 3.14 ÷ 3 = 16.7466…
    expect(exactRoundedAt(cone, 2).map(decText)).toEqual(['16.76', '16.75'])
  }, 60_000)
  test('the pad is the decimal pad on every typed item (it never says "this one is whole")', () => {
    for (const i of NOT_SPOT.filter(x => x.answer.kind !== 'choice')) expect(i.answer.kind, where(i)).toBe('decimal')
  }, 60_000)
  test('choice items: labels distinct; every wrong tagged, never the key or the 3.14 value; typed, it classifies to its own tag', () => {
    let n = 0
    for (const i of NOT_SPOT.filter(x => x.choices)) {
      const k = isPi(i) ? roundedKeys(i.geoOperands!)! : { key: D(geoKey(i.geoOperands!)!) }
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
    expect(n).toBeGreaterThan(5000)
  }, 60_000)
  test('every tagged wrong (π key and 3.14 versions), typed, is graded wrong and classifies to its tag; one tag per value', () => {
    let n = 0
    for (const i of NOT_SPOT) {
      const t = asTyped(i)
      const pictured = i.visual !== undefined
      const ws = geoTypedWrongs(i.geoOperands!, pictured)
      expect(ws.length, where(i)).toBeGreaterThanOrEqual(geoWrongs(i.geoOperands!, pictured).length)
      expect(new Set(ws.map(w => w.value)).size, where(i)).toBe(ws.length)
      for (const w of ws) {
        expect(isCorrect(t, String(w.value)), `${where(i)} typed ${w.value}`).toBe(false)
        expect(classifyError(t, String(w.value)), `${where(i)} typed ${w.value}`).toBe(w.error)
        expect(placesOf(w.value) <= (isPi(i) ? i.geoOperands!.dims.roundPlaces : 2), `${where(i)} ${w.value}`).toBe(true)
        n++
      }
    }
    expect(n).toBeGreaterThan(20000)
  }, 60_000)
  test('choice and typed items both occur in every non-spot template', () => {
    for (const t of TEMPLATES.filter(x => x.format !== 'spotMistake')) {
      const its = ALL.filter(i => i.templateId === t.id)
      expect([t.id, its.some(i => i.answer.kind === 'decimal'), its.some(i => i.answer.kind === 'choice')]).toEqual([t.id, true, true])
    }
  }, 60_000)
})

describe('G7 tags (design §10, Rulings G12, G21)', () => {
  const tagOf = (op: { figure: string; ask: string; dims: Record<string, number> }, value: number, pictured = false) =>
    geoTypedWrongs(op, pictured).find(w => w.value === value)?.error
  const cone = { figure: 'cone', ask: 'volume', dims: { r: 3, h: 4, slant: 5, roundPlaces: 1 } }
  const pyramid = { figure: 'pyramid', ask: 'volume', dims: { s: 6, h: 4, slant: 5 } }
  test('the ⅓ dropped is formula (cone 36π = 113.1; pyramid 144); ½ for ⅓ is formula (cone 56.5, pyramid 72)', () => {
    expect(geoKey(cone)).toBe(37.7)
    expect(tagOf(cone, 113.1)).toBe('formula')
    expect(tagOf(cone, 56.5)).toBe('formula')
    expect(geoKey(pyramid)).toBe(48)
    expect(tagOf(pyramid, 144)).toBe('formula')
    expect(tagOf(pyramid, 72)).toBe('formula')
  }, 60_000)
  test('the area given for the volume is formula: the base (cone 9π = 28.3; pyramid 36; cylinder 9π); a sphere’s surface area', () => {
    expect(tagOf(cone, 28.3)).toBe('formula')
    expect(tagOf(pyramid, 36)).toBe('formula')
    const cyl = { figure: 'cylinder', ask: 'volume', dims: { r: 3, h: 5, roundPlaces: 1 } }
    expect(geoKey(cyl)).toBe(141.4)
    expect(tagOf(cyl, 28.3)).toBe('formula')
    const sphere = { figure: 'sphere', ask: 'volume', dims: { r: 6, roundPlaces: 1 } }
    expect(geoKey(sphere)).toBe(904.8)
    expect(tagOf(sphere, 452.4)).toBe('formula')
    // (4/3) dropped, πr³ = 678.6; the ⅓ dropped, 4πr³ = 2714.3.
    expect(tagOf(sphere, 678.6)).toBe('formula')
    expect(tagOf(sphere, 2714.3)).toBe('formula')
    // r³ as r × 3: (4/3)π × 18 = 75.4 (concept).
    expect(tagOf(sphere, 75.4)).toBe('concept')
  }, 60_000)
  test('the slanted height used for the height is formula, pictured or not (cone 15π = 47.1; pyramid 60)', () => {
    expect(tagOf(cone, 47.1)).toBe('formula')
    expect(tagOf(cone, 47.1, true)).toBe('formula')
    expect(tagOf(pyramid, 60)).toBe('formula')
    expect(tagOf(pyramid, 60, true)).toBe('formula')
  }, 60_000)
  test('radiusDiameterSwap covers the solids (formula), the shown measure’s swap first', () => {
    expect(radiusDiameterSwap(cone)).toEqual([{ value: 9.4, error: 'formula' }, { value: 150.8, error: 'formula' }])
    expect(radiusDiameterSwap({ figure: 'cone', ask: 'volume', dims: { d: 6, h: 4, roundPlaces: 1 } })).toEqual([{ value: 150.8, error: 'formula' }, { value: 9.4, error: 'formula' }])
    const cyl = { figure: 'cylinder', ask: 'volume', dims: { r: 3, h: 5, roundPlaces: 1 } }
    expect(radiusDiameterSwap(cyl)).toEqual([{ value: 35.3, error: 'formula' }, { value: 565.5, error: 'formula' }])
    for (const w of radiusDiameterSwap(cyl)) expect(tagOf(cyl, w.value)).toBe('formula')
  }, 60_000)
  test('surface area given for the volume and the reverse are formula (cylinder r = 3, h = 5: 48π = 150.8 and 45π = 141.4)', () => {
    const v = { figure: 'cylinder', ask: 'volume', dims: { r: 3, h: 5, roundPlaces: 1 } }
    const sa = { figure: 'cylinder', ask: 'surfaceArea', dims: { r: 3, h: 5, roundPlaces: 1 } }
    expect(geoKey(sa)).toBe(150.8)
    expect(tagOf(v, 150.8)).toBe('formula')
    expect(tagOf(sa, 141.4)).toBe('formula')
    // One end only (39π = 122.5) or the side only (30π = 94.2): a piece missed.
    expect(tagOf(sa, 122.5)).toBe('lostTrack')
    expect(tagOf(sa, 94.2)).toBe('lostTrack')
    const box = { figure: 'box', ask: 'surfaceArea', dims: { l: 4, w: 3, h: 2 } }
    expect(geoKey(box)).toBe(52)
    expect(tagOf(box, 24)).toBe('formula')
  }, 60_000)
  test('sides added where the formula multiplies are formula (Ruling G12): box l + w + h, trapezoid a + b + h', () => {
    expect(tagOf({ figure: 'box', ask: 'surfaceArea', dims: { l: 4, w: 3, h: 2 } }, 9)).toBe('formula')
    expect(tagOf({ figure: 'trapezoid', ask: 'area', dims: { a: 6, b: 10, h: 3 } }, 19)).toBe('formula')
  }, 60_000)
  test('trapezoid: the ½ dropped and the slant for the height are formula; the slant read for a base is misread only on a picture', () => {
    const trap = { figure: 'trapezoid', ask: 'area', dims: { a: 6, b: 10, h: 4, slant: 5 } }
    expect(geoKey(trap)).toBe(32)
    expect(tagOf(trap, 64)).toBe('formula')
    expect(tagOf(trap, 40)).toBe('formula')
    expect(tagOf(trap, 30, true)).toBe('misread')
    expect(tagOf(trap, 30, false)).toBe('formula')
  }, 60_000)
  test('misread only on pictured items; no item without a picture carries it, typed or as a choice', () => {
    let typed = 0
    for (const i of NOT_SPOT) {
      if (i.visual !== undefined) continue
      for (const c of i.choices ?? []) expect(c.error, `${where(i)} ${c.label}`).not.toBe('misread')
      for (const w of geoTypedWrongs(i.geoOperands!, true)) {
        expect(classifyError(asTyped(i), String(w.value)), `${where(i)} typed ${w.value}`).not.toBe('misread')
        typed++
      }
    }
    expect(typed).toBeGreaterThan(5000)
  }, 60_000)
})

describe('G7 ranges (design §7.2: one place at most in given lengths; whole radii ≤ 20 or one place)', () => {
  test('every given length has at most one place; a radius is ≤ 20, a diameter ≤ 40', () => {
    for (const i of NOT_SPOT) {
      const d = i.geoOperands!.dims
      for (const [k, v] of Object.entries(d)) if (k !== 'roundPlaces') expect([k, v > 0 && placesOf(v) <= 1], where(i)).toEqual([k, true])
      if (d.r !== undefined) expect(d.r <= 20, where(i)).toBe(true)
      if (d.d !== undefined) expect(d.d <= 40, where(i)).toBe(true)
      if (isPi(i)) expect((d.r === undefined) !== (d.d === undefined), where(i)).toBe(true)
    }
  }, 60_000)
  test('one-place lengths occur; radius and diameter both occur on the round solids', () => {
    expect(NOT_SPOT.some(i => Object.entries(i.geoOperands!.dims).some(([k, v]) => k !== 'roundPlaces' && placesOf(v) === 1))).toBe(true)
    for (const fig of PI_FIGURES) {
      const its = NOT_SPOT.filter(i => i.geoOperands!.figure === fig)
      expect([fig, its.some(i => i.geoOperands!.dims.r !== undefined), its.some(i => i.geoOperands!.dims.d !== undefined)]).toEqual([fig, true, true])
    }
  }, 60_000)
  test('a slanted height is longer than the height; a trapezoid’s top is shorter than its bottom', () => {
    for (const i of NOT_SPOT) {
      const d = i.geoOperands!.dims
      if (d.slant !== undefined) expect(d.slant > d.h, where(i)).toBe(true)
      if (i.geoOperands!.figure === 'trapezoid') expect(d.a < d.b, where(i)).toBe(true)
    }
    expect(NOT_SPOT.filter(i => i.geoOperands!.dims.slant !== undefined).length).toBeGreaterThan(500)
  }, 60_000)
})

describe('G7 wording and pictures', () => {
  test('no prompt contains the formula ("=", "×", "²", "³", "⅓", "½", "/3", or π next to a letter)', () => {
    for (const i of ALL) {
      expect(i.prompt, where(i)).not.toMatch(/[=×²³⅓½]|\/3/)
      expect(i.prompt, where(i)).not.toMatch(/π\s?[A-Za-z]|(^|[^A-Za-z])[A-Za-z]{1,2}\s?π/)
      // π appears only in a spot-the-mistake item's "using 3.14 for π".
      if (/π/.test(i.prompt)) expect(i.prompt, where(i)).toMatch(/using 3\.14 for π/)
    }
  }, 60_000)
  test('every item names its shape in words', () => {
    const word: Record<string, RegExp> = { cylinder: /cylinder/, cone: /cone/, sphere: /sphere/, pyramid: /pyramid/, trapezoid: /trapezoid/, box: /box/ }
    for (const i of NOT_SPOT) expect(i.prompt, where(i)).toMatch(word[i.geoOperands!.figure])
  }, 60_000)
  test('prompts ≤ 40 words, sentence case, no exclamation marks; read-aloud speaks words, not symbols', () => {
    for (const i of ALL) {
      expect(i.prompt.split(/\s+/).length, where(i)).toBeLessThanOrEqual(40)
      expect(i.prompt, where(i)).toMatch(/^[A-Z]/)
      expect(i.prompt, where(i)).not.toMatch(/!/)
      expectSpeakClean(i.speak)
      expect(i.speak, where(i)).not.toMatch(/[²³π√½⅓]/)
      expect(i.speak, where(i)).not.toMatch(/\d/)
    }
  }, 60_000)
  test('every item names its unit: volumes in cubic units, areas in square units', () => {
    for (const i of NOT_SPOT) {
      const unit = '(feet|inches|yards|meters|centimeters)'
      expect(i.prompt, where(i)).toMatch(new RegExp(i.geoOperands!.ask === 'volume' ? `cubic ${unit}` : `square ${unit}`))
    }
  }, 60_000)
  test('visual items draw a solid (or a trapezoid) labelled as in geoOperands; the prompt has no number; notToScale exactly when !drawnToScale', () => {
    const visual = NOT_SPOT.filter(i => i.format === 'visual')
    expect(visual.length).toBeGreaterThan(5000)
    let toScale = 0, captioned = 0
    for (const i of visual) {
      const v = i.visual as GeometryVisual
      const { figure, dims: d } = i.geoOperands!
      if (figure === 'trapezoid') {
        expect(v.kind === 'shape2d' && v.shape, where(i)).toBe('trapezoid')
        if (v.kind !== 'shape2d') continue
        expect([parseFloat(v.labels.top!), parseFloat(v.labels.bottom!), parseFloat(v.labels.height!)], where(i)).toEqual([d.a, d.b, d.h])
        expect(v.labels.slant === undefined ? undefined : parseFloat(v.labels.slant), where(i)).toBe(d.slant)
      } else {
        expect(v.kind === 'solid' && v.solid, where(i)).toBe(figure)
        if (v.kind !== 'solid') continue
        const l = v.labels
        if (PI_FIGURES.includes(figure)) {
          expect(l.radius === undefined ? parseFloat(l.diameter!) : parseFloat(l.radius), where(i)).toBe(d.r ?? d.d)
          expect(l.radius !== undefined, where(i)).toBe(d.r !== undefined)
        }
        if (figure === 'pyramid') expect([parseFloat(l.length!), parseFloat(l.width!)], where(i)).toEqual([d.s, d.s])
        if (figure === 'box') expect([parseFloat(l.length!), parseFloat(l.width!)], where(i)).toEqual([d.l, d.w])
        if (d.h !== undefined) expect(parseFloat(l.height!), where(i)).toBe(d.h)
        expect(l.slant === undefined ? undefined : parseFloat(l.slant), where(i)).toBe(d.slant)
      }
      expect(v.notToScale === true, where(i)).toBe(!drawnToScale(v))
      if (v.notToScale) captioned++; else toScale++
      expect(i.prompt.replace(/Round to the nearest (tenth|whole number)\.$/, ''), where(i)).not.toMatch(/\d/)
      expect(i.speak, where(i)).toBe(speakPrompt(i.prompt))
      for (const n of printedNumbers(v)) expect(i.speak, where(i)).not.toContain(String(n))
    }
    expect(toScale).toBeGreaterThan(2000)
    expect(captioned).toBeGreaterThan(100)
  }, 60_000)
  test('word items have no picture and give every number in words the reference uses', () => {
    for (const i of NOT_SPOT.filter(x => x.format === 'word')) {
      expect(i.visual, where(i)).toBeUndefined()
      const nums = (i.prompt.match(/\d+(\.\d+)?/g) ?? []).map(Number)
      for (const [k, v] of Object.entries(i.geoOperands!.dims)) if (k !== 'roundPlaces') expect(nums, `${where(i)} ${k}`).toContain(v)
    }
  }, 60_000)
  test('adult contexts: a water heater, a paint can, a grain silo, a traffic cone, a tent, a ball, a gift box, a trough, a planter, a ramp', () => {
    const words = ALL.map(i => i.prompt).join(' ')
    for (const thing of ['water heater', 'paint can', 'grain silo', 'traffic cone', 'tent', 'ball', 'gift box', 'trough', 'planter', 'ramp']) expect([thing, words.includes(thing)]).toEqual([thing, true])
    for (const i of ALL) expect(i.prompt, where(i)).not.toMatch(/\byou\b|candy|toy|game/i)
  }, 60_000)
})

describe('drawnToScale: cone and pyramid slants, trapezoid legs (Ruling G11 follow-up, Task G7)', () => {
  const cone = (labels: Record<string, string>): GeometryVisual => ({ kind: 'solid', solid: 'cone', labels })
  const pyr = (labels: Record<string, string>): GeometryVisual => ({ kind: 'solid', solid: 'pyramid', labels })
  const trap = (labels: Record<string, string>): GeometryVisual => ({ kind: 'shape2d', shape: 'trapezoid', labels })
  test('a cone’s slant is to scale within 15% of √(r² + h²)', () => {
    expect(drawnToScale(cone({ radius: '5 in', height: '12 in' }))).toBe(true)
    expect(drawnToScale(cone({ radius: '5 in', height: '12 in', slant: '13 in' }))).toBe(true)
    expect(drawnToScale(cone({ diameter: '10 in', height: '12 in', slant: '13 in' }))).toBe(true)
    expect(drawnToScale(cone({ radius: '5 in', height: '12 in', slant: '20 in' }))).toBe(false)
    expect(drawnToScale(cone({ radius: '5 in', height: '12 in', slant: '13 ft' }))).toBe(false)
  }, 60_000)
  test('a pyramid’s slant is to scale within 15% of √(h² + (side ÷ 2)²)', () => {
    expect(drawnToScale(pyr({ length: '8 ft', width: '8 ft', height: '8 ft', slant: '8.9 ft' }))).toBe(true)
    expect(drawnToScale(pyr({ length: '8 ft', width: '8 ft', height: '8 ft', slant: '12 ft' }))).toBe(false)
  }, 60_000)
  test('a trapezoid’s legs are to scale within 15% of the legs drawn (0.4 and 0.6 of bottom − top across)', () => {
    // bottom 10, top 6, height 4: right leg √(2.4² + 4²) = 4.66, left leg √(1.6² + 4²) = 4.31.
    expect(drawnToScale(trap({ top: '6 ft', bottom: '10 ft', height: '4 ft', slant: '4.7 ft' }))).toBe(true)
    expect(drawnToScale(trap({ top: '6 ft', bottom: '10 ft', height: '4 ft', side: '4.3 ft' }))).toBe(true)
    expect(drawnToScale(trap({ top: '6 ft', bottom: '10 ft', height: '4 ft', slant: '6 ft' }))).toBe(false)
  }, 60_000)
})

describe('G7 spot-the-mistake', () => {
  const spots = ALL.filter(isSpot)
  const lines = (i: Item): string[] => (i.visual as { lines: string[] }).lines
  test('two spot templates (a cone with π = 3.14, a trapezoid); each line is the mistake in some items; distinct lines', () => {
    expect(TEMPLATES.filter(t => t.format === 'spotMistake').map(t => t.id).sort()).toEqual(['formula-sheet.spotMistake.cone', 'formula-sheet.spotMistake.trapezoid'])
    for (const id of ['formula-sheet.spotMistake.cone', 'formula-sheet.spotMistake.trapezoid']) {
      const its = spots.filter(i => i.templateId === id)
      expect([id, [...new Set(its.map(i => (i.answer as { choiceId: string }).choiceId))].sort()]).toEqual([id, ['line1', 'line2', 'line3']])
      for (const i of its) {
        expect(lines(i), where(i)).toHaveLength(3)
        expect(i.choices!.length, where(i)).toBe(3)
        expect(new Set(lines(i)).size, where(i)).toBe(3)
      }
    }
  }, 60_000)
  test('Ruling G22: the cone’s lines use π = 3.14 exactly, the prompt says so, and no rounding is asked', () => {
    for (const i of spots.filter(x => x.templateId === 'formula-sheet.spotMistake.cone')) {
      expect(i.prompt, where(i)).toMatch(/using 3\.14 for π/)
      expect(i.prompt, where(i)).not.toMatch(/Round/)
      expect(lines(i).join(' '), where(i)).toMatch(/3\.14 ×/)
    }
  }, 60_000)
  test('the cone’s mistakes include the ⅓ dropped; the trapezoid’s the slanted side used for the height', () => {
    const cone = spots.filter(x => x.templateId === 'formula-sheet.spotMistake.cone' && (x.answer as { choiceId: string }).choiceId === 'line3')
    expect(cone.some(i => !/÷/.test(lines(i)[2]))).toBe(true)
    const trap = spots.filter(x => x.templateId === 'formula-sheet.spotMistake.trapezoid' && (x.answer as { choiceId: string }).choiceId === 'line2')
    expect(trap.length).toBeGreaterThan(100)
  }, 60_000)
})
