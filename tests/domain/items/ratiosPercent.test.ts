import { describe, expect, test } from 'vitest'
import { isCorrect, parseDecimal, parseMoney } from '../../../src/domain/answers'
import { decNorm } from '../../../src/domain/decimals'
import { createRng } from '../../../src/domain/rng'
import { SKILLS, STRANDS } from '../../../src/domain/skillmap'
import { instantiate, templatesFor } from '../../../src/domain/items/generator'
import type { ItemTemplate } from '../../../src/domain/items/generator'
import { registerAllTemplates, registerRatiosPercent } from '../../../src/domain/items'
import { TABLE_ROWS, additiveProportion, invertedRatio, wrongUnitRate } from '../../../src/domain/items/ratios'
import { toWords } from '../../../src/domain/items/numberSense'
import type { Dec, Item } from '../../../src/domain/types'

registerAllTemplates()

const d = (units: number, places: number): Dec => ({ units, places })
const RATIO_SKILLS = ['ratio-meaning', 'unit-rate', 'proportion']
const allTemplates: ItemTemplate[] = RATIO_SKILLS.flatMap(id => templatesFor(id))
const build = (t: ItemTemplate, seed: number, n: 2 | 3 | 4 = ((seed % 3) + 2) as 2 | 3 | 4): Item => instantiate(t, createRng(seed), seed, n)
const itemsOf = (skillId: string, seeds = 300): Item[] =>
  templatesFor(skillId).flatMap(t => [2, 3, 4].flatMap(n => Array.from({ length: seeds }, (_, i) => build(t, i + 1, n as 2 | 3 | 4))))

// ---------- independent BigInt arithmetic ----------

/** "12.40" or "$4.50" -> [1240n, 2] (places as written). */
function big(text: string): [bigint, number] {
  const [w, f = ''] = text.replace(/[$,]/g, '').split('.')
  return [BigInt(w + f), f.length]
}
const scaled = ([u, p]: [bigint, number], to: number): bigint => u * 10n ** BigInt(to - p)
/** x × y == z × w, all as written. */
function productsEqual(x: string, y: string, z: string, w: string): boolean {
  const [a, b, c, e] = [big(x), big(y), big(z), big(w)]
  const lhs: [bigint, number] = [a[0] * b[0], a[1] + b[1]]
  const rhs: [bigint, number] = [c[0] * e[0], c[1] + e[1]]
  const p = Math.max(lhs[1], rhs[1])
  return scaled(lhs, p) === scaled(rhs, p)
}

/** The text of the value an item marks correct (a typed answer or the correct choice's label). */
function correctText(item: Item): string {
  const a = item.answer
  switch (a.kind) {
    case 'number': return String(a.value)
    case 'decimal': return `${a.units}`.padStart(a.places + 1, '0').replace(new RegExp(`(\\d{${a.places}})$`), a.places ? '.$1' : '$1')
    case 'money': return `${Math.floor(a.cents / 100)}.${String(a.cents % 100).padStart(2, '0')}`
    case 'choice': return item.choices!.find(c => c.id === a.choiceId)!.label
    default: throw new Error(`unexpected answer kind ${a.kind}`)
  }
}

describe('skill map and registration', () => {
  test('the two entry skills exist in the Ratios and percent strand', () => {
    const st = STRANDS.find(s => s.id === 'ratiosPercent')!
    expect(st.entrySkillIds).toEqual(['proportion', 'pct-of-number'])
    for (const id of st.entrySkillIds) expect(SKILLS.find(s => s.id === id)?.strand).toBe('ratiosPercent')
  })
  test('every ratio skill has templates for every declared non-word format, and no others', () => {
    for (const id of RATIO_SKILLS) {
      const s = SKILLS.find(x => x.id === id)!
      for (const fmt of s.formats.filter(x => x !== 'word')) expect(templatesFor(id).some(t => t.format === fmt), `${id}/${fmt}`).toBe(true)
      for (const t of templatesFor(id)) expect(s.formats, t.id).toContain(t.format)
    }
  })
  test('is idempotent', () => {
    const before = allTemplates.length
    registerRatiosPercent(); registerAllTemplates()
    expect(RATIO_SKILLS.flatMap(id => templatesFor(id)).length).toBe(before)
  })
})

