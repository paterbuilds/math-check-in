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
import { addedPercent, partWholeSwapped, percentAsAmount, pointMoved, wrongBase } from '../../../src/domain/items/percent'
import type { Dec, Item } from '../../../src/domain/types'
import { speakMath } from '../../../src/domain/speakMath'

registerAllTemplates()

const d = (units: number, places: number): Dec => ({ units, places })
const RATIO_SKILLS = ['ratio-meaning', 'unit-rate', 'proportion']
const PCT_SKILLS = ['pct-meaning', 'pct-convert', 'pct-of-number', 'pct-find', 'pct-applications', 'pct-change']
const allTemplates: ItemTemplate[] = [...RATIO_SKILLS, ...PCT_SKILLS].flatMap(id => templatesFor(id))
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
  test('every ratio and percent skill has templates for every declared non-word format, and no others', () => {
    for (const id of [...RATIO_SKILLS, ...PCT_SKILLS]) {
      const s = SKILLS.find(x => x.id === id)!
      for (const fmt of s.formats.filter(x => x !== 'word')) expect(templatesFor(id).some(t => t.format === fmt), `${id}/${fmt}`).toBe(true)
      for (const t of templatesFor(id)) expect(s.formats, t.id).toContain(t.format)
    }
  })
  test('is idempotent', () => {
    const before = allTemplates.length
    registerRatiosPercent(); registerAllTemplates()
    expect([...RATIO_SKILLS, ...PCT_SKILLS].flatMap(id => templatesFor(id)).length).toBe(before)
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
        // Spec §8.2: percent answers have at most 2 places; money answers are whole cents.
        if (item.answer.kind === 'decimal' && item.answer.percent) expect(decNorm(d(item.answer.units, item.answer.places)).places, where).toBeLessThanOrEqual(2)
        if (item.answer.kind === 'money') expect(Number.isSafeInteger(item.answer.cents) && item.answer.cents > 0, where).toBe(true)
        for (const c of item.choices ?? []) {
          if (c.label.startsWith('$')) expect(c.label, where).toMatch(/^\$[\d,]+\.\d{2}$/)
          if (c.label.endsWith('%')) expect(decNorm(parseDecimal(c.label, true)!).places, `${where}: ${c.label}`).toBeLessThanOrEqual(2)
        }
        // Percents are read as words ("fifteen percent"), never as a symbol.
        if (/%/.test(item.prompt)) expect(item.speak, where).toMatch(/percent/)
        expect(item.speak, where).not.toMatch(/%/)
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
  test('read aloud gives the table: each row label and its known numbers in words, and "blank" for the question mark', () => {
    for (const item of items.filter(i => i.visual?.kind === 'ratioTable')) {
      if (item.visual?.kind !== 'ratioTable') continue
      const table = item.speak.slice(item.speak.indexOf('ratio.') + 'ratio.'.length, item.speak.indexOf(' What number'))
      // The prompt is read in full around the table, and the question comes last.
      expect(item.speak.replace(table, ''), item.id).toBe(speakMath(item.prompt))
      expect(table, item.id).not.toMatch(/\d/)
      expect(table.match(/\bblank\b/g), item.id).toHaveLength(1)
      for (const row of item.visual.rows) {
        const words = row.values.map(v => (v === null ? 'blank' : toWords(v))).join(', ')
        expect(table, item.id).toContain(`${row.label}: ${words}.`)
      }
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
  test('unit-rate, proportion and the four percent skills that list it each have one', () => {
    expect(spots.map(t => t.skillId).sort()).toEqual(['pct-applications', 'pct-change', 'pct-convert', 'pct-find', 'proportion', 'unit-rate'])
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

// ---------- percent (Task 10) ----------

describe('tagged percent builders', () => {
  test('percentAsAmount: 15% of 60 answered 15 is concept', () => {
    expect(percentAsAmount(d(15, 0))).toEqual({ value: d(15, 0), error: 'concept' })
  })
  test('addedPercent: 15% of 60 answered 60 + 15 = 75 is concept', () => {
    expect(addedPercent(d(60, 0), d(15, 0))).toEqual({ value: d(75, 0), error: 'concept' })
  })
  test('pointMoved: 25% written 2.5 or 0.025 (the point one place off either way) is placeValue', () => {
    const ws = pointMoved(d(25, 2))
    expect(ws).toContainEqual({ value: d(25, 1), error: 'placeValue' })
    expect(ws).toContainEqual({ value: d(25, 3), error: 'placeValue' })
    expect(ws.every(w => w.error === 'placeValue')).toBe(true)
  })
  test('wrongBase: the change divided by the new value is concept ($40 -> $50 gives 20%, not 25%)', () => {
    expect(wrongBase(d(4000, 2), d(5000, 2))).toEqual({ value: d(20, 0), error: 'concept' })
    expect(wrongBase(d(5000, 2), d(4000, 2))).toEqual({ value: d(25, 0), error: 'concept' }) // a decrease of 20%
    expect(wrongBase(d(30, 0), d(40, 0))).toEqual({ value: d(25, 0), error: 'concept' }) // right: 10 ÷ 30, not asked
    expect(wrongBase(d(40, 0), d(30, 0))).toBeNull() // 10 ÷ 30 does not end
  })
  test('partWholeSwapped: "what percent of 48 is 12" worked as 48 ÷ 12 = 400% is concept', () => {
    expect(partWholeSwapped(d(12, 0), d(48, 0))).toEqual({ value: d(400, 0), error: 'concept' })
    expect(partWholeSwapped(d(7, 0), d(20, 0))).toBeNull() // 20 ÷ 7 does not end
  })
})

/** The value of a choice label or typed answer text: "$12.30", "12.5%", "1,250". */
const valueOf = (text: string): Dec => decNorm(parseDecimal(text.replace(/^\$/, ''), true)!)
const eq = (a: Dec, b: Dec): boolean => { const p = Math.max(a.places, b.places); return BigInt(a.units) * 10n ** BigInt(p - a.places) === BigInt(b.units) * 10n ** BigInt(p - b.places) }
/** The value an item marks correct, from its answer or its correct choice. */
const rightValue = (i: Item): Dec => {
  const a = i.answer
  if (a.kind === 'money') return decNorm(d(a.cents, 2))
  if (a.kind === 'decimal') return decNorm(d(a.units, a.places))
  return valueOf(correctText(i))
}
/** "x% of y" as written, exactly (BigInt): x × y ÷ 100. */
const pctOf = (x: Dec, y: Dec): [bigint, number] => [BigInt(x.units) * BigInt(y.units), x.places + y.places + 2]
const sameAs = (v: Dec, [u, p]: [bigint, number]): boolean => { const q = Math.max(v.places, p); return BigInt(v.units) * 10n ** BigInt(q - v.places) === u * 10n ** BigInt(q - p) }
const PCT = `(${NUM})%`
const MONEY = `\\$(${NUM})`
const num = (s: string): Dec => valueOf(s)

describe('pct-meaning', () => {
  const items = itemsOf('pct-meaning')
  test('pictures are 100-grids or bars; the answer is the shaded percent', () => {
    const vis = items.filter(i => i.format === 'visual')
    expect(new Set(vis.map(i => i.visual?.kind))).toEqual(new Set(['grid100', 'fractionBar']))
    for (const i of vis) {
      const v = i.visual!
      const want = v.kind === 'grid100' ? d(v.shaded, 0) : v.kind === 'fractionBar' ? decNorm(d((100 * v.shaded) / v.parts, 0)) : null
      expect(eq(rightValue(i), want!), i.id).toBe(true)
      if (i.answer.kind === 'decimal') expect(i.answer.percent).toBe(true)
    }
  })
  test('symbolic items cover what a percent means, the benchmarks and "out of 100"', () => {
    const sym = items.filter(i => i.format === 'symbolic')
    expect(sym.some(i => /mean\?/.test(i.prompt))).toBe(true)
    expect(sym.some(i => /half/.test(i.prompt))).toBe(true)
    expect(sym.some(i => /out of 100/.test(i.prompt))).toBe(true)
  })
})

describe('pct-convert', () => {
  const items = itemsOf('pct-convert', 500)
  const sym = items.filter(i => i.format === 'symbolic')
  test('mixes percent -> decimal (decimal answer), decimal -> percent (percent answer) and percent <-> fraction (fraction answer)', () => {
    expect(sym.some(i => /% as a decimal/.test(i.prompt) && i.answer.kind === 'decimal' && !i.answer.percent)).toBe(true)
    expect(sym.some(i => /^Write [\d.]+ as a percent/.test(i.prompt) && i.answer.kind === 'decimal' && i.answer.percent)).toBe(true)
    expect(sym.some(i => /% as a fraction/.test(i.prompt) && i.answer.kind === 'fraction')).toBe(true)
    expect(sym.some(i => /^Write \d+\/\d+ as a percent/.test(i.prompt))).toBe(true)
  })
  test('Ruling P2: 12.5% -> 0.125 is asked as a typed decimal', () => {
    expect(sym.some(i => i.prompt === 'Write 12.5% as a decimal.' && i.answer.kind === 'decimal' && i.answer.units === 125 && i.answer.places === 3)).toBe(true)
  })
  test('percent -> decimal is keyed exactly (x% ÷ 100) and 5% -> 0.5 is offered as placeValue', () => {
    let fivePct = 0
    for (const i of sym.filter(x => /% as a decimal/.test(x.prompt))) {
      const x = num(new RegExp(PCT).exec(i.prompt)![1])
      expect(sameAs(rightValue(i), pctOf(x, d(1, 0))), i.id).toBe(true)
      for (const c of i.choices ?? []) if (c.error && eq(valueOf(c.label), decNorm(d(x.units, x.places + 1)))) { fivePct++; expect(c.error).toBe('placeValue') }
    }
    expect(fivePct).toBeGreaterThan(0)
  })
})

describe('pct-of-number', () => {
  // Non-word templates (Task 10); the word stories are checked in wordProblems.test.ts.
  const items = itemsOf('pct-of-number', 500).filter(i => i.format !== 'word')
  test('the picture is a percent bar, and its shaded part is the answer', () => {
    const vis = items.filter(i => i.format === 'visual')
    expect(vis.length).toBeGreaterThan(0)
    for (const i of vis) {
      expect(i.visual?.kind).toBe('percentBar')
      if (i.visual?.kind !== 'percentBar') continue
      const { parts, shaded, total, money } = i.visual
      expect(shaded).toBeGreaterThan(0)
      expect(shaded).toBeLessThan(parts)
      expect(eq(d(total * shaded, 0), d(rightValue(i).units * parts, rightValue(i).places)), i.id).toBe(true) // answer × parts = total × shaded
      expect(money, i.id).toBe(i.prompt.includes('$'))
      expect(i.prompt, i.id).toContain(`${(100 * shaded) / parts}%`)
    }
  })
  test('keyed exactly: x% of y = x × y ÷ 100 (BigInt, as written); money in whole cents', () => {
    for (const i of items) {
      const m = new RegExp(`${PCT} of (\\$?)(${NUM})\\?`).exec(i.prompt)!
      expect(m, i.prompt).not.toBeNull()
      expect(sameAs(rightValue(i), pctOf(num(m[1]), num(m[3]))), `${i.id}: ${i.prompt} -> ${correctText(i)}`).toBe(true)
      if (m[2] === '$') expect(rightValue(i).places).toBeLessThanOrEqual(2)
    }
  })
  test('the percent read as the amount (15) and added to the whole (75) are offered, tagged concept', () => {
    let asAmount = 0, added = 0
    for (const i of items.filter(x => x.choices)) {
      const m = new RegExp(`${PCT} of \\$?(${NUM})\\?`).exec(i.prompt)!
      const [x, y] = [num(m[1]), num(m[2])]
      for (const c of i.choices!) {
        if (eq(valueOf(c.label), x) && !eq(x, rightValue(i))) { asAmount++; expect(c.error).toBe('concept') }
        if (eq(valueOf(c.label), addedPercent(y, x).value)) { added++; expect(c.error).toBe('concept') }
      }
    }
    expect(asAmount).toBeGreaterThan(0)
    expect(added).toBeGreaterThan(0)
  })
})

describe('pct-find', () => {
  const items = itemsOf('pct-find', 500).filter(i => i.format === 'symbolic')
  test('finds the percent (percent answer) and the whole, keyed exactly', () => {
    let pct = 0, whole = 0
    for (const i of items) {
      let m = new RegExp(`^What percent of \\$?(${NUM}) is \\$?(${NUM})\\?$`).exec(i.prompt)
      if (m) {
        pct++
        expect(i.answer.kind === 'choice' || (i.answer.kind === 'decimal' && i.answer.percent), i.id).toBe(true)
        // part = p% of whole
        expect(sameAs(num(m[2]), pctOf(rightValue(i), num(m[1]))), `${i.id}: ${i.prompt}`).toBe(true)
        continue
      }
      m = new RegExp(`^If ${PCT} of (?:a|an) [a-z ]+ is \\$?(${NUM}), what is the [a-z ]+\\?$`).exec(i.prompt)
      expect(m, i.prompt).not.toBeNull()
      whole++
      expect(sameAs(num(m![2]), pctOf(num(m![1]), rightValue(i))), `${i.id}: ${i.prompt}`).toBe(true)
    }
    expect(pct).toBeGreaterThan(0)
    expect(whole).toBeGreaterThan(0)
  })
  test('part and whole swapped is offered and tagged concept', () => {
    let seen = 0
    for (const i of items.filter(x => x.choices)) {
      const m = new RegExp(`^What percent of \\$?(${NUM}) is \\$?(${NUM})\\?$`).exec(i.prompt)
      if (!m) continue
      const w = partWholeSwapped(num(m[2]), num(m[1]))
      for (const c of i.choices!) if (w && eq(valueOf(c.label), w.value)) { seen++; expect(c.error).toBe('concept') }
    }
    expect(seen).toBeGreaterThan(0)
  })
})

/** Which application a pct-applications item is: by its wording. */
const appKind = (i: Item): string | undefined =>
  (/discount|sale price|off/i.test(i.prompt) ? 'discount' : /tax/i.test(i.prompt) ? 'tax' : /tip/i.test(i.prompt) ? 'tip' : /interest/i.test(i.prompt) ? 'interest' : undefined)

describe('pct-applications', () => {
  test('each of discount, tax, tip and interest appears within 300 seeds of every non-word template', () => {
    // A word story is one context by design (a tip, a loan); wordProblems.test.ts checks those.
    for (const t of templatesFor('pct-applications').filter(x => x.format !== 'word')) {
      const kinds = new Set(Array.from({ length: 300 }, (_, k) => appKind(build(t, k + 1))))
      expect([t.id, [...kinds].sort()]).toEqual([t.id, ['discount', 'interest', 'tax', 'tip']])
    }
  })
  test('answers are money in whole cents, keyed exactly; rates are realistic (tax 5–9%, tips 15/18/20%)', () => {
    for (const i of itemsOf('pct-applications', 300).filter(x => x.format === 'symbolic')) {
      expect(i.answer.kind === 'money' || correctText(i).startsWith('$'), i.id).toBe(true)
      const rate = num(new RegExp(PCT).exec(i.prompt)![1])
      const money = [...i.prompt.matchAll(new RegExp(MONEY, 'g'))].map(m => num(m[1]))
      expect(money, i.prompt).toHaveLength(1)
      const [price] = money
      const k = appKind(i)
      if (k === 'tax') expect(rate.places === 0 && rate.units >= 5 && rate.units <= 9, i.prompt).toBe(true)
      if (k === 'tip') expect([15, 18, 20]).toContain(rate.units)
      const years = k === 'interest' ? Number(/(?:for|after) (\d+) years?/.exec(i.prompt)![1]) : 1
      const amount = pctOf(rate, d(price.units * years, price.places)) // exact, as written
      const total = /total|sale price|pay back/i.test(i.prompt)
      const v = rightValue(i)
      if (!total) { expect(sameAs(v, amount), `${i.id}: ${i.prompt} -> ${correctText(i)}`).toBe(true); continue }
      // Total: the price plus or minus the amount (minus only for a discount).
      const scale = amount[1]
      const p = BigInt(price.units) * 10n ** BigInt(scale - price.places)
      expect(sameAs(v, [k === 'discount' ? p - amount[0] : p + amount[0], scale]), `${i.id}: ${i.prompt} -> ${correctText(i)}`).toBe(true)
    }
  })
  test('the calculator is on for pct-applications and pct-change only', () => {
    expect(SKILLS.filter(s => s.strand === 'ratiosPercent' && s.calculator).map(s => s.id)).toEqual(['pct-applications', 'pct-change'])
  })
})

describe('pct-change', () => {
  test('increase and decrease both appear in every non-word template; percents are whole or end in .5', () => {
    // A word story is one direction by design (a raise goes up); its percents are checked below for every template.
    for (const t of templatesFor('pct-change').filter(x => x.format !== 'word')) {
      const items = Array.from({ length: 300 }, (_, k) => build(t, k + 1))
      expect(items.some(i => /increase|goes up|raise/.test(i.prompt)), t.id).toBe(true)
      expect(items.some(i => /decrease|goes down|cut/.test(i.prompt)), t.id).toBe(true)
      for (const i of items) {
        for (const m of i.prompt.matchAll(new RegExp(PCT, 'g'))) { const p = num(m[1]); expect([i.id, p.places === 0 || (p.places === 1 && p.units % 10 === 5)]).toEqual([i.id, true]) }
        if (i.answer.kind === 'decimal' && i.answer.percent) { const p = rightValue(i); expect([i.id, p.places === 0 || (p.places === 1 && p.units % 10 === 5)]).toEqual([i.id, true]) }
      }
    }
  })
  test('percent change is keyed on the original amount; the new value as the base is offered as concept', () => {
    let wrong = 0
    for (const i of itemsOf('pct-change', 300).filter(x => x.format === 'symbolic')) {
      const m = new RegExp(`from ${MONEY} to ${MONEY}\\. What is the percent (increase|decrease)\\?`).exec(i.prompt)
      if (!m) continue
      const [from, to] = [num(m[1]), num(m[2])]
      const change = to.units * 10 ** (2 - to.places) - from.units * 10 ** (2 - from.places)
      expect(change > 0, i.prompt).toBe(m[3] === 'increase')
      // change ÷ from × 100 = answer  <=>  |change| × 100 = answer × from (cents, BigInt)
      const v = rightValue(i)
      expect(BigInt(Math.abs(change)) * 100n * 10n ** BigInt(v.places), i.id).toBe(BigInt(v.units) * BigInt(from.units * 10 ** (2 - from.places)))
      const w = wrongBase(from, to)
      for (const c of i.choices ?? []) if (w && eq(valueOf(c.label), w.value)) { wrong++; expect(c.error).toBe('concept') }
    }
    expect(wrong).toBeGreaterThan(0)
  })
})

describe('percent sample review (Task 10)', () => {
  test('"an 18% tip", never "a 18%" or "a 8%"', () => {
    for (const id of PCT_SKILLS) for (const i of itemsOf(id, 200)) expect(i.prompt, i.id).not.toMatch(/\ba (8|11|18|8\d)(\.\d+)?%/)
  })
  test('a wrong "lowest terms" line in pct-convert is a proper fraction in lowest terms (no 4/4 or 14/4)', () => {
    const gcd = (x: number, y: number): number => (y === 0 ? x : gcd(y, x % y))
    for (const i of itemsOf('pct-convert', 300).filter(x => x.visual?.kind === 'worked')) {
      if (i.visual?.kind !== 'worked') continue
      const m = /= (\d+)\/(\d+)$/.exec(i.visual.lines[3])
      if (!m || !(i.answer.kind === 'choice' && i.answer.choiceId === 'line4')) continue
      const [a, b] = [Number(m[1]), Number(m[2])]
      expect([i.id, a < b && gcd(a, b) === 1]).toEqual([i.id, true])
    }
  })
  test('pct-of-number has no calculator: plain answers are whole numbers, money answers whole dollars or cents of whole-dollar prices', () => {
    for (const i of itemsOf('pct-of-number', 300)) {
      if (!i.prompt.includes('$')) expect([i.id, rightValue(i).places]).toEqual([i.id, 0])
    }
  })
  test('interest is for whole years, 2 to 5 (never "a year for 1 year")', () => {
    for (const i of itemsOf('pct-applications', 300)) {
      const m = /(?:for|after) (\d+) years?/.exec(i.prompt)
      if (m) expect(Number(m[1])).toBeGreaterThanOrEqual(2)
      expect(i.prompt).not.toMatch(/for 1 year/)
    }
  })
})

describe('pct-meaning: what a percent means (review fix round 1)', () => {
  test('no wrong choice is worth p/100 (1 out of every 10 for 10%), and out of every 10 is offered only under 10%', () => {
    let tens = 0
    for (const i of itemsOf('pct-meaning', 500).filter(x => /^What does (\d+)% mean\?$/.test(x.prompt))) {
      const p = Number(/^What does (\d+)%/.exec(i.prompt)![1])
      if (p === 10) tens++
      for (const c of i.choices!) {
        const m = /^([\d,]+) out of every ([\d,]+)$/.exec(c.label)!
        const [a, b] = [Number(m[1].replace(/,/g, '')), Number(m[2].replace(/,/g, ''))]
        if (c.error) expect([i.id, c.label, a * 100 === p * b]).toEqual([i.id, c.label, false])
        else expect(a * 100).toBe(p * b)
        if (b === 10 && a === p) expect(p).toBeLessThan(10)
      }
    }
    expect(tens).toBeGreaterThan(0)
  })
})
