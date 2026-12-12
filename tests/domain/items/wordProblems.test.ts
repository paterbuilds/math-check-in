import { describe, expect, test } from 'vitest'
import { answerText, isCorrect, parseDecimal, parseFraction, parseMoney } from '../../../src/domain/answers'
import { decCmp, decEq, decMul, decNorm, decShift } from '../../../src/domain/decimals'
import { ignorePoint } from '../../../src/domain/items/decimalCommon'
import { moneyLabel as moneyLabelOf } from '../../../src/domain/decimals'
import { fracText } from '../../../src/domain/fractions'
import { createRng } from '../../../src/domain/rng'
import { SKILLS } from '../../../src/domain/skillmap'
import { instantiate, templatesFor } from '../../../src/domain/items/generator'
import { registerAllTemplates } from '../../../src/domain/items'
import { DECIMAL_WORD_TEMPLATES } from '../../../src/domain/items/decimalWords'
import { FRACTION_WORD_TEMPLATES } from '../../../src/domain/items/fractionWords'
import { MEASUREMENT_WORD_TEMPLATES } from '../../../src/domain/items/measurementWords'
import { RATIO_PERCENT_WORD_TEMPLATES } from '../../../src/domain/items/ratioPercentWords'
import { WORD_TEMPLATES as STAGE1_WORD_TEMPLATES } from '../../../src/domain/items/wordProblems'
import { NEGATIVE_WORD_TEMPLATES } from '../../../src/domain/items/negativeWords'
import { EXPONENT_WORD_TEMPLATES } from '../../../src/domain/items/exponentWords'
import { sciValue, scisIn, isNormalised } from '../../../src/domain/items/sciNotation'
import { evalExpr, numbersIn } from '../../../src/domain/items/wholeOpsCommon'
import { toWords } from '../../../src/domain/items/numberSense'
import { formatNumber as formatN } from '../../../src/domain/items/distractors'
import { readSigned, sCalc } from '../../../src/domain/items/negativeCommon'
import { sEq } from '../../../src/domain/signedDec'
import type { Dec, Item } from '../../../src/domain/types'
import { expectSpeakClean } from '../../helpers/speakClean'
import { cueBound, cueRates } from '../../helpers/cueBattery'

registerAllTemplates()
const WORD_TEMPLATES = [...STAGE1_WORD_TEMPLATES, ...FRACTION_WORD_TEMPLATES, ...MEASUREMENT_WORD_TEMPLATES, ...DECIMAL_WORD_TEMPLATES, ...RATIO_PERCENT_WORD_TEMPLATES, ...NEGATIVE_WORD_TEMPLATES, ...EXPONENT_WORD_TEMPLATES]
const MEASURABLE = SKILLS.filter(s => !s.teacherCheckOnly && s.formats.includes('word') && WORD_TEMPLATES.some(t => t.skillId === s.id))
const build = (t: (typeof WORD_TEMPLATES)[number], seed: number): Item => instantiate(t, createRng(seed), seed, (((seed % 3) + 2) as 2 | 3 | 4))
const BANNED = ['candy', 'toy', 'cookie jar', 'teacher said', 'recess', 'sticker', 'puppy', 'cookie', 'school', 'cartoon', 'test score', 'grade', 'game points', 'video game']
const words = (s: string): number => s.trim().split(/\s+/).length

describe('word problem coverage', () => {
  test('each measurable skill with word templates has >= 3 distinct word stories', () => {
    expect(MEASURABLE.length).toBe(62)
    expect(MEASURABLE.filter(s => s.strand === 'exponents').map(s => s.id).sort()).toEqual(['exp-evaluate', 'exp-order-of-ops', 'sci-notation', 'sqrt'])
    expect(MEASURABLE.filter(s => s.strand === 'negatives')).toHaveLength(7)
    expect(MEASURABLE.filter(s => s.strand === 'fractions')).toHaveLength(11)
    expect(MEASURABLE.filter(s => s.strand === 'measurement')).toHaveLength(9)
    expect(MEASURABLE.filter(s => s.strand === 'decimals')).toHaveLength(7)
    expect(MEASURABLE.filter(s => s.strand === 'ratiosPercent')).toHaveLength(9)
    for (const s of MEASURABLE) {
      const own = WORD_TEMPLATES.filter(t => t.skillId === s.id)
      const stories = new Set(own.map(t => (t.rungId ? t.id.slice(0, -(t.rungId.length + 1)) : t.id)))
      expect(stories.size, s.id).toBeGreaterThanOrEqual(3)
      for (const t of own) {
        expect(t.format).toBe('word')
        expect(t.id).toContain(`${s.id}.story.`)
      }
      for (const r of s.ladder ?? []) {
        expect(own.filter(t => t.rungId === r.id).length, `${s.id}/${r.id}`).toBeGreaterThanOrEqual(3)
      }
    }
  })
  test('ids are unique, distinct from existing word templates, and registered', () => {
    const ids = WORD_TEMPLATES.map(t => t.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const s of MEASURABLE) expect(templatesFor(s.id).some(t => t.format === 'word'), s.id).toBe(true)
    for (const t of WORD_TEMPLATES) expect(templatesFor(t.skillId, t.rungId).some(x => x.id === t.id), t.id).toBe(true)
  })
})

