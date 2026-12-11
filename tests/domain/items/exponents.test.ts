import { describe, expect, test } from 'vitest'
import { isCorrect } from '../../../src/domain/answers'
import { createRng } from '../../../src/domain/rng'
import { SKILLS } from '../../../src/domain/skillmap'
import { instantiate, templatesFor } from '../../../src/domain/items/generator'
import type { ItemTemplate } from '../../../src/domain/items/generator'
import { registerAllTemplates, registerExponents } from '../../../src/domain/items'
import { addFirstWrong, baseTimesExp, halvedRoot, powerFirstWrong, powerZeros, swappedPower } from '../../../src/domain/items/exponentCommon'
import { evalExpr, firstFalseLine } from '../../../src/domain/items/wholeOpsCommon'
import type { Item } from '../../../src/domain/types'
import { expectSpeakClean } from '../../helpers/speakClean'

registerAllTemplates()

// sci-notation templates arrive in Task 9.
const skills = SKILLS.filter(x => x.strand === 'exponents' && x.id !== 'sci-notation')
const allTemplates: ItemTemplate[] = skills.flatMap(x => templatesFor(x.id))
const build = (t: ItemTemplate, seed: number, n: 2 | 3 | 4 = ((seed % 3) + 2) as 2 | 3 | 4): Item => instantiate(t, createRng(seed), seed, n)
const itemsOf = (skillId: string, seeds = 200, format?: string, n?: 2 | 3 | 4): Item[] =>
  templatesFor(skillId).filter(t => !format || t.format === format).flatMap(t => Array.from({ length: seeds }, (_, i) => build(t, i + 1, n)))

const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹'
const supNum = (s: string): number => Number([...s].map(c => SUP.indexOf(c)).join(''))
/** Every power written in a text: "3⁴" -> [3, 4]. */
const powersIn = (text: string): [number, number][] =>
  [...text.matchAll(/(\d[\d,]*)([⁰¹²³⁴⁵⁶⁷⁸⁹]+)/g)].map(m => [Number(m[1].replace(/,/g, '')), supNum(m[2])])
const num = (label: string): number | null => (/^\d[\d,]*(?:\.\d+)?$/.test(label) ? Number(label.replace(/,/g, '')) : null)

/**
 * Independent evaluator for "2 + 3² × 4", "(7 − 2)²": returns every intermediate result (each power, ×, ÷, +, −), so a
 * test can check that every step is a whole number and not negative.
 */
function steps(src: string): { value: number; seen: number[] } {
  const toks = src.replace(/,/g, '').match(/\d+|[⁰¹²³⁴⁵⁶⁷⁸⁹]+|[+−×÷()]/g)!
  const seen: number[] = []
  let i = 0
  const atom = (): number => {
    const t = toks[i++]
    let v: number
    if (t === '(') { v = add(); expect(toks[i++]).toBe(')') }
    else v = Number(t)
    while (i < toks.length && /^[⁰¹²³⁴⁵⁶⁷⁸⁹]+$/.test(toks[i])) { v = v ** supNum(toks[i++]); seen.push(v) }
    return v
  }
  const mul = (): number => {
    let v = atom()
    while (toks[i] === '×' || toks[i] === '÷') { const o = toks[i++]; const r = atom(); v = o === '×' ? v * r : v / r; seen.push(v) }
    return v
  }
  const add = (): number => {
    let v = mul()
    while (toks[i] === '+' || toks[i] === '−') { const o = toks[i++]; const r = mul(); v = o === '+' ? v + r : v - r; seen.push(v) }
    return v
  }
  const value = add()
  expect(i, src).toBe(toks.length)
  return { value, seen }
}

describe('registration and coverage', () => {
  test('every Exponents skill (but sci-notation, Task 9) has a template for every declared non-word format', () => {
    expect(skills).toHaveLength(4)
    for (const sk of skills) {
      for (const fmt of sk.formats.filter(f => f !== 'word')) expect(templatesFor(sk.id).some(t => t.format === fmt), `${sk.id}/${fmt}`).toBe(true)
      for (const t of templatesFor(sk.id)) expect(sk.formats, t.id).toContain(t.format)
    }
  })
  test('is idempotent', () => {
    const before = allTemplates.length
    registerExponents(); registerAllTemplates()
    expect(skills.flatMap(x => templatesFor(x.id)).length).toBe(before)
  })
})

