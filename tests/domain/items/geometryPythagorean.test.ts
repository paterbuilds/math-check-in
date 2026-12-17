import { describe, expect, test } from 'vitest'
import { isCorrect, parseDecimal } from '../../../src/domain/answers'
import { classifyError } from '../../../src/domain/errors/classify'
import { decText } from '../../../src/domain/decimals'
import { createRng } from '../../../src/domain/rng'
import { SKILLS } from '../../../src/domain/skillmap'
import { GEOMETRY_ENTRIES, GEOMETRY_SKILLS } from '../../../src/domain/skillmap/geometry'
import { instantiate, templatesFor } from '../../../src/domain/items/generator'
import type { ItemTemplate } from '../../../src/domain/items/generator'
import { registerAllTemplates } from '../../../src/domain/items'
import { speakPrompt } from '../../../src/domain/items/exponentCommon'
import { exactRoundedAt, geoKey, geoTypedWrongs, geoWrongs, roundedKeys } from '../../../src/domain/items/geometry/geoCommon'
import { drawnToScale } from '../../../src/domain/items/geometry/scale'
import type { GeometryVisual, Item } from '../../../src/domain/types'
import { printedNumbers } from '../../helpers/pictureCues'
import { expectSpeakClean } from '../../helpers/speakClean'

registerAllTemplates()

/**
 * Stage 5 Task G8: pythagorean (design §7.2, §8.4, §10). Calculator on (√ and x²); the formula sheet is open. Whole legs
 * ≤ 30; whole triples (3-4-5, 5-12-13, 8-15-17, 7-24-25 and multiples) are exact, every other answer is a non-whole
 * square root rounded to the nearest tenth. Both the long side and a short side are asked.
 */
const SKILL = 'pythagorean'
const TEMPLATES: ItemTemplate[] = templatesFor(SKILL)
const build = (t: ItemTemplate, seed: number, n: 2 | 3 | 4): Item => instantiate(t, createRng(seed), seed, n)
/** 500 seeds × n = 2, 3, 4 of every template. */
const ALL: Item[] = TEMPLATES.flatMap(t => [2, 3, 4].flatMap(n => Array.from({ length: 500 }, (_, i) => build(t, i + 1, n as 2 | 3 | 4))))
const where = (i: Item): string => `${i.templateId} seed ${i.seed}: ${i.prompt}`
const num = (label: string): number => Number(label.replace(/,/g, ''))
const placesOf = (n: number): number => (String(n).split('.')[1] ?? '').length
const isRounded = (i: Item): boolean => i.geoOperands!.dims.roundPlaces !== undefined
const LOOP = 60_000

/** The marked answer's value. */
const keyValue = (i: Item): number => {
  const a = i.answer
  if (a.kind === 'decimal') return Number(decText({ units: a.units, places: a.places }))
  if (a.kind !== 'choice') throw new Error(`${where(i)}: answer kind ${a.kind}`)
  return num(i.choices!.find(c => c.id === a.choiceId)!.label)
}
/** The item typed, with its key. */
const asTyped = (i: Item): Item => {
  const k = parseDecimal(String(geoKey(i.geoOperands!)))!
  return { ...i, choices: undefined, answer: { kind: 'decimal', units: k.units, places: k.places } }
}

// ---------- an independent reference, on BigInt ----------