describe('tagged ratio builders', () => {
  test('additiveProportion: 2 : 3 = 4 : ? answered 5 (the difference kept, not the ratio) is concept', () => {
    expect(additiveProportion(d(2, 0), d(3, 0), d(4, 0))).toEqual({ value: d(5, 0), error: 'concept' })
    expect(additiveProportion(d(6, 0), d(4, 0), d(9, 0))).toEqual({ value: d(7, 0), error: 'concept' })
    expect(additiveProportion(d(6, 0), d(2, 0), d(3, 0))).toBeNull() // 3 − 4 would be below 0
  })
  test('invertedRatio: 2 : 3 = 6 : ? worked with the ratio upside down (6 × 2 ÷ 3 = 4) is concept', () => {
    expect(invertedRatio(d(2, 0), d(3, 0), d(6, 0))).toEqual({ value: d(4, 0), error: 'concept' })
    expect(invertedRatio(d(4, 0), d(6, 0), d(10, 0))).toBeNull() // 10 × 4 ÷ 6 does not end
  })
  test('wrongUnitRate: $3.00 for 12 ounces divided the wrong way (12 ÷ 3.00 = 4) is concept', () => {
    expect(wrongUnitRate(d(300, 2), d(12, 0))).toEqual({ value: d(4, 0), error: 'concept' })
    expect(wrongUnitRate(d(450, 2), d(6, 0))).toBeNull() // 6 ÷ 4.50 does not end
  })
})