describe('tagged distractor builders (spec §10)', () => {
  test('baseTimesExp: 3⁴ -> 12, concept', () => expect(baseTimesExp(3, 4)).toEqual({ value: 12, error: 'concept' }))
  test('swappedPower: 3⁴ -> 64, concept', () => expect(swappedPower(3, 4)).toEqual({ value: 64, error: 'concept' }))
  test('halvedRoot: √49 -> 24.5, concept', () => expect(halvedRoot(49)).toEqual({ value: 24.5, error: 'concept' }))
  test('powerZeros: 10⁴ -> 1,000 or 100,000, placeValue', () => {
    expect(powerZeros(4)).toEqual([{ value: 1000, error: 'placeValue' }, { value: 100_000, error: 'placeValue' }])
  })
  test('powerFirstWrong: (2 + 3)² -> 13 (each number squared first), concept; null when not a real mistake', () => {
    expect(powerFirstWrong(2, '+', 3, 2)).toEqual({ value: 13, error: 'concept' })
    expect(powerFirstWrong(7, '-', 2, 2)).toEqual({ value: 45, error: 'concept' })
    expect(powerFirstWrong(2, '-', 3, 2)).toBeNull() // 2 − 3 is below zero: never a step in these items
  })
  test('addFirstWrong: 2 + 3² -> 25 (the + done before the power), concept', () => {
    expect(addFirstWrong(2, '+', 3, 2)).toEqual({ value: 25, error: 'concept' })
    expect(addFirstWrong(2, '×', 3, 2)).toEqual({ value: 36, error: 'concept' })
  })
})

describe('evalExpr and firstFalseLine read powers (order-of-ops helpers extended, not copied)', () => {
  test('powers bind to the number or bracket before them', () => {
    expect(evalExpr('2 + 3²')).toBe(11)
    expect(evalExpr('(2 + 3)²')).toBe(25)
    expect(evalExpr('2 × 3² + 1')).toBe(19)
    expect(evalExpr('10⁴')).toBe(10_000)
    expect(evalExpr('2¹⁰')).toBe(1024)
    expect(evalExpr('15² − 4 × 5')).toBe(205)
  })
  test('firstFalseLine finds a false power line', () => {
    expect(firstFalseLine(['1. 5² = 5 × 5', '2. 4³ = 4 × 3', '3. 2⁴ = 2 × 2 × 2 × 2'])).toBe('line2')
  })
})