/** ⌊√n⌋ by Newton's method on BigInt. */
function bigSqrt(n: bigint): bigint {
  if (n < 2n) return n
  let x = n, y = (x + 1n) / 2n
  while (y < x) { x = y; y = (x + n / x) / 2n }
  return x
}
/** The number under the root: a² + b² for the long side, c² − a² for a short side. */
function underRoot(i: Item): number {
  const { ask, dims: d } = i.geoOperands!
  return ask === 'hypotenuse' ? d.a * d.a + d.b * d.b : d.c * d.c - d.a * d.a
}
const isSquare = (n: number): boolean => bigSqrt(BigInt(n)) ** 2n === BigInt(n)
/** √n to `to` places: cut off, or rounded half-up. */
function rootRef(n: number, to: number, cut = false): string {
  const scaled = BigInt(n) * 10n ** BigInt(2 * to)
  const k = bigSqrt(scaled)
  const q = !cut && 4n * scaled >= (2n * k + 1n) ** 2n ? k + 1n : k
  const s = q.toString().padStart(to + 1, '0')
  return decText(parseDecimal(to === 0 ? s : `${s.slice(0, -to)}.${s.slice(-to)}`)!)
}
/** Whole triples with legs ≤ 30: the four base triples and their multiples. */
const TRIPLES = new Set<string>()
for (const [p, q, r] of [[3, 4, 5], [5, 12, 13], [8, 15, 17], [7, 24, 25]]) {
  for (let k = 1; k * q <= 30; k++) { TRIPLES.add(`${k * p},${k * q},${k * r}`); TRIPLES.add(`${k * q},${k * p},${k * r}`) }
}
/** The item's triangle: its two legs and its long side (the asked side from the key when exact). */
function sides(i: Item): [number, number, number] {
  const { ask, dims: d } = i.geoOperands!
  return ask === 'hypotenuse' ? [d.a, d.b, Math.sqrt(underRoot(i))] : [d.a, Math.sqrt(underRoot(i)), d.c]
}

describe('G8 skill row (design §7.2)', () => {
  test('pythagorean as in the design table; calculator on; formula sheet on', () => {
    const row = GEOMETRY_SKILLS.find(s => s.id === SKILL)!
    const { id, strand, name, prereqs, formats, calculator, formulaSheet } = row
    expect({ id, strand, name, prereqs, formats, calculator, formulaSheet }).toEqual({
      id: SKILL, strand: 'geometry', name: 'Pythagorean theorem', prereqs: ['area-rect', 'sqrt'],
      formats: ['visual', 'symbolic', 'word'], calculator: true, formulaSheet: true,
    })
    expect(SKILLS).toContain(row)
  })
  test('GEOMETRY_ENTRIES is area-triangle, circle-area and pythagorean (design §7.2: three clusters)', () => {
    expect(GEOMETRY_ENTRIES).toEqual(['area-triangle', 'circle-area', 'pythagorean'])
  })
  test('every format has a template', () => {
    expect([...new Set(TEMPLATES.map(t => t.format))].sort()).toEqual(['symbolic', 'visual', 'word'])
  })
  test('each format asks both the long side and a short side', () => {
    for (const f of ['visual', 'symbolic', 'word']) {
      const asks = new Set(ALL.filter(i => i.format === f).map(i => i.geoOperands!.ask))
      expect([f, [...asks].sort()]).toEqual([f, ['hypotenuse', 'leg']])
    }
  }, LOOP)
})