describe.each(WORD_TEMPLATES.map(t => [t.id, t] as const))('word template %s', (_id, t) => {
  test('answer key matches independent solve, 500 seeds; reading load and wording', () => {
    for (let seed = 1; seed <= 500; seed++) {
      const it = build(t, seed)
      expect(it.skillId).toBe(t.skillId)
      expect(it.format).toBe('word')
      expect(it.templateId).toBe(t.id)
      if (t.rungId) expect(it.rungId).toBe(t.rungId)
      expect(isCorrect(it, t.solve(it)), `${it.id}: ${it.prompt}`).toBe(true)
      expect(words(it.prompt), it.prompt).toBeLessThanOrEqual(40)
      expect(it.prompt + it.speak).not.toMatch(/!/)
      expect(it.speak).not.toMatch(/[×÷−+=$]/)
      const lower = it.prompt.toLowerCase()
      for (const b of BANNED) expect(lower, `${it.id} mentions ${b}`).not.toContain(b)
      if (it.choices) {
        const n = (seed % 3) + 2
        // Ruling T7 sweep: a Stage 4 item shows fewer choices (at least 2) when n of its honest wrongs cannot be fair.
        const stage4 = ['negatives', 'exponents'].includes(SKILLS.find(s => s.id === it.skillId)!.strand)
        if (stage4) expect(it.choices.length).toBeGreaterThanOrEqual(2)
        if (stage4) expect(it.choices.length).toBeLessThanOrEqual(n)
        else expect(it.choices).toHaveLength(n)
        expect(new Set(it.choices.map(c => c.label)).size).toBe(it.choices.length)
        for (const c of it.choices.filter(c => !isCorrect(it, c.id))) {
          expect(c.error, `${it.id} ${c.label}`).toBeDefined()
          const swapped: Item = { ...it, answer: { kind: 'choice', choiceId: c.id } }
          expect(isCorrect(swapped, t.solve(swapped)), `${it.id} wrong choice ${c.label}`).toBe(false)
        }
      }
    }
  })
})

test('compare stories never name more accounts than the choices shown', () => {
  const counts = ['two', 'three', 'four']
  for (const t of WORD_TEMPLATES.filter(x => x.skillId === 'compare-order')) {
    for (const n of [2, 3, 4] as const) {
      for (let seed = 1; seed <= 20; seed++) {
        const item = instantiate(t, createRng(seed), seed, n)
        for (const w of counts.filter((_, i) => i + 2 !== item.choices!.length)) expect(item.prompt.split(/\W+/), t.id).not.toContain(w)
      }
    }
  }
})

test('fraction word answers are fractions or whole numbers, never decimals', () => {
  for (const t of FRACTION_WORD_TEMPLATES) {
    for (let seed = 1; seed <= 200; seed++) {
      const it = build(t, seed)
      expect(['fraction', 'number']).toContain(it.answer.kind)
      expect(answerText(it), it.id).toMatch(/^\d+(?: \d+\/\d+|\/\d+)?$/)
      expect(it.prompt, it.id).not.toMatch(/\d\.\d/)
    }
  }
})

test('a count never sits next to a fraction unless it is an intended mixed number', () => {
  for (const t of FRACTION_WORD_TEMPLATES) {
    for (let seed = 1; seed <= 200; seed++) {
      const it = build(t, seed)
      const mixed = it.prompt.match(/\d+ \d+\/\d+/g) ?? []
      const intended: string[] = []
      for (const f of [it.fracOperands?.a, it.fracOperands?.b]) if (f && f.whole > 0 && f.num > 0) intended.push(fracText(f))
      // A to-improper story shows one mixed number (the answer is its improper form).
      if (it.answer.kind === 'fraction' && it.answer.form === 'improper') intended.push(fracText({ ...it.answer.value, whole: Math.floor(it.answer.value.num / it.answer.value.den), num: it.answer.value.num % it.answer.value.den }))

      expect([...mixed].sort(), `${it.id}: ${it.prompt}`).toEqual([...intended].sort())
    }
  }
})

describe('measurement word problems', () => {
  test('speech has no digits, no picture is needed, and only money uses decimals', () => {
    for (const t of MEASUREMENT_WORD_TEMPLATES) {
      for (let seed = 1; seed <= 200; seed++) {
        const it = build(t, seed)
        expect(it.speak, `${it.id}: ${it.speak}`).not.toMatch(/\d/)
        expect(it.visual, it.id).toBeUndefined()
        if (!it.skillId.startsWith('money-')) expect(answerText(it), it.id).not.toMatch(/\d\.\d/)
        expect(it.prompt.replace(/\$\d[\d,]*\.\d{2}/g, ''), `${it.id}: ${it.prompt}`).not.toMatch(/\d\.\d/)
      }
    }
  })
  test('a count never sits next to a fraction unless it is the amount being converted', () => {
    for (const t of MEASUREMENT_WORD_TEMPLATES) {
      for (let seed = 1; seed <= 200; seed++) {
        const it = build(t, seed)
        const mixed = it.prompt.match(/\d+ \d+\/\d+/g) ?? []
        const a = it.fracOperands?.a
        const intended = a && a.whole > 0 && a.num > 0 ? [fracText(a)] : []
        expect(mixed, `${it.id}: ${it.prompt}`).toEqual(intended)
      }
    }
  })
})

describe('decimal word problems', () => {
  const MONEY_NOT_DCC = /\$(?!\d[\d,]*\.\d{2}(?!\.?\d))/
  test('money is always written $d.cc, speech has no digits or symbols, answers have at most 3 places', () => {
    for (const t of DECIMAL_WORD_TEMPLATES) {
      for (let seed = 1; seed <= 300; seed++) {
        const it = build(t, seed)
        expect(it.prompt, `${it.id}: ${it.prompt}`).not.toMatch(MONEY_NOT_DCC)
        for (const c of it.choices ?? []) expect(c.label, `${it.id}: ${c.label}`).not.toMatch(MONEY_NOT_DCC)
        expect(it.speak, `${it.id}: ${it.speak}`).not.toMatch(/[0-9+−×÷=/$%()]/)
        expect(it.visual, it.id).toBeUndefined()
        if (it.answer.kind === 'decimal') expect(it.answer.places, it.id).toBeLessThanOrEqual(3)
        for (const c of it.choices ?? []) {
          const v = parseDecimal(c.label.replace(/^\$/, ''))
          if (v) expect(v.places, `${it.id}: ${c.label}`).toBeLessThanOrEqual(3)
        }
      }
    }
  })
  test('typed operation stories carry decOperands that give the answer', () => {
    let seen = 0
    for (const t of DECIMAL_WORD_TEMPLATES.filter(x => ['dec-add-sub', 'dec-multiply', 'dec-divide'].includes(x.skillId))) {
      for (let seed = 1; seed <= 100; seed++) {
        const it = build(t, seed)
        expect(it.decOperands, it.id).toBeDefined()
        if (it.answer.kind !== 'choice') seen++
      }
    }
    expect(seen).toBeGreaterThan(300)
  })
  // dec-compare is multiple choice only: which value is picked is the diagnosis.
  test('both typed and multiple-choice items appear for every decimal skill but compare', () => {
    for (const skillId of new Set(DECIMAL_WORD_TEMPLATES.map(t => t.skillId).filter(s => s !== 'dec-compare'))) {
      const items = DECIMAL_WORD_TEMPLATES.filter(t => t.skillId === skillId).flatMap(t => Array.from({ length: 60 }, (_, i) => build(t, i + 1)))
      expect(items.some(i => i.answer.kind === 'choice'), skillId).toBe(true)
      expect(items.some(i => i.answer.kind !== 'choice'), skillId).toBe(true)
    }
  })
})