describe('answer keys (every template × choice count 2–4 × 500 seeds)', () => {
  test.each(allTemplates.map(t => [t.id, t] as const))('%s', (_id, t) => {
    for (const n of [2, 3, 4] as const) {
      for (let seed = 1; seed <= 500; seed++) {
        const item = build(t, seed, n)
        const where = `${t.id} n=${n} seed=${seed}: ${item.prompt}`
        expect(item.skillId, where).toBe(t.skillId)
        expect(item.format, where).toBe(t.format)
        expect(isCorrect(item, t.solve(item)), where).toBe(true)
        // Wording: ≤ 40 words, no "!", sentence case, read-aloud is words only.
        expect(item.prompt.split(/\s+/).length, where).toBeLessThanOrEqual(40)
        expect(item.prompt, where).not.toMatch(/!/)
        expect(item.prompt, where).not.toMatch(/^[a-z]/)
        expectSpeakClean(item.speak)
        expect(item.speak, where).not.toMatch(/[0-9+−×÷=$%|√]/)
        expect(item.speak, where).toMatch(/^[A-Z]/)
        // Every item names its power (classification, Task 10); nothing here is signed.
        expect(item.expOperands, where).toBeDefined()
        expect(item.signed, where).toBeUndefined()
        if (item.answer.kind !== 'choice') expect(item.answer.kind, where).toBe('number')
        if (item.choices) {
          expect(new Set(item.choices.map(c => c.id)).size, where).toBe(item.choices.length)
          expect(new Set(item.choices.map(c => c.label)).size, where).toBe(item.choices.length)
          for (const c of item.choices) {
            if (item.answer.kind === 'choice' && c.id === item.answer.choiceId) { expect(c.error, where).toBeUndefined(); continue }
            expect(isCorrect(item, c.id), `${where}: wrong choice ${c.label} graded right`).toBe(false)
            expect(c.error, where).toBeDefined()
          }
          if (item.format !== 'spotMistake') {
            expect(item.choices.length, where).toBeLessThanOrEqual(n)
            expect(item.choices.length, where).toBeGreaterThanOrEqual(2)
            // Number and expression choices: no wrong one is worth the right one's value (6³ vs "6 × 6 × 6").
            const right = item.answer.kind === 'choice' ? item.choices.find(c => c.id === (item.answer as { choiceId: string }).choiceId)! : null
            if (right && !/ and /.test(right.label)) {
              const val = (l: string): number => num(l) ?? evalExpr(l)
              for (const c of item.choices) if (c !== right) expect(val(c.label), `${where}: ${c.label} = ${right.label}`).not.toBe(val(right.label))
            }
          }
        }
        if (item.format === 'spotMistake') {
          const lines = item.visual?.kind === 'worked' ? item.visual.lines : []
          expect(item.visual?.kind, where).toBe('worked')
          expect(item.choices!.map(c => c.id), where).toEqual(lines.map((_, i) => `line${i + 1}`))
          expect(new Set(lines).size, where).toBe(lines.length)
          expect(lines.length, where).toBeGreaterThanOrEqual(3)
          expect(firstFalseLine(lines), where).toBe((item.answer as { choiceId: string }).choiceId)
          expect(lines.some(l => /[⁰¹²³⁴⁵⁶⁷⁸⁹]/.test(l)), where).toBe(true)
        }
      }
    }
  })
  test('make is deterministic for a seed', () => {
    for (const t of allTemplates) for (let seed = 1; seed <= 20; seed++) expect(build(t, seed)).toEqual(build(t, seed))
  })
  test('powers and roots are read in words', () => {
    const ev = itemsOf('exp-evaluate', 100, 'symbolic')
    expect(ev.some(i => /squared|cubed|to the \w+ power/.test(i.speak))).toBe(true)
    const rt = itemsOf('sqrt', 100, 'symbolic')
    expect(rt.every(i => /the square root of/.test(i.speak))).toBe(true)
  })
  test('the right line of a spot-the-mistake item moves around (not always the last or the first)', () => {
    for (const id of ['exp-meaning', 'exp-evaluate', 'exp-order-of-ops']) {
      const bad = new Set(itemsOf(id, 200, 'spotMistake').map(i => (i.answer as { choiceId: string }).choiceId))
      expect([id, bad.size >= 3], id).toEqual([id, true])
    }
  })
})