describe('G8 answer keys (≥ 500 seeds × n = 2–4)', () => {
  test('solve() matches the marked answer, which is graded correct', () => {
    for (const i of ALL) {
      const t = TEMPLATES.find(x => x.id === i.templateId)!
      const s = t.solve(i)
      expect(isCorrect(i, s), where(i)).toBe(true)
      if (i.answer.kind === 'choice') expect(s, where(i)).toBe(i.answer.choiceId)
    }
  }, LOOP)
  test('a whole triple is exact and asks no rounding; anything else is √ rounded half-up to the tenth, with no alsoAccept', () => {
    for (const i of ALL) {
      const n = underRoot(i)
      expect(keyValue(i), where(i)).toBe(geoKey(i.geoOperands!))
      if (isSquare(n)) {
        expect(isRounded(i), where(i)).toBe(false)
        expect(i.prompt, where(i)).not.toMatch(/Round/)
        expect(keyValue(i), where(i)).toBe(Number(bigSqrt(BigInt(n))))
        expect(TRIPLES.has(sides(i).join(',')), where(i)).toBe(true)
      } else {
        expect(i.geoOperands!.dims.roundPlaces, where(i)).toBe(1)
        expect(i.prompt, where(i)).toMatch(/Round to the nearest tenth\.$/)
        expect(decText(parseDecimal(String(keyValue(i)))!), where(i)).toBe(rootRef(n, 1))
        expect(roundedKeys(i.geoOperands!)!.alsoAccept, where(i)).toBeUndefined()
        if (i.answer.kind === 'decimal') expect(i.answer.alsoAccept, where(i)).toBeUndefined()
      }
    }
  }, LOOP)
  test('triples and non-triples both occur in every template, and every base triple occurs', () => {
    for (const t of TEMPLATES) {
      const its = ALL.filter(i => i.templateId === t.id)
      const exact = its.filter(i => !isRounded(i)).length / its.length
      expect([t.id, exact > 0.2 && exact < 0.8], `${t.id}: ${exact}`).toEqual([t.id, true])
    }
    const bases = new Set(ALL.filter(i => !isRounded(i)).map(i => {
      const [a, b, c] = sides(i)
      const g = [2, 3, 4, 5, 6, 7].reverse().find(k => a % k === 0 && b % k === 0 && c % k === 0) ?? 1
      return [a / g, b / g].sort((x, y) => x - y).join('-')
    }))
    expect([...bases].sort()).toEqual(['3-4', '5-12', '7-24', '8-15'])
  }, LOOP)
  test('pinned: legs 4 and 6 give √52 → 7.2; legs 6 and 8 give 10 exactly; long side 13 and leg 5 give 12; 10 and 3 give √91 → 9.5', () => {
    expect(geoKey({ figure: 'rightTriangle', ask: 'hypotenuse', dims: { a: 4, b: 6, roundPlaces: 1 } })).toBe(7.2)
    expect(geoKey({ figure: 'rightTriangle', ask: 'hypotenuse', dims: { a: 6, b: 8 } })).toBe(10)
    expect(geoKey({ figure: 'rightTriangle', ask: 'leg', dims: { a: 5, c: 13 } })).toBe(12)
    expect(geoKey({ figure: 'rightTriangle', ask: 'leg', dims: { a: 3, c: 10, roundPlaces: 1 } })).toBe(9.5)
    // A non-triple asked without a rounding has no exact key.
    expect(geoKey({ figure: 'rightTriangle', ask: 'hypotenuse', dims: { a: 4, b: 6 } })).toBeNull()
    expect(roundedKeys({ figure: 'rightTriangle', ask: 'hypotenuse', dims: { a: 4, b: 6, roundPlaces: 1 } })).toEqual({ key: { units: 72, places: 1 } })
    expect(exactRoundedAt({ figure: 'rightTriangle', ask: 'hypotenuse', dims: { a: 4, b: 6, roundPlaces: 1 } }, 2).map(decText)).toEqual(['7.21'])
    expect(exactRoundedAt({ figure: 'rightTriangle', ask: 'leg', dims: { a: 3, c: 10, roundPlaces: 1 } }, 3).map(decText)).toEqual(['9.539'])
  })
  test('the unrounded root, cut or rounded to more places than asked, is graded wrong and classified unknown (Rulings G5, G23)', () => {
    let checked = 0
    for (const i of ALL.filter(isRounded)) {
      const t = asTyped(i)
      const n = underRoot(i)
      expect(isCorrect(t, rootRef(n, 1)), where(i)).toBe(true)
      for (const e of [rootRef(n, 2, true), rootRef(n, 4, true), rootRef(n, 2), rootRef(n, 3), rootRef(n, 6, true)]) {
        if (placesOf(Number(e)) <= 1) continue
        expect(isCorrect(t, e), `${where(i)} typed ${e}`).toBe(false)
        expect(classifyError(t, e), `${where(i)} typed ${e}`).toBe('unknown')
        checked++
      }
    }
    expect(checked).toBeGreaterThan(5000)
  }, LOOP)
  test('the pad is the decimal pad on every typed item (it never says "this one is whole")', () => {
    for (const i of ALL.filter(x => x.answer.kind !== 'choice')) expect(i.answer.kind, where(i)).toBe('decimal')
  }, LOOP)
  test('Ruling G27 amended: every item is typed on the decimal pad (no choices: a choice set would be guessed by its form)', () => {
    for (const i of ALL) {
      expect(i.choices, where(i)).toBeUndefined()
      expect(i.answer.kind, where(i)).toBe('decimal')
    }
  }, LOOP)
  test('every tagged wrong, typed, is graded wrong and classifies to its tag; one tag per value; at most one place', () => {
    let n = 0
    for (const i of ALL) {
      const t = asTyped(i)
      const pictured = i.visual !== undefined
      const ws = geoTypedWrongs(i.geoOperands!, pictured)
      expect(ws, where(i)).toEqual(geoWrongs(i.geoOperands!, pictured))
      expect(new Set(ws.map(w => w.value)).size, where(i)).toBe(ws.length)
      for (const w of ws) {
        expect(isCorrect(t, String(w.value)), `${where(i)} typed ${w.value}`).toBe(false)
        expect(classifyError(t, String(w.value)), `${where(i)} typed ${w.value}`).toBe(w.error)
        expect(placesOf(w.value) <= 1, `${where(i)} ${w.value}`).toBe(true)
        n++
      }
    }
    expect(n).toBeGreaterThan(20000)
  }, LOOP)
  test('a wrong root typed unrounded keeps its tag (the √ of the legs subtracted, typed 10.909)', () => {
    // A rounded item: legs 4 and 6 (√52 → 7.2); the squares subtracted, √(36 − 16) = √20 = 4.472… → 4.5.
    const item: Item = {
      id: 'p', skillId: SKILL, format: 'symbolic', prompt: '', speak: '', seed: 1, templateId: 'p',
      answer: { kind: 'decimal', units: 72, places: 1 }, geoOperands: { figure: 'rightTriangle', ask: 'hypotenuse', dims: { a: 4, b: 6, roundPlaces: 1 } },
    }
    expect(classifyError(item, '4.472')).toBe('concept')
    expect(classifyError(item, '4.5')).toBe('concept')
    // On an exact item (legs 5 and 12, key 13) a typed root with more places is read to the tenth: √119 = 10.908… → 10.9.
    const exact: Item = { ...item, answer: { kind: 'decimal', units: 13, places: 0 }, geoOperands: { figure: 'rightTriangle', ask: 'hypotenuse', dims: { a: 5, b: 12 } } }
    expect(classifyError(exact, '10.9')).toBe('concept')
    expect(classifyError(exact, '10.91')).toBe('concept')
    expect(classifyError(exact, '13.0')).not.toBe('concept')
  })
  test('G8 fix round 1: the key is never a given length, and copying one or swapping + and − is never graded right', () => {
    let n = 0
    for (const i of ALL) {
      const t = asTyped(i)
      const { ask, dims: d } = i.geoOperands!
      const given = ask === 'hypotenuse' ? [d.a, d.b] : [d.a, d.c]
      for (const g of given) {
        expect(keyValue(i), `${where(i)} given ${g}`).not.toBe(g)
        expect(isCorrect(t, String(g)), `${where(i)} typed ${g}`).toBe(false)
      }
      const swap = ask === 'hypotenuse' ? Math.abs(d.a * d.a - d.b * d.b) : d.c * d.c + d.a * d.a
      if (swap > 0) {
        for (const e of [rootRef(swap, 1), rootRef(swap, 0), rootRef(swap, 3)]) expect(isCorrect(t, e), `${where(i)} swap typed ${e}`).toBe(false)
        n++
      }
    }
    expect(n).toBeGreaterThan(8000)
  }, LOOP)
  test('a length of one takes the singular unit ("1 foot"), and no prompt says "1 feet"', () => {
    for (const i of ALL) expect(i.prompt, where(i)).not.toMatch(/\b1 (feet|inches|yards|meters|centimeters)\b/)
  }, LOOP)
})