describe('answer keys (every template × choice count 2–4 × 500 seeds)', () => {
  test.each(allTemplates.map(t => [t.id, t] as const))('%s', (_id, t) => {
    for (const n of [2, 3, 4] as const) {
      for (let seed = 1; seed <= 500; seed++) {
        const item = build(t, seed, n)
        const where = `${t.id} n=${n} seed=${seed}`
        expect(item.skillId, where).toBe(t.skillId)
        expect(item.format, where).toBe(t.format)
        expect(isCorrect(item, t.solve(item)), `${where}: ${item.prompt}`).toBe(true)
        // Wording: ≤ 40 words, no exclamation marks; speech is all words.
        expect(item.prompt.split(/\s+/).length, where).toBeLessThanOrEqual(40)
        expect(item.prompt, where).not.toMatch(/!/)
        expect(item.speak, `${where}: ${item.speak}`).not.toMatch(/[0-9+−×÷=/$%()]/)
        expect(item.speak, `${where}: ${item.speak}`).not.toMatch(/\s:|:\s*\?/)
        // Sample review: speech starts with a capital (sentence case) and keeps the question mark.
        expect(item.speak[0], `${where}: ${item.speak}`).toMatch(/[A-Z]/)
        if (item.prompt.endsWith('?') && item.format !== 'spotMistake') expect(item.speak, `${where}: ${item.speak}`).toMatch(/\?$/)
        // Review Focus #5: a ratio is never read as a clock time.
        expect(item.speak, `${where}: ${item.speak}`).not.toMatch(/o'clock|\boh\b/i)
        // Ratios are written with spaces ("3 : 2"), never "3:2", in the prompt, the choices and worked lines.
        const texts = [item.prompt, ...(item.choices ?? []).map(c => c.label), ...(item.visual?.kind === 'worked' ? item.visual.lines : [])]
        for (const x of texts) expect(x, where).not.toMatch(/\d:\d/)
        // Every ratio in the spoken text (prompt and worked lines) is read "x to y"; a missing term "to what number".
        for (const x of [item.prompt, ...(item.visual?.kind === 'worked' ? item.visual.lines : [])]) {
          for (const m of x.matchAll(/([\d,]+) : ([\d,]+|\?)/g)) {
            const words = `${toWords(Number(m[1].replace(/,/g, '')))} to ${m[2] === '?' ? 'what number' : toWords(Number(m[2].replace(/,/g, '')))}`
            expect(item.speak.toLowerCase(), `${where}: ${x}`).toContain(words)
          }
        }
        if (item.choices) {
          expect(new Set(item.choices.map(c => c.id)).size, where).toBe(item.choices.length)
          expect(new Set(item.choices.map(c => c.label)).size, where).toBe(item.choices.length)
          for (const c of item.choices) {
            if (item.answer.kind === 'choice' && c.id === item.answer.choiceId) { expect(c.error, where).toBeUndefined(); continue }
            expect(isCorrect(item, c.id), `${where}: wrong choice ${c.label} graded right`).toBe(false)
            expect(c.error, where).toBeDefined()
          }
          if (item.format !== 'spotMistake') expect(item.choices.length, where).toBeLessThanOrEqual(n === 2 ? 3 : n)
        }
        if (item.answer.kind === 'decimal') expect(decNorm(d(item.answer.units, item.answer.places)).places, where).toBeLessThanOrEqual(3)
      }
    }
  })
  test('make is deterministic for a seed', () => {
    for (const t of allTemplates) for (let seed = 1; seed <= 20; seed++) expect(build(t, seed)).toEqual(build(t, seed))
  })
})

const NUM = '[\\d,]+(?:\\.\\d+)?'

describe('ratio-meaning', () => {
  const items = itemsOf('ratio-meaning')
  test('pictures are ratio tables: two rows of equal length, exactly one blank, every full column in the same ratio as the answer', () => {
    const vis = items.filter(i => i.format === 'visual')
    expect(vis.length).toBeGreaterThan(0)
    for (const item of vis) {
      expect(item.visual?.kind).toBe('ratioTable')
      if (item.visual?.kind !== 'ratioTable') continue
      const [top, bottom] = item.visual.rows
      expect(top.values.length).toBe(bottom.values.length)
      expect(top.values.length).toBeGreaterThanOrEqual(3)
      expect([...top.values, ...bottom.values].filter(v => v === null)).toHaveLength(1)
      expect(top.label).not.toBe(bottom.label)
      const ans = Number(correctText(item).replace(/,/g, ''))
      const filled = top.values.map((t, k) => [t ?? ans, bottom.values[k] ?? ans] as const)
      for (const [t, b] of filled) expect(t * filled[0][1], item.id).toBe(b * filled[0][0])
    }
  })
  test('every table ratio is a realistic one for its labels (no $9 a pound of apples, no more rice than water)', () => {
    const gcd = (x: number, y: number): number => (y === 0 ? x : gcd(y, x % y))
    const seen = new Set<string>()
    for (const item of items.filter(i => i.visual?.kind === 'ratioTable')) {
      if (item.visual?.kind !== 'ratioTable') continue
      const [top, bottom] = item.visual.rows
      const row = TABLE_ROWS.find(r => r.top === top.label && r.bottom === bottom.label)
      expect(row, `${top.label} / ${bottom.label}`).toBeDefined()
      const t = top.values[0]!, b = bottom.values[0]!
      const ratio = [t / gcd(t, b), b / gcd(t, b)]
      expect(row!.ratios.map(r => r.join(':')), `${item.id}: ${top.label} ${ratio.join(':')}`).toContain(ratio.join(':'))
      seen.add(top.label)
    }
    expect(seen.size).toBe(TABLE_ROWS.length)
  })
  test('symbolic items cover equal ratios and part-to-whole', () => {
    const sym = items.filter(i => i.format === 'symbolic')
    expect(sym.some(i => /equal to/.test(i.prompt))).toBe(true)
    expect(sym.some(i => /whole/.test(i.prompt))).toBe(true)
  })
  test('the ratio upside down is offered and tagged concept', () => {
    let seen = 0
    for (const i of items.filter(x => x.choices && /equal to (\d+) : (\d+)/.test(x.prompt))) {
      const [, a, b] = /equal to (\d+) : (\d+)/.exec(i.prompt)!
      for (const c of i.choices!) {
        const m = /^(\d+) : (\d+)$/.exec(c.label)
        if (m && Number(m[1]) * Number(a) === Number(m[2]) * Number(b) && a !== b) { seen++; expect(c.error).toBe('concept') }
      }
    }
    expect(seen).toBeGreaterThan(0)
  })
})

describe('unit-rate', () => {
  const items = itemsOf('unit-rate')
  test('rates are keyed exactly: rate × amount = total (BigInt, from the numbers as written in the prompt)', () => {
    const rates = items.filter(i => i.format === 'symbolic' && i.decOperands)
    expect(rates.length).toBeGreaterThan(0)
    for (const i of rates) {
      const written = (i.prompt.match(new RegExp(NUM, 'g')) ?? []).map(x => x.replace(/,/g, ''))
      const asText = (x: Dec): string => { const s = String(x.units).padStart(x.places + 1, '0'); return x.places ? `${s.slice(0, -x.places)}.${s.slice(-x.places)}` : s }
      const [total, amount] = [asText(i.decOperands!.a), asText(i.decOperands!.b)]
      expect(written, i.prompt).toContain(total)
      expect(written, i.prompt).toContain(amount)
      expect(i.decOperands!.op).toBe('÷')
      expect(productsEqual(correctText(i).replace(/^\$/, '').replace(/,/g, ''), amount, total, '1'), `${i.id}: ${i.prompt} -> ${correctText(i)}`).toBe(true)
    }
  })
  test('answers are money (to the cent) or decimals', () => {
    for (const i of items.filter(x => x.format === 'symbolic' && x.decOperands)) {
      if (i.answer.kind === 'choice') {
        const label = correctText(i)
        expect(label.startsWith('$') ? parseMoney(label) : parseDecimal(label.replace(/,/g, '')), label).not.toBeNull()
      } else expect(['money', 'decimal']).toContain(i.answer.kind)
    }
  })
  test('better buy: exactly two labelled choices, and the answer has the lower price per unit', () => {
    const buys = items.filter(i => /better buy/.test(i.prompt))
    expect(buys.length).toBeGreaterThan(0)
    for (const i of buys) {
      expect(i.choices).toHaveLength(2)
      const parsed = i.choices!.map(c => {
        const m = /^(\d+) (\w+) for \$(\d+\.\d{2})$/.exec(c.label)
        expect(m, c.label).not.toBeNull()
        return { id: c.id, size: BigInt(m![1]), cents: BigInt(parseMoney(m![3])!) }
      })
      const [x, y] = parsed
      // Lower price per unit: x.cents / x.size < y.cents / y.size.
      expect(x.cents * y.size, i.id).not.toBe(y.cents * x.size)
      const better = x.cents * y.size < y.cents * x.size ? x : y
      expect(i.answer).toEqual({ kind: 'choice', choiceId: better.id })
    }
  })
  test('dividing the wrong way is offered and tagged concept', () => {
    let seen = 0
    for (const i of items.filter(x => x.choices && x.decOperands)) {
      const w = wrongUnitRate(i.decOperands!.a, i.decOperands!.b)
      if (!w) continue
      for (const c of i.choices!) {
        const v = parseDecimal(c.label.replace(/^\$/, '').replace(/,/g, ''))
        if (v && decNorm(v).units === decNorm(w.value).units && decNorm(v).places === decNorm(w.value).places) { seen++; expect(c.error).toBe('concept') }
      }
    }
    expect(seen).toBeGreaterThan(0)
  })
})

describe('proportion', () => {
  const items = itemsOf('proportion')
  const PROP = new RegExp(`(${NUM}) : (${NUM}) = (${NUM}) : \\?`)
  test('keyed exactly: a : b = c : x means x × a = b × c (BigInt, as written); whole or at most 2 places', () => {
    const sym = items.filter(i => i.format === 'symbolic')
    expect(sym.length).toBeGreaterThan(0)
    for (const i of sym) {
      const m = PROP.exec(i.prompt)
      expect(m, i.prompt).not.toBeNull()
      const x = correctText(i)
      expect(productsEqual(x, m![1], m![2], m![3]), `${i.id}: ${i.prompt} -> ${x}`).toBe(true)
      expect(decNorm(parseDecimal(x.replace(/,/g, ''))!).places).toBeLessThanOrEqual(2)
    }
  })
  test('decimal answers end in .5, .25 or .75 (workable without a calculator)', () => {
    for (const i of items.filter(x => x.format === 'symbolic')) {
      const v = decNorm(parseDecimal(correctText(i).replace(/,/g, ''))!)
      if (v.places > 0) expect([i.prompt, (v.units * 4) % 10 ** v.places]).toEqual([i.prompt, 0])
    }
  })
  test('whole and decimal answers both appear', () => {
    const places = items.filter(i => i.format === 'symbolic').map(i => decNorm(parseDecimal(correctText(i).replace(/,/g, ''))!).places)
    expect(places).toContain(0)
    expect(places.some(p => p > 0)).toBe(true)
  })
  test('the additive set-up (2 : 3 = 4 : 5) and the ratio upside down are offered, tagged concept', () => {
    let additive = 0, inverted = 0
    for (const i of items.filter(x => x.format === 'symbolic' && x.choices)) {
      const m = PROP.exec(i.prompt)!
      const [a, b, c] = [m[1], m[2], m[3]].map(s => parseDecimal(s.replace(/,/g, ''))!)
      const same = (v: string, w: Dec | undefined): boolean => {
        if (!w) return false
        const p = decNorm(parseDecimal(v.replace(/,/g, ''))!), q = decNorm(w)
        return p.units === q.units && p.places === q.places
      }
      for (const ch of i.choices!) {
        if (same(ch.label, additiveProportion(a, b, c)?.value)) { additive++; expect(ch.error).toBe('concept') }
        if (same(ch.label, invertedRatio(a, b, c)?.value)) { inverted++; expect(ch.error).toBe('concept') }
      }
    }
    expect(additive).toBeGreaterThan(0)
    expect(inverted).toBeGreaterThan(0)
  })
})

describe('spot-the-mistake', () => {
  const spots = allTemplates.filter(t => t.format === 'spotMistake')
  test('unit-rate and proportion each have one', () => {
    expect(spots.map(t => t.skillId).sort()).toEqual(['proportion', 'unit-rate'])
  })
  test('every worked line is a choice, exactly one untagged, and it is the answer; Start is never the mistake', () => {
    for (const t of spots) {
      for (const n of [2, 3, 4] as const) {
        for (let seed = 1; seed <= 300; seed++) {
          const item = build(t, seed, n)
          const where = `${t.id} n=${n} seed=${seed}`
          if (item.visual?.kind !== 'worked') throw new Error(`${where}: no worked lines`)
          const lines = item.visual.lines
          expect(new Set(lines).size, where).toBe(lines.length)
          expect(item.choices!.map(c => c.id), where).toEqual(lines.map((_, i) => `line${i + 1}`))
          const untagged = item.choices!.filter(c => c.error === undefined)
          expect(untagged, where).toHaveLength(1)
          expect(item.answer, where).toEqual({ kind: 'choice', choiceId: untagged[0].id })
          expect(lines[0], where).toMatch(/^1\. Start: /)
          expect(item.answer, where).not.toEqual({ kind: 'choice', choiceId: 'line1' })
        }
      }
    }
  })
  test('the mistake is not always on the same line', () => {
    for (const t of spots) {
      const bad = new Set(Array.from({ length: 200 }, (_, i) => { const it = build(t, i + 1); return it.answer.kind === 'choice' ? it.answer.choiceId : '' }))
      expect(bad.size, t.id).toBeGreaterThanOrEqual(2)
    }
  })
})