describe('ranges (spec §7.2)', () => {
  test('exp-evaluate: squares to 15², cubes to 5³ and 10³, powers of 2 to 2¹⁰, powers of 10 to 10⁶; each kind appears', () => {
    const items = itemsOf('exp-evaluate', 300)
    const kinds = new Set<string>()
    for (const i of items) {
      const o = i.expOperands as { base: number; exp: number }
      const { base: b, exp: e } = o
      const ok = (e === 2 && b >= 2 && b <= 15) || (e === 3 && ((b >= 2 && b <= 5) || b === 10)) || (b === 2 && e >= 2 && e <= 10) || (b === 10 && e >= 2 && e <= 6)
      expect(ok, `${i.prompt} ${b}^${e}`).toBe(true)
      kinds.add(b === 10 && e !== 3 ? 'ten' : b === 2 && e > 3 ? 'two' : e === 2 ? 'square' : 'cube')
      if (i.format === 'symbolic') {
        expect(powersIn(i.prompt), i.prompt).toEqual([[b, e]])
        if (i.answer.kind === 'number') expect(i.answer.value).toBe(b ** e)
      }
    }
    expect([...kinds].sort()).toEqual(['cube', 'square', 'ten', 'two'])
  })
  test('sqrt: perfect squares to 225 plus 400, 900, 2,500 and 10,000; estimates between whole numbers below 225', () => {
    const allowed = new Set([...Array.from({ length: 15 }, (_, k) => (k + 1) ** 2), 400, 900, 2500, 10_000])
    let estimates = 0
    let big = 0
    for (const i of itemsOf('sqrt', 300)) {
      const m = /√([\d,]+)/.exec(i.prompt)!
      const n = Number(m[1].replace(/,/g, ''))
      if (/between/.test(i.prompt)) {
        estimates++
        expect(allowed.has(n), i.prompt).toBe(false)
        expect(n, i.prompt).toBeLessThan(225)
        expect(n, i.prompt).toBeGreaterThan(4)
        for (const c of i.choices!) expect(c.label, i.prompt).toMatch(/^(\d+) and (\d+)$/)
        for (const c of i.choices!) { const [x, y] = c.label.split(' and ').map(Number); expect(y, c.label).toBe(x + 1) }
      } else {
        expect(allowed.has(n), i.prompt).toBe(true)
        if (n >= 400) big++
        expect(n, i.prompt).toBeGreaterThan(1)
      }
    }
    expect(estimates).toBeGreaterThan(20)
    expect(big).toBeGreaterThan(0)
  })
  test('exp-order-of-ops: every step a whole number ≥ 0, every expression has a power, answers ≤ 999', () => {
    const items = itemsOf('exp-order-of-ops', 400)
    for (const i of items) {
      const exprs = i.format === 'spotMistake'
        ? (i.visual as { lines: string[] }).lines.flatMap(l => /^\d+\. (.+) = (.+)$/.exec(l)!.slice(1, 3))
        : [/^(.+) = \?$/.exec(i.prompt)![1]]
      for (const e of exprs) {
        const { value, seen } = steps(e)
        for (const v of [value, ...seen]) { expect(Number.isInteger(v), `${e}: ${v}`).toBe(true); expect(v, e).toBeGreaterThanOrEqual(0) }
      }
      expect(exprs[0], i.prompt).toMatch(/[⁰¹²³⁴⁵⁶⁷⁸⁹]/)
      if (i.format === 'symbolic') expect(steps(exprs[0]).value, i.prompt).toBeLessThanOrEqual(999)
    }
    // Both shapes from spec §7.2: a power inside a sum (2 + 3²) and a bracket raised to a power ((2 + 3)²).
    expect(items.some(i => /\)[²³]/.test(i.prompt))).toBe(true)
    expect(items.some(i => /[+−] \d+[²³]/.test(i.prompt))).toBe(true)
  })
})