describe('G8 tags (design §10, Ruling G12)', () => {
  const tagOf = (op: { figure: string; ask: string; dims: Record<string, number> }, value: number, pictured = false) =>
    geoTypedWrongs(op, pictured).find(w => w.value === value)?.error
  const hyp = { figure: 'rightTriangle', ask: 'hypotenuse', dims: { a: 5, b: 12 } }
  const leg = { figure: 'rightTriangle', ask: 'leg', dims: { a: 5, c: 13 } }
  test('a² + b² without the root and the legs added are formula (5, 12: 169 and 17)', () => {
    expect(geoKey(hyp)).toBe(13)
    expect(tagOf(hyp, 169)).toBe('formula')
    expect(tagOf(hyp, 17)).toBe('formula')
  })
  test('a short side: c² − a² without the root and c − a are formula (13, 5: 144 and 8)', () => {
    expect(geoKey(leg)).toBe(12)
    expect(tagOf(leg, 144)).toBe('formula')
    expect(tagOf(leg, 8)).toBe('formula')
  })
  test('subtracted where it should add, or added where it should subtract, is concept (√119 = 10.9; √194 = 13.9)', () => {
    expect(tagOf(hyp, 10.9)).toBe('concept')
    expect(tagOf(leg, 13.9)).toBe('concept')
  })
  test('a side squared as side × 2 is concept (2 × 5 + 2 × 12 = 34, √34 = 5.8; 2 × 13 − 2 × 5 = 16, √16 = 4)', () => {
    expect(tagOf(hyp, 5.8)).toBe('concept')
    expect(tagOf(leg, 4)).toBe('concept')
    // One square done as × 2: √(2 × 5 + 144) = √154 → 12.4; √(25 + 24) = 7; √(169 − 10) = √159 → 12.6.
    expect(tagOf(hyp, 12.4)).toBe('concept')
    expect(tagOf(hyp, 7)).toBe('concept')
    expect(tagOf(leg, 12.6)).toBe('concept')
  })
  test('a side label given for the asked side is misread on a picture, and not offered in words', () => {
    expect(tagOf(hyp, 12, true)).toBe('misread')
    expect(tagOf(hyp, 12, false)).toBeUndefined()
    expect(tagOf(leg, 13, true)).toBe('misread')
    expect(tagOf(leg, 5, true)).toBe('misread')
    expect(tagOf(leg, 13, false)).toBeUndefined()
  })
  test('rounded items round their root wrongs to the tenth as the key is (legs 4 and 6: √20 = 4.5 concept, √20 by 2s too)', () => {
    const r = { figure: 'rightTriangle', ask: 'hypotenuse', dims: { a: 4, b: 6, roundPlaces: 1 } }
    expect(tagOf(r, 52)).toBe('formula')
    expect(tagOf(r, 10)).toBe('formula')
    expect(tagOf(r, 4.5)).toBe('concept')
  })
  test('misread only on pictured items; no item without a picture carries it when typed', () => {
    let typed = 0
    for (const i of ALL) {
      if (i.visual !== undefined) continue
      for (const w of geoTypedWrongs(i.geoOperands!, true)) {
        expect(classifyError(asTyped(i), String(w.value)), `${where(i)} typed ${w.value}`).not.toBe('misread')
        typed++
      }
    }
    expect(typed).toBeGreaterThan(5000)
  }, LOOP)
})