describe('decimal word problems: sample-review regressions', () => {
  const items = (id: string, seeds = 300): Item[] => {
    const t = DECIMAL_WORD_TEMPLATES.find(x => x.id === id)!
    return Array.from({ length: seeds }, (_, i) => build(t, i + 1))
  }
  test('deli weights are at least 0.2 pound', () => {
    for (const id of ['dec-meaning.story.deli', 'dec-add-sub.story.deli', 'dec-compare.story.deli']) {
      for (const it of items(id)) for (const w of it.prompt.match(/\d+\.\d+/g) ?? []) expect(Number(w), `${id}: ${it.prompt}`).toBeGreaterThanOrEqual(0.2)
    }
  })
  test('compare stories tag exactly one whole-number-thinking pick', () => {
    for (const id of ['dec-compare.story.deli', 'dec-compare.story.routes', 'dec-compare.story.fabric']) {
      for (const it of items(id)) expect(it.choices!.filter(c => c.error === 'wholeNumberThinking'), `${id}: ${it.prompt}`).toHaveLength(1)
    }
  })
  test('time card rounding never lands on a whole number of hours', () => {
    for (const it of items('dec-round.story.timecard').filter(i => i.answer.kind === 'decimal')) expect(answerText(it), it.prompt).toMatch(/\.\d$/)
  })
  test('one item from a pack costs at least $1.00', () => {
    for (const it of items('dec-divide.story.unitprice').filter(i => i.answer.kind === 'money')) expect((it.answer as { cents: number }).cents, it.prompt).toBeGreaterThanOrEqual(100)
  })
})

describe('decimal word problems: review round 1 regressions', () => {
  const items = (id: string, seeds = 300): Item[] => {
    const t = DECIMAL_WORD_TEMPLATES.find(x => x.id === id)!
    return Array.from({ length: seeds }, (_, i) => build(t, i + 1))
  }
  const ops = DECIMAL_WORD_TEMPLATES.filter(t => ['dec-add-sub', 'dec-multiply', 'dec-divide'].includes(t.skillId))
  test('money stories keep 2 written places in decOperands and offer no point-ignored total', () => {
    for (const t of ops) {
      for (const it of items(t.id)) {
        const shown: string[] = it.prompt.match(/\$[\d,]+\.\d{2}/g) ?? []
        const ops2 = [it.decOperands!.a, it.decOperands!.b].filter(d => d.places === 2 && shown.includes(moneyLabelOf(d)))
        expect(ops2.length, `${it.id}: ${it.prompt}`).toBe(shown.length)
        if (it.answer.kind !== 'choice' || !it.choices![0].label.startsWith('$')) continue
        const pi = ignorePoint(it.decOperands!.a, it.decOperands!.b, it.decOperands!.op)
        if (pi) for (const c of it.choices!) expect(parseDecimal(c.label.slice(1))!, `${it.id}: ${c.label}`).not.toEqual(decNorm(pi.value))
      }
    }
  })
  test('no operation story offers 0 as a choice', () => {
    for (const t of ops) for (const it of items(t.id)) for (const c of it.choices ?? []) expect(c.label, `${it.id}: ${it.prompt}`).not.toMatch(/^\$?0(\.0+)?$/)
  })
  test('trip rounding: rounding to a tenth is never the whole-mile answer', () => {
    for (const it of items('dec-round.story.trip')) {
      const x = /shows ([\d.]+) miles/.exec(it.prompt)![1]
      expect(x, it.prompt).toMatch(/\.\d{2}$/)
      expect(Number(x.slice(-2, -1)) === 9 && Number(x.slice(-1)) >= 5 || Number(x.slice(-2, -1)) === 0 && Number(x.slice(-1)) < 5, it.prompt).toBe(false)
    }
  })
  test('a battery or a drink from a pack costs under $2.00', () => {
    for (const it of items('dec-divide.story.unitprice').filter(i => /batteries|drinks/.test(i.prompt) && i.answer.kind === 'money')) {
      expect((it.answer as { cents: number }).cents, it.prompt).toBeLessThan(200)
    }
  })
})