describe('skill-specific items', () => {
  test('exp-meaning: square and cube tile pictures name the matching power; the side is the base', () => {
    const vis = itemsOf('exp-meaning', 300, 'visual')
    expect(vis.some(i => i.visual?.kind === 'tileSquare' && !i.visual.cube)).toBe(true)
    expect(vis.some(i => i.visual?.kind === 'tileSquare' && i.visual.cube)).toBe(true)
    for (const i of vis) {
      const v = i.visual!
      expect(v.kind).toBe('tileSquare')
      if (v.kind !== 'tileSquare') continue
      expect(powersIn(i.prompt)[0], i.prompt).toEqual([v.side, v.cube ? 3 : 2])
      expect(v.side).toBeGreaterThanOrEqual(2)
      expect(v.side).toBeLessThanOrEqual(v.cube ? 5 : 9)
      expect(i.prompt, i.prompt).toMatch(v.cube ? /cube/ : /square/)
    }
  })
  test('exp-meaning: "which means" items never read the answer aloud (no "times", "plus" in the speak)', () => {
    for (const i of [...itemsOf('exp-meaning', 200, 'visual'), ...itemsOf('exp-meaning', 200, 'symbolic')]) {
      if (/^Which means|Which means the same as \d/.test(i.prompt) || i.format === 'visual') expect(i.speak, i.prompt).not.toMatch(/times|plus/)
    }
  })
  test('exp-meaning: the base-times-exponent (3 × 4) and swapped (4 × 4 × 4) choices both appear, tagged concept', () => {
    const cs = itemsOf('exp-meaning', 200, 'symbolic', 4).flatMap(i => i.choices!)
    expect(cs.some(c => /^\d+ × \d+$/.test(c.label) && c.error === 'concept')).toBe(true)
    expect(cs.some(c => /\+/.test(c.label) && c.error === 'concept')).toBe(true)
    expect(cs.some(c => /^[⁰¹²³⁴⁵⁶⁷⁸⁹\d]+$/.test(c.label))).toBe(true) // the other way round: "6 × 6 × 6" -> 6³
  })
  test('exp-evaluate choices carry the tagged wrongs: base × exponent and swapped (concept), a zero too many or few (placeValue)', () => {
    const cs = itemsOf('exp-evaluate', 300, 'symbolic', 4).filter(i => i.choices).map(i => ({ i, o: i.expOperands as { base: number; exp: number } }))
    expect(cs.some(({ i, o }) => i.choices!.some(c => num(c.label) === o.base * o.exp && c.error === 'concept'))).toBe(true)
    expect(cs.some(({ i, o }) => i.choices!.some(c => num(c.label) === o.exp ** o.base && c.error === 'concept'))).toBe(true)
    expect(cs.some(({ i }) => i.choices!.some(c => c.error === 'placeValue'))).toBe(true)
    // Typed items exist too.
    expect(itemsOf('exp-evaluate', 100, 'symbolic').some(i => i.answer.kind === 'number')).toBe(true)
  })
  test('sqrt: the halved root (√49 -> 24.5) is a concept choice; the picture is a square of n tiles with side √n', () => {
    const cs = itemsOf('sqrt', 300, 'symbolic', 4).flatMap(i => i.choices ?? [])
    expect(cs.some(c => c.label === '24.5' && c.error === 'concept') || cs.some(c => /\.5$/.test(c.label) && c.error === 'concept')).toBe(true)
    for (const i of itemsOf('sqrt', 200, 'visual')) {
      expect(i.visual?.kind, i.prompt).toBe('tileSquare')
      if (i.visual?.kind !== 'tileSquare') continue
      expect(i.visual.cube).toBeUndefined()
      const n = Number(/√([\d,]+)/.exec(i.prompt)![1])
      expect(i.visual.side ** 2, i.prompt).toBe(n)
      expect(i.visual.side).toBeLessThanOrEqual(10)
    }
  })
  test('sqrt estimates: the right pair is not always in the middle of the listed pairs (R13: no giveaway by position)', () => {
    for (const n of [3, 4] as const) {
      const where = new Set<number>()
      for (const i of itemsOf('sqrt', 400, 'symbolic', n).filter(x => /between/.test(x.prompt))) {
        const sorted = [...i.choices!].sort((p, q) => Number(p.label.split(' ')[0]) - Number(q.label.split(' ')[0]))
        where.add(sorted.findIndex(c => c.id === (i.answer as { choiceId: string }).choiceId))
      }
      expect([n, where.size >= 3], `positions ${[...where]}`).toEqual([n, true])
    }
  })
  test('exp-order-of-ops: choice items offer the + before the power (2 + 3² -> 25) and the power taken first ((2 + 3)² -> 13), concept', () => {
    const items = itemsOf('exp-order-of-ops', 400, 'symbolic', 4).filter(i => i.choices)
    expect(items.length).toBeGreaterThan(50)
    let addFirst = 0, powerFirst = 0
    for (const i of items) {
      const expr = /^(.+) = \?$/.exec(i.prompt)![1]
      let m = /^(\d+) ([+×]) (\d+)([²³])$/.exec(expr)
      if (m) {
        const w = addFirstWrong(Number(m[1]), m[2] as '+' | '×', Number(m[3]), supNum(m[4]))!
        if (i.choices!.some(c => num(c.label) === w.value && c.error === 'concept')) addFirst++
      }
      m = /^\((\d+) ([+−]) (\d+)\)([²³])$/.exec(expr)
      if (m) {
        const w = powerFirstWrong(Number(m[1]), m[2] === '+' ? '+' : '-', Number(m[3]), supNum(m[4]))
        if (w && i.choices!.some(c => num(c.label) === w.value && c.error === 'concept')) powerFirst++
      }
    }
    expect(addFirst).toBeGreaterThan(0)
    expect(powerFirst).toBeGreaterThan(0)
  })
})