describe('G8 ranges (design §7.2: whole legs ≤ 30)', () => {
  test('every given length is whole; both legs are ≤ 30; the long side is the longest', () => {
    for (const i of ALL) {
      const d = i.geoOperands!.dims
      for (const [k, v] of Object.entries(d)) if (k !== 'roundPlaces') expect([k, Number.isInteger(v) && v > 0], where(i)).toEqual([k, true])
      const [a, b, c] = sides(i)
      expect(a <= 30 && b <= 30, where(i)).toBe(true)
      expect(c > a && c > b, where(i)).toBe(true)
    }
  }, LOOP)
})

describe('G8 wording and pictures', () => {
  test('no prompt prints the formula or a lone unit letter ("a² + b²", "²", "=", "√", "m²")', () => {
    for (const i of ALL) {
      expect(i.prompt, where(i)).not.toMatch(/[=²³√]|a\s*\+\s*b|\b[a-z]{1,2}²/)
    }
  }, LOOP)
  test('prompts ≤ 40 words, sentence case, no exclamation marks; read-aloud speaks words, not symbols', () => {
    for (const i of ALL) {
      expect(i.prompt.split(/\s+/).length, where(i)).toBeLessThanOrEqual(40)
      expect(i.prompt, where(i)).toMatch(/^[A-Z]/)
      expect(i.prompt, where(i)).not.toMatch(/!/)
      expectSpeakClean(i.speak)
      expect(i.speak, where(i)).not.toMatch(/[²³π√½⅓]/)
      expect(i.speak, where(i)).not.toMatch(/\d/)
    }
  }, LOOP)
  test('every item names its unit', () => {
    for (const i of ALL) expect(i.prompt, where(i)).toMatch(/in (feet|inches|yards|meters|centimeters)\b|How many (feet|inches|yards|meters|centimeters)\b/)
  }, LOOP)
  test('visual items draw a right triangle labelled as in geoOperands, the asked side "?"; the prompt has no number; notToScale exactly when !drawnToScale', () => {
    const visual = ALL.filter(i => i.format === 'visual')
    let toScale = 0, captioned = 0
    for (const i of visual) {
      const v = i.visual as GeometryVisual
      expect(v.kind === 'shape2d' && v.shape, where(i)).toBe('rightTriangle')
      if (v.kind !== 'shape2d') continue
      const { ask, dims: d } = i.geoOperands!
      const l = v.labels
      const given = [l.legA, l.legB, l.hyp].filter(s => s !== '?').map(s => parseFloat(s!)).sort((x, y) => x - y)
      expect([l.legA, l.legB, l.hyp].filter(s => s === '?').length, where(i)).toBe(1)
      expect(given, where(i)).toEqual((ask === 'hypotenuse' ? [d.a, d.b] : [d.a, d.c]).sort((x, y) => x - y))
      expect(l.hyp === '?', where(i)).toBe(ask === 'hypotenuse')
      expect(v.notToScale === true, where(i)).toBe(!drawnToScale(v))
      if (v.notToScale) captioned++; else toScale++
      expect(i.prompt, where(i)).not.toMatch(/\d/)
      expect(i.speak, where(i)).toBe(speakPrompt(i.prompt))
      for (const n of printedNumbers(v)) expect(i.speak, where(i)).not.toContain(String(n))
    }
    expect(toScale).toBeGreaterThan(1000)
    expect(captioned).toBeGreaterThan(100)
  }, LOOP)
  test('symbolic and word items have no picture and give every number the reference uses', () => {
    for (const i of ALL.filter(x => x.format !== 'visual')) {
      expect(i.visual, where(i)).toBeUndefined()
      const nums = (i.prompt.match(/\d+(\.\d+)?/g) ?? []).map(Number)
      for (const [k, v] of Object.entries(i.geoOperands!.dims)) if (k !== 'roundPlaces') expect(nums, `${where(i)} ${k}`).toContain(v)
    }
  }, LOOP)
  test('adult contexts: a ladder, a TV screen, a wheelchair ramp, a lot crossed on foot, a brace on a gate', () => {
    const words = ALL.filter(i => i.format !== 'symbolic').map(i => i.prompt).join(' ')
    for (const thing of ['ladder', 'TV', 'wheelchair ramp', 'lot', 'gate']) expect([thing, words.includes(thing)]).toEqual([thing, true])
    for (const i of ALL) expect(i.prompt, where(i)).not.toMatch(/\byou\b|candy|toy|game|kite/i)
  }, LOOP)
})