describe('ratio and percent word problems', () => {
  const MONEY_NOT_DCC = /\$(?!\d[\d,]*\.\d{2}(?!\.?\d))/
  const items = (t: (typeof RATIO_PERCENT_WORD_TEMPLATES)[number], seeds = 300): Item[] => Array.from({ length: seeds }, (_, i) => build(t, i + 1))
  const percentsIn = (s: string): number[] => (s.match(/[\d.]+(?=%)/g) ?? []).map(Number)

  test('money is $d.cc; speech is all words (no %, no clock time); percent answers ≤ 2 places; no pictures', () => {
    for (const t of RATIO_PERCENT_WORD_TEMPLATES) {
      for (const it of items(t)) {
        const where = `${it.id}: ${it.prompt}`
        expect(it.prompt, where).not.toMatch(MONEY_NOT_DCC)
        for (const c of it.choices ?? []) expect(c.label, `${where} ${c.label}`).not.toMatch(MONEY_NOT_DCC)
        expect(it.speak, `${it.id}: ${it.speak}`).not.toMatch(/[0-9+−×÷=/$%()]/)
        expect(it.speak, `${it.id}: ${it.speak}`).not.toMatch(/o'clock|\boh\b/i)
        expect(it.visual, it.id).toBeUndefined()
        // Ratios are written "3 to 2" or "3 : 2", never "3:2".
        for (const x of [it.prompt, ...(it.choices ?? []).map(c => c.label)]) expect(x, where).not.toMatch(/\d:\d/)
        if (it.answer.kind === 'decimal' && it.answer.percent) expect(decNorm({ units: it.answer.units, places: it.answer.places }).places, where).toBeLessThanOrEqual(2)
        if (it.answer.kind === 'decimal') expect(decNorm({ units: it.answer.units, places: it.answer.places }).places, where).toBeLessThanOrEqual(3)
        if (it.answer.kind === 'money') expect(it.answer.cents, where).toBeGreaterThan(0)
        for (const c of it.choices ?? []) if (c.label.endsWith('%')) expect(decNorm(parseDecimal(c.label, true)!).places, `${where} ${c.label}`).toBeLessThanOrEqual(2)
      }
    }
  })
  test('every typed item, and every item with number choices, carries ratioPctOperands', () => {
    for (const t of RATIO_PERCENT_WORD_TEMPLATES) {
      for (const it of items(t, 100)) {
        const numeric = it.answer.kind !== 'choice' || it.choices!.some(c => parseDecimal(c.label.replace(/^\$/, ''), true) !== null || /^\d+\/\d+$/.test(c.label))
        if (numeric) expect(it.ratioPctOperands, `${it.id}: ${it.prompt}`).toBeDefined()
      }
    }
  })
  test('both typed and multiple-choice items appear for every ratio and percent skill', () => {
    for (const skillId of new Set(RATIO_PERCENT_WORD_TEMPLATES.map(t => t.skillId))) {
      const all = RATIO_PERCENT_WORD_TEMPLATES.filter(t => t.skillId === skillId).flatMap(t => items(t, 60))
      expect(all.some(i => i.answer.kind === 'choice'), skillId).toBe(true)
      expect(all.some(i => i.answer.kind !== 'choice'), skillId).toBe(true)
    }
  })
  test('calculator skills keep realistic numbers: tax 5–9%, tips 15/18/20%, raises 2–8%, interest for whole years', () => {
    const apps = RATIO_PERCENT_WORD_TEMPLATES.filter(t => t.skillId === 'pct-applications').flatMap(t => items(t))
    for (const it of apps) {
      const [p] = percentsIn(it.prompt)
      if (/tax/.test(it.prompt)) expect(p >= 5 && p <= 9, it.prompt).toBe(true)
      if (/\btip\b/.test(it.prompt)) expect([15, 18, 20], it.prompt).toContain(p)
      if (/interest/.test(it.prompt)) expect(it.prompt, it.prompt).toMatch(/\b[2-5] years\b/)
    }
    expect(apps.some(i => /tax/.test(i.prompt)) && apps.some(i => /\btip\b/.test(i.prompt)) && apps.some(i => /interest/.test(i.prompt)) && apps.some(i => /off/.test(i.prompt))).toBe(true)
    for (const it of RATIO_PERCENT_WORD_TEMPLATES.filter(t => t.id === 'pct-change.story.raise').flatMap(t => items(t))) {
      const ps = percentsIn(it.prompt)
      const q = it.answer.kind === 'decimal' ? it.answer.units / 10 ** it.answer.places : ps[0]
      if (it.answer.kind === 'decimal' || ps.length) expect(q >= 2 && q <= 8, it.prompt).toBe(true)
    }
  })
})

describe('ratio and percent word problems: sample-review regressions', () => {
  const items = (id: string, seeds = 300): Item[] => {
    const t = RATIO_PERCENT_WORD_TEMPLATES.find(x => x.id === id)!
    return Array.from({ length: seeds }, (_, i) => build(t, i + 1))
  }
  const all = (): Item[] => RATIO_PERCENT_WORD_TEMPLATES.flatMap(t => items(t.id, 200))
  test('"an 18-ounce", "an 8%", never "a 18" or "a 8"', () => {
    for (const it of all()) expect(it.prompt, it.id).not.toMatch(/\b[Aa] (8|11|18|8\d)(\.\d+)?\b/)
  })
  test('money is never read as an adjective ("fifty dollars paycheck", "forty dollars grocery budget")', () => {
    for (const it of all()) expect(it.speak, `${it.id}: ${it.speak}`).not.toMatch(/(dollars|cents) (paycheck|[a-z ]*budget)\b/)
  })
  test('rate stories never offer the two numbers multiplied ($17,152.00 an hour)', () => {
    for (const id of ['unit-rate.story.paycheck', 'unit-rate.story.mileage', 'unit-rate.story.ounce']) {
      for (const it of items(id).filter(i => i.choices)) {
        const product = decMul(it.decOperands!.a, it.decOperands!.b)
        for (const c of it.choices!) expect(decEq(parseDecimal(c.label.replace(/^\$/, ''))!, product), `${id}: ${it.prompt} ${c.label}`).toBe(false)
      }
    }
  })
  test('realistic amounts: under a cup a serving, round map scales, breakfast and lunch under $45.00, sale items at least $30.00', () => {
    for (const it of items('proportion.story.recipe')) { const [a, b] = it.prompt.match(/\d+/g)!.map(Number); expect(b, it.prompt).toBeLessThan(a) }
    for (const it of items('proportion.story.scale').filter(i => /map/.test(i.prompt))) expect([5, 10, 15, 20, 25, 30, 40, 50], it.prompt).toContain(Number(/for (\d+) miles/.exec(it.prompt)![1]))
    for (const it of items('pct-applications.story.tip').filter(i => /breakfast|lunch/.test(i.prompt))) expect(parseMoney(/\$[\d,]+\.\d{2}/.exec(it.prompt)![0])!, it.prompt).toBeLessThan(4500)
    for (const it of items('pct-applications.story.sale')) expect(parseMoney(/\$[\d,]+\.\d{2}/.exec(it.prompt)![0])!, it.prompt).toBeGreaterThanOrEqual(3000)
  })
  test('no calculator in pct-find: a deposit or money spent is whole dollars', () => {
    for (const id of ['pct-find.story.budget', 'pct-find.story.deposit']) {
      for (const it of items(id)) for (const m of it.prompt.match(/\$[\d,]+\.\d{2}/g)!) expect(m, it.prompt).toMatch(/\.00$/)
    }
  })
})

describe('ratio and percent word problems: review fix round 1', () => {
  const items = (id: string, seeds = 300): Item[] => {
    const t = RATIO_PERCENT_WORD_TEMPLATES.find(x => x.id === id)!
    return Array.from({ length: seeds }, (_, i) => build(t, i + 1))
  }
  const value = (label: string): Dec | null => parseDecimal(label.replace(/^\$/, ''), true)
  const rightOf = (it: Item): Dec => value(it.choices!.find(c => c.id === (it.answer as { choiceId: string }).choiceId)!.label)!
  test('"What fraction of the price comes off?" never offers 1 or more', () => {
    for (const it of items('pct-convert.story.fraction').filter(i => i.choices)) {
      for (const c of it.choices!) { const f = parseFraction(c.label)!; expect(f.whole === 0 && f.num < f.den, `${it.prompt} ${c.label}`).toBe(true) }
    }
  })
  test('a deposit story never offers the deposit itself', () => {
    for (const it of items('pct-find.story.deposit').filter(i => i.choices)) {
      const shown = it.prompt.match(/\$[\d,]+\.\d{2}/g)!
      for (const c of it.choices!) expect(shown, it.prompt).not.toContain(c.label)
    }
  })
  test('stories never offer a placeValue choice ten times the answer or more (no ÷ 100, × 10)', () => {
    const ids = ['unit-rate.story.paycheck', 'unit-rate.story.mileage', 'unit-rate.story.ounce', 'proportion.story.recipe', 'proportion.story.scale',
      'proportion.story.crew', 'pct-of-number.story.savings', 'pct-of-number.story.rent', 'pct-of-number.story.boxes', 'pct-find.story.deposit']
    for (const id of ids) {
      for (const it of items(id).filter(i => i.choices)) {
        const ten = decShift(rightOf(it), 1)
        for (const c of it.choices!.filter(x => x.error === 'placeValue')) expect(decCmp(value(c.label)!, ten) < 0, `${id}: ${it.prompt} ${c.label}`).toBe(true)
      }
    }
  })
  test('unit-rate stories divide by a friendly number (no calculator)', () => {
    const friendly: Record<string, number[]> = { 'unit-rate.story.paycheck': [10, 20, 25, 30, 40], 'unit-rate.story.mileage': [5, 10, 12, 15], 'unit-rate.story.ounce': [10, 12, 16, 20] }
    for (const [id, set] of Object.entries(friendly)) {
      for (const it of items(id)) {
        const b = it.decOperands!.b
        expect(b.places, it.prompt).toBe(0)
        expect(set, it.prompt).toContain(b.units)
        expect(it.decOperands!.a.places === 0 || /\$/.test(it.prompt), it.prompt).toBe(true) // whole miles
      }
    }
  })
  test('the benchmark story never offers digits run together (34% for three quarters)', () => {
    for (const it of items('pct-meaning.story.benchmark').filter(i => i.choices)) expect(it.choices!.some(c => c.error === 'wholeNumberThinking'), it.prompt).toBe(false)
  })
})

describe('negative-number word problems', () => {
  const items = (t: (typeof NEGATIVE_WORD_TEMPLATES)[number], seeds = 300): Item[] => Array.from({ length: seeds }, (_, i) => build(t, i + 1))
  const OPS = ['neg-add', 'neg-subtract', 'neg-dec-add-sub', 'neg-mul-div']
  const CONTEXT = /temperature|°F|°C|degrees|bank|balance|overdrawn|owe|borrow|pay|sea level|elevation|feet|diver|parking|garage|level|profit|loss|lost|yards|bill|deposit/
  test('speech reads every sign and symbol in words; signs are true minus; adult contexts; no pictures', () => {
    for (const t of NEGATIVE_WORD_TEMPLATES) {
      for (const it of items(t)) {
        const where = `${it.id}: ${it.prompt}`
        expectSpeakClean(it.speak)
        expect(it.speak, `${it.id}: ${it.speak}`).not.toMatch(/[0-9+−×÷=/$%()°]/)
        expect(it.prompt, where).not.toMatch(/(?<![A-Za-z])-(?![A-Za-z])/)
        expect(it.prompt, where).not.toMatch(/\$−|\$-/)
        expect(it.prompt, where).toMatch(CONTEXT)
        expect(it.visual, it.id).toBeUndefined()
        if (it.answer.kind !== 'choice') expect(it.signed, where).toBe(true)
      }
    }
  })
  test('operation stories carry signedOperands that give the answer; every one shows a negative in the question or answer', () => {
    let typed = 0
    for (const t of NEGATIVE_WORD_TEMPLATES.filter(x => OPS.includes(x.skillId))) {
      for (const it of items(t, 200)) {
        const where = `${it.id}: ${it.prompt}`
        const ops = it.signedOperands!
        expect(ops, where).toBeDefined()
        const right = sCalc(ops.a, ops.op, ops.b)!
        expect(isCorrect(it, t.solve(it)), where).toBe(true)
        if (it.answer.kind === 'choice') {
          const label = it.choices!.find(c => c.id === (it.answer as { choiceId: string }).choiceId)!.label
          expect(sEq(readSigned(label)!, right), where).toBe(true)
        } else typed++
        expect(right.d.units, where).not.toBe(0)
        expect(/−/.test(it.prompt) || (right.neg && right.d.units !== 0), where).toBe(true)
      }
    }
    expect(typed).toBeGreaterThan(600)
  })
  test('ranges: neg-add and neg-subtract sizes ≤ 99; neg-mul-div factors ≤ 12 with whole quotients; decimals ≤ 2 places under 1,000', () => {
    const size = (d: Dec): number => d.units / 10 ** d.places
    for (const t of NEGATIVE_WORD_TEMPLATES.filter(x => OPS.includes(x.skillId))) {
      for (const it of items(t, 200)) {
        const { a, b, op } = it.signedOperands!
        const r = sCalc(a, op, b)!
        const where = `${it.id}: ${it.prompt}`
        if (t.skillId === 'neg-add' || t.skillId === 'neg-subtract') for (const v of [a, b, r]) { expect(v.d.places, where).toBe(0); expect(v.d.units, where).toBeLessThanOrEqual(99) }
        if (t.skillId === 'neg-mul-div') {
          expect(r.d.places, where).toBe(0)
          const [f1, f2] = op === '×' ? [a.d.units, b.d.units] : [b.d.units, r.d.units]
          expect(f1 >= 2 && f1 <= 12 && f2 >= 2 && f2 <= 12, where).toBe(true)
        }
        if (t.skillId === 'neg-dec-add-sub') for (const v of [a, b, r]) { expect(v.d.places, where).toBeLessThanOrEqual(2); expect(size(v.d), where).toBeLessThan(1000) }
      }
    }
  })
  test('sample-review regressions: no "one degrees", "1 levels", "dollars bill", ",?" or a drop under 3 degrees', () => {
    for (const t of NEGATIVE_WORD_TEMPLATES) {
      for (const it of items(t)) {
        const where = `${it.id}: ${it.prompt}`
        expect(it.speak, where).not.toMatch(/(?<![-\w]|point )one degrees\b/)
        expect(it.prompt, where).not.toMatch(/(?<![\d.])1 (levels|degrees|feet|yards|plays|hours|minutes|days)\b/)
        expect(it.speak, where).not.toMatch(/(dollars|cents) bill\b/)
        expect(it.prompt, where).not.toMatch(/,\?/)
        if (t.id === 'abs-value.story.temperature') { const o = it.signedOperands!; expect(sCalc(o.a, o.op, o.b)!.d.units, where).toBeGreaterThanOrEqual(3) }
      }
    }
  })
  test('compare stories are multiple choice and tag exactly one digits pick; other skills show both typed and choice items', () => {
    for (const t of NEGATIVE_WORD_TEMPLATES.filter(x => x.skillId === 'neg-compare')) {
      for (const it of items(t)) {
        expect(it.answer.kind, it.id).toBe('choice')
        expect(it.choices!.filter(c => c.error === 'wholeNumberThinking'), `${it.id}: ${it.prompt}`).toHaveLength(1)
      }
    }
    // Ruling T8: neg-meaning and neg-subtract stories are typed (their wording fixes the answer's sign); so are the
    // neg-mul-div stories (final review I1).
    const typedOnly = ['neg-meaning', 'neg-subtract', 'neg-mul-div']
    for (const skillId of new Set(NEGATIVE_WORD_TEMPLATES.map(t => t.skillId).filter(s => s !== 'neg-compare'))) {
      const all = NEGATIVE_WORD_TEMPLATES.filter(t => t.skillId === skillId).flatMap(t => items(t, 60))
      expect(all.some(i => i.answer.kind === 'choice'), skillId).toBe(!typedOnly.includes(skillId))
      expect(all.some(i => i.answer.kind !== 'choice'), skillId).toBe(true)
    }
  })
})

describe('exponent word problems (Task 10)', () => {
  const items = (t: (typeof EXPONENT_WORD_TEMPLATES)[number], seeds = 300, n?: 2 | 3 | 4): Item[] =>
    Array.from({ length: seeds }, (_, i) => (n ? instantiate(t, createRng(i + 1), i + 1, n) : build(t, i + 1)))
  const CONTEXT = /room|floor|tiles?|garden|bed|lot|garage|yard|crate|storage|box|bytes|switches|code|patio|rugs?|kitchen|island|sun|people|live|photo|song|video|document|millimeters|cell|virus|hair|paper|bacteri/
  const keyLabel = (i: Item): string => i.choices!.find(c => c.id === (i.answer as { choiceId: string }).choiceId)!.label
  const SQUARES = new Set([...Array.from({ length: 15 }, (_, k) => (k + 1) ** 2), 400, 900, 2500, 10_000])
  const spokenIn = (speak: string, v: number): boolean => new RegExp(`(?<![\\w-])${toWords(v)}(?![\\w-])`).test(speak)

  test('≥ 3 stories for each of exp-evaluate, sqrt, exp-order-of-ops and sci-notation; ids and formats', () => {
    for (const id of ['exp-evaluate', 'sqrt', 'exp-order-of-ops', 'sci-notation']) {
      expect(EXPONENT_WORD_TEMPLATES.filter(t => t.skillId === id).length, id).toBeGreaterThanOrEqual(3)
    }
    for (const t of EXPONENT_WORD_TEMPLATES) { expect(t.format).toBe('word'); expect(t.id).toMatch(/^[a-z-]+\.story\.[a-z]+$/) }
  })
  test('adult contexts; speech is clean words (Ruling P1); no pictures; every item names its power or number', () => {
    for (const t of EXPONENT_WORD_TEMPLATES) {
      for (const it of items(t)) {
        const where = `${it.id}: ${it.prompt}`
        expectSpeakClean(it.speak)
        expect(it.speak, `${it.id}: ${it.speak}`).not.toMatch(/[0-9+−×÷=/$%()√|]/)
        expect(it.speak, where).toMatch(/^[A-Z]/)
        expect(it.prompt, where).toMatch(/^[A-Z]/)
        expect(it.prompt, where).toMatch(CONTEXT)
        expect(it.prompt.toLowerCase(), where).not.toMatch(/negative|decimal|whole number|round/)
        expect(it.visual, it.id).toBeUndefined()
        expect(it.expOperands, where).toBeDefined()
        expect(it.signed, where).toBeUndefined()
      }
    }
  })
  test('powers and roots stay in range: rooms 8–15 feet, crates 2–5 or 10 feet, codes 2⁴–2¹⁰ or 10³–10⁶, roots of the §7.2 squares', () => {
    for (const t of EXPONENT_WORD_TEMPLATES.filter(x => x.skillId === 'exp-evaluate' || x.skillId === 'sqrt')) {
      for (const it of items(t)) {
        const { base: b, exp: e } = it.expOperands as { base: number; exp: number }
        const where = `${it.id}: ${it.prompt}`
        if (t.id === 'exp-evaluate.story.room') expect(e === 2 && b >= 8 && b <= 15, where).toBe(true)
        if (t.id === 'exp-evaluate.story.crate') expect(e === 3 && [2, 3, 4, 5, 10].includes(b), where).toBe(true)
        if (t.id === 'exp-evaluate.story.codes') expect((b === 2 && e >= 4 && e <= 10) || (b === 10 && e >= 3 && e <= 6), where).toBe(true)
        if (t.skillId === 'sqrt') { expect(e, where).toBe(2); expect(SQUARES.has(b * b), where).toBe(true); expect(it.prompt, where).toContain(formatN(b * b)) }
      }
    }
  })
  test('order-of-operations stories carry their expression: it has a power, gives the answer, and every step is whole', () => {
    for (const t of EXPONENT_WORD_TEMPLATES.filter(x => x.skillId === 'exp-order-of-ops')) {
      for (const it of items(t)) {
        const { expr } = it.expOperands as { expr?: string }
        const where = `${it.id}: ${it.prompt}`
        expect(expr, where).toMatch(/[²³]/)
        const value = evalExpr(expr!)
        expect(Number.isInteger(value) && value > 0, where).toBe(true)
        expect(isCorrect(it, it.answer.kind === 'choice' ? it.choices!.find(c => c.label === formatN(value))!.id : String(value)), where).toBe(true)
      }
    }
  })
  test('scientific notation: exponents 3–8 or −1 to −5, normalised, places + |exponent| ≤ 6 when small; small typed answers use the 6-place pad', () => {
    for (const t of EXPONENT_WORD_TEMPLATES.filter(x => x.skillId === 'sci-notation')) {
      for (const it of items(t)) {
        const s = it.expOperands as { mantissa: Dec; exp: number }
        const where = `${it.id}: ${it.prompt}`
        expect(s.exp >= 3 && s.exp <= 8 || s.exp >= -5 && s.exp <= -1, where).toBe(true)
        expect(isNormalised(s.mantissa), where).toBe(true)
        if (s.exp < 0) expect(s.mantissa.places - s.exp, where).toBeLessThanOrEqual(6)
        const v = sciValue(s)
        expect(v.places > 0 || v.units <= 999_999_999, where).toBe(true)
        if (it.answer.kind === 'decimal') expect(it.padPlaces, where).toBe(6)
        else expect(it.padPlaces, where).toBeUndefined()
        if (it.answer.kind === 'choice') {
          // standard -> scientific: the prompt shows the regular number; exactly one choice is normalised and worth it.
          expect(it.choices!.filter(c => { const [x] = scisIn(c.label); return isNormalised(x.mantissa) && decEq(sciValue(x), v) }), where).toHaveLength(1)
          expect(it.speak, where).not.toMatch(/times|power/)
        } else expect(scisIn(it.prompt), where).toHaveLength(1)
      }
    }
  })
  test('the read-aloud never says the answer, and the prompt never shows it', () => {
    for (const t of EXPONENT_WORD_TEMPLATES.filter(x => x.skillId !== 'sci-notation')) {
      for (const it of items(t)) {
        const v = it.answer.kind === 'number' ? it.answer.value : Number(keyLabel(it).replace(/,/g, ''))
        expect(spokenIn(it.speak, v), `${it.id}: ${it.speak} (${v})`).toBe(false)
        expect(numbersIn(it.prompt), `${it.id}: ${it.prompt}`).not.toContain(v)
      }
    }
  })
  test('typed and multiple-choice items appear for exp-order-of-ops and sci-notation; sqrt and exp-evaluate stories are typed (Ruling T7)', () => {
    // Every exp-evaluate story's key is a perfect square or cube, or a power written in the prompt, and its honest slips
    // are not (room, crate, codes); every honest slip of a small root is larger than the root (garden, lot, tiles).
    const typed = EXPONENT_WORD_TEMPLATES.filter(t => t.skillId === 'sqrt' || t.skillId === 'exp-evaluate').flatMap(t => [2, 3, 4].flatMap(n => items(t, 100, n as 2 | 3 | 4)))
    expect(typed.every(i => i.answer.kind === 'number')).toBe(true)
    for (const id of ['exp-order-of-ops', 'sci-notation']) {
      const all = EXPONENT_WORD_TEMPLATES.filter(t => t.skillId === id).flatMap(t => items(t, 60))
      expect(all.some(i => i.answer.kind === 'choice'), id).toBe(true)
      expect(all.some(i => i.answer.kind !== 'choice'), id).toBe(true)
    }
  })
  test('no giveaway: the key is never between x − 1 and x + 1 (number choices) nor between 10ᵉ⁻¹ and 10ᵉ⁺¹, and no exponent repeats', () => {
    for (const t of EXPONENT_WORD_TEMPLATES) {
      for (const n of [3, 4] as const) {
        let max = 0, min = 0, total = 0
        for (const it of items(t, 500, n).filter(i => i.choices)) {
          const key = keyLabel(it)
          const where = `${it.id} n=${n}: ${it.prompt}`
          if (t.skillId === 'sci-notation') {
            const k = scisIn(key)[0].exp
            const es = it.choices!.map(c => scisIn(c.label)[0].exp)
            expect(es.includes(k - 1) && es.includes(k + 1), where).toBe(false)
            expect(new Set(es).size, where).toBe(es.length)
            total++
            if (k === Math.max(...es)) max++
            if (k === Math.min(...es)) min++
          } else {
            const vs = it.choices!.map(c => Number(c.label.replace(/,/g, '')))
            const k = Number(key.replace(/,/g, ''))
            expect(vs.includes(k - 1) && vs.includes(k + 1), where).toBe(false)
            total++
            if (k === Math.max(...vs)) max++
            if (k === Math.min(...vs)) min++
          }
        }
        // Number stories now spread every rank evenly (rankedChoices, Ruling T7; the cue battery below is the stricter check);
        // scientific
        // notation (sciChoices, as Task 9) up to 44% the largest exponent at n=3 and 41% at n=4 (all-large population, storage).
        const bound = t.skillId === 'sci-notation' ? 0.6 : n === 3 ? 0.45 : 0.35
        if (total) {
          expect(max / total, `${t.id} n=${n}: key the largest`).toBeLessThanOrEqual(bound)
          expect(min / total, `${t.id} n=${n}: key the smallest`).toBeLessThanOrEqual(bound)
        }
      }
    }
  })
  test('Ruling T7 cue battery: no single-rule guess beats chance + 15 points at n = 2, 3, 4 (1000 seeds per story)', () => {
    const bad: string[] = []
    for (const t of EXPONENT_WORD_TEMPLATES) {
      for (const n of [2, 3, 4] as const) {
        const its = items(t, 1000, n).filter(i => i.choices)
        for (const size of [2, 3, 4]) {
          const rates = cueRates(its.filter(i => i.choices!.length === size))
          for (const [rule, v] of Object.entries(rates)) if (v > cueBound(size) + 1e-9) bad.push(`${t.id} n=${n}: ${rule} ${(100 * v).toFixed(0)}%`)
        }
      }
    }
    expect(bad).toEqual([])
  }, 120_000)
  test('choices are mostly the tagged slips: ≥ 1 tagged wrong in every item, and ≥ 1.5 on average at n=3', () => {
    for (const t of EXPONENT_WORD_TEMPLATES) {
      for (const n of [2, 3, 4] as const) {
        const its = items(t, 500, n).filter(i => i.choices)
        let tagged = 0
        for (const it of its) {
          const k = it.choices!.filter(c => c.error && c.error !== 'unknown').length
          expect(k, `${t.id} n=${n}: ${it.prompt} ${it.choices!.map(c => c.label).join(' | ')}`).toBeGreaterThanOrEqual(1)
          tagged += k
        }
        if (n === 3 && its.length) expect(tagged / its.length, `${t.id} mean tagged wrongs at n=3`).toBeGreaterThanOrEqual(1.5)
      }
    }
  })
  test('keypad codes and switch panels are typed (a round key among choices is a giveaway); states have at most about 40 million people', () => {
    for (const it of items(EXPONENT_WORD_TEMPLATES.find(t => t.id === 'exp-evaluate.story.codes')!)) expect(it.answer.kind, it.prompt).toBe('number')
    for (const it of items(EXPONENT_WORD_TEMPLATES.find(t => t.id === 'sci-notation.story.population')!, 500).filter(i => / state\./.test(i.prompt))) {
      const s = it.expOperands as { mantissa: Dec; exp: number }
      expect(sciValue(s).units, it.prompt).toBeLessThanOrEqual(40_000_000)
    }
  })
  test('every distractor has one stable tag: the same prompt and choice always carry the same error, whatever the seed', () => {
    for (const t of EXPONENT_WORD_TEMPLATES) {
      const tags = new Map<string, string | undefined>()
      for (const n of [2, 3, 4] as const) {
        for (const it of items(t, 500, n)) {
          for (const c of it.choices ?? []) {
            const key = `${it.prompt} | ${c.label}`
            if (tags.has(key)) expect(c.error, `${t.id}: ${key}`).toBe(tags.get(key))
            else tags.set(key, c.error)
          }
        }
      }
    }
  })
})

describe('exponent word problems: sample-review regressions', () => {
  const its = (id: string, seeds = 600): Item[] => {
    const t = EXPONENT_WORD_TEMPLATES.find(x => x.id === id)!
    return [2, 3, 4].flatMap(n => Array.from({ length: seeds }, (_, i) => instantiate(t, createRng(i + 1), i + 1, n as 2 | 3 | 4)))
  }
  test('a square room is a believable size: a living room or meeting room is at least 11 feet on a side', () => {
    const rooms = its('exp-evaluate.story.room')
    expect(rooms.some(i => /living room|meeting room/.test(i.prompt))).toBe(true)
    for (const i of rooms) {
      const s = Number(/measures (\d+) feet/.exec(i.prompt)![1])
      if (/living room|meeting room/.test(i.prompt)) expect(s, i.prompt).toBeGreaterThanOrEqual(11)
    }
  })
  test('order-of-operations story choices are a believable size: every wrong is more than a tenth of the answer', () => {
    // 10 − 3² = 1 square foot of a 10-foot kitchen's floor is not an answer anyone would weigh against 91.
    let seen = 0
    for (const id of ['exp-order-of-ops.story.patio', 'exp-order-of-ops.story.island', 'exp-order-of-ops.story.rugs']) {
      for (const i of its(id).filter(x => x.choices)) {
        const key = Number(i.choices!.find(c => c.id === (i.answer as { choiceId: string }).choiceId)!.label.replace(/,/g, ''))
        for (const c of i.choices!) {
          seen++
          expect(Number(c.label.replace(/,/g, '')), `${i.prompt} ${c.label}`).toBeGreaterThan(key / 10)
        }
      }
    }
    expect(seen).toBeGreaterThan(500)
  })
})