describe('honest choices (Task 8 review fix round 1)', () => {
  /** The key flanked by both neighbours: x − 1 and x + 1 for numbers; bᵉ⁻¹ and bᵉ⁺¹ for powers of the same base. */
  function flanked(i: Item): boolean {
    const key = i.choices!.find(c => c.id === (i.answer as { choiceId: string }).choiceId)!.label
    const others = i.choices!.map(c => c.label).filter(l => l !== key)
    const k = num(key)
    if (k !== null) { const vs = others.map(num); return vs.includes(k - 1) && vs.includes(k + 1) }
    const p = /^(\d+)([⁰¹²³⁴⁵⁶⁷⁸⁹]+)$/.exec(key)
    if (!p) return false
    const [b, e] = [Number(p[1]), supNum(p[2])]
    const ps = others.flatMap(l => powersIn(l)).filter(([x]) => x === b).map(([, y]) => y)
    return ps.includes(e - 1) && ps.includes(e + 1)
  }

  test.each(allTemplates.filter(t => t.format !== 'spotMistake').map(t => [t.id, t] as const))('%s: the key is not flanked by both neighbours (≤ 10% at 4 choices)', (_id, t) => {
    const items = Array.from({ length: 500 }, (_, s) => build(t, s + 1, 4)).filter(i => i.answer.kind === 'choice')
    const rate = items.filter(flanked).length / Math.max(1, items.length)
    expect([t.id, rate <= 0.1], `${t.id}: ${(rate * 100).toFixed(1)}% of ${items.length}`).toEqual([t.id, true])
  })

  test('every distractor has one stable tag: the same prompt and choice always carry the same error, whatever the seed', () => {
    for (const t of allTemplates) {
      const tags = new Map<string, string | undefined>()
      for (const n of [2, 3, 4] as const) {
        for (let seed = 1; seed <= 500; seed++) {
          const i = build(t, seed, n)
          for (const c of i.choices ?? []) {
            if (i.format === 'spotMistake') continue
            const key = `${i.prompt} | ${c.label}`
            if (tags.has(key)) expect(c.error, `${t.id}: ${key}`).toBe(tags.get(key))
            else tags.set(key, c.error)
          }
        }
      }
    }
  })

  test('no two choices of an expression item are worth the same (never "7 × 2" with "7 + 7"); b × e is not offered when b = e', () => {
    for (const i of [...itemsOf('exp-meaning', 300, 'visual', 4), ...itemsOf('exp-meaning', 300, 'symbolic', 4)]) {
      const vals = i.choices!.map(c => evalExpr(c.label))
      expect(new Set(vals).size, i.prompt).toBe(vals.length)
      const { base, exp } = i.expOperands as { base: number; exp: number }
      if (base === exp) for (const c of i.choices!) expect(c.label, i.prompt).not.toBe(`${base} × ${exp}`)
    }
  })

  test('√400 -> 200 is halved (concept), never placeValue; √100 -> 100 is the number itself, not a zero slip', () => {
    const tagOf = (n: number, v: number): Set<string | undefined> => new Set(itemsOf('sqrt', 500, 'symbolic', 4)
      .filter(i => i.prompt === `What is √${n.toLocaleString('en-US')}?` && i.choices)
      .flatMap(i => i.choices!.filter(c => num(c.label) === v).map(c => c.error)))
    expect(tagOf(400, 200)).toEqual(new Set(['concept']))
    for (const tag of tagOf(100, 100)) expect(tag).not.toBe('placeValue')
  })

  test('b(b + 1) fact wrongs only for squares up to 12², never 10²', () => {
    for (const i of itemsOf('exp-evaluate', 500, 'symbolic', 4)) {
      const { base, exp } = i.expOperands as { base: number; exp: number }
      if (exp === 2 && (base > 12 || base === 10)) expect(i.choices?.some(c => c.error === 'fact') ?? false, i.prompt).toBe(false)
    }
  })

  test('sqrt pictures do not hint at the side; a halved estimate pair never has v ÷ 2 as an end', () => {
    for (const i of itemsOf('sqrt', 200, 'visual')) expect(i.prompt, i.prompt).toMatch(/^This square is made of \d+ tiles\. What is √\d+\?$/)
    for (const i of itemsOf('sqrt', 500, 'symbolic', 4).filter(x => /between/.test(x.prompt))) {
      const v = Number(/√(\d+)/.exec(i.prompt)![1])
      for (const c of i.choices!.filter(x => x.error === 'concept')) {
        const [lo, hi] = c.label.split(' and ').map(Number)
        expect(lo < v / 2 && v / 2 < hi, `${i.prompt} ${c.label}`).toBe(true)
      }
    }
  })
})