describe('drawnToScale and the renderer: a right triangle with a leg left for the student (Task G8)', () => {
  const tri = (labels: Record<string, string>): GeometryVisual => ({ kind: 'shape2d', shape: 'rightTriangle', labels })
  test('a leg "?" is worked out from the long side: to scale when the legs’ proportion is in range', () => {
    // legA 6, hyp 10: legB 8, 8 / 6 = 1.33.
    expect(drawnToScale(tri({ legA: '6 ft', legB: '?', hyp: '10 ft' }))).toBe(true)
    expect(drawnToScale(tri({ legA: '?', legB: '8 ft', hyp: '10 ft' }))).toBe(true)
    // legA 24, hyp 25: legB 7, 7 / 24 is too narrow.
    expect(drawnToScale(tri({ legA: '24 ft', legB: '?', hyp: '25 ft' }))).toBe(false)
    // A long side no longer than the leg, or in another unit, cannot be drawn.
    expect(drawnToScale(tri({ legA: '6 ft', legB: '?', hyp: '6 ft' }))).toBe(false)
    expect(drawnToScale(tri({ legA: '6 ft', legB: '?', hyp: '10 in' }))).toBe(false)
  })
  test('legs given: unchanged (legB / legA in range); a labelled long side must be within 15% of √(a² + b²)', () => {
    expect(drawnToScale(tri({ legA: '6 in', legB: '8 in', hyp: '?' }))).toBe(true)
    expect(drawnToScale(tri({ legA: '6 in', legB: '8 in', hyp: '10 in' }))).toBe(true)
    expect(drawnToScale(tri({ legA: '6 in', legB: '8 in', hyp: '14 in' }))).toBe(false)
    expect(drawnToScale(tri({ legA: '4 in', legB: '20 in', hyp: '?' }))).toBe(false)
  })
})
