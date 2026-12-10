import { describe, expect, test } from 'vitest'
import { isCorrect, parseFraction, parseMoney, parseTime } from '../../../src/domain/answers'
import { fracValueEq } from '../../../src/domain/fractions'
import { createRng } from '../../../src/domain/rng'
import { SKILLS } from '../../../src/domain/skillmap'
import { speakMath } from '../../../src/domain/speakMath'
import { instantiate, templatesFor } from '../../../src/domain/items/generator'
import type { ItemTemplate } from '../../../src/domain/items/generator'
import { registerAllTemplates, registerMeasurement } from '../../../src/domain/items'
import { CUSTOMARY, METRIC, customaryWrongs, hundredMinutes, invertedConversion, powerOfTenOff, wrongFactor } from '../../../src/domain/items/units'
import type { Frac, Item } from '../../../src/domain/types'

registerAllTemplates()

/** Tasks 10 and 11 cover every measurement skill's non-word formats (Task 12 adds the word problems). */
const MEASUREMENT_SKILLS = ['time-read', 'time-elapsed', 'money-count', 'money-change', 'units-choose', 'units-customary', 'units-metric', 'read-ruler', 'read-scale-gauge']
const skills = SKILLS.filter(s => MEASUREMENT_SKILLS.includes(s.id))
const allTemplates: ItemTemplate[] = SKILLS.filter(s => s.strand === 'measurement').flatMap(s => templatesFor(s.id))
/** The picture and symbol formats (word stories have their own suite in wordProblems.test.ts). */
const nonWord = (skillId: string): ItemTemplate[] => templatesFor(skillId).filter(t => t.format !== 'word')
const build = (t: ItemTemplate, seed: number): Item => instantiate(t, createRng(seed), seed, ((seed % 3) + 2) as 2 | 3 | 4)
const sum = (xs: number[]): number => xs.reduce((a, b) => a + b, 0)

describe('registration and coverage', () => {
  test('every measurement skill has templates for every declared non-word format, and only declared formats', () => {
    expect(skills.map(s => s.id)).toEqual(MEASUREMENT_SKILLS)
    for (const s of skills) {
      for (const fmt of s.formats.filter(x => x !== 'word')) expect(templatesFor(s.id).some(t => t.format === fmt), `${s.id}/${fmt}`).toBe(true)
    }
    for (const t of allTemplates) expect(SKILLS.find(s => s.id === t.skillId)!.formats, t.id).toContain(t.format)
  })
  test('is idempotent', () => {
    const before = allTemplates.length
    registerMeasurement(); registerAllTemplates()
    expect(SKILLS.filter(s => s.strand === 'measurement').flatMap(s => templatesFor(s.id)).length).toBe(before)
  })
})

describe.each(allTemplates.map(t => [t.id, t] as const))('template %s', (_id, t) => {
  test('solve agrees with the answer, wrong choices are wrong, speech has words only (500 seeds)', () => {
    for (let seed = 1; seed <= 500; seed++) {
      const it = build(t, seed)
      const where = `${it.id}: ${it.prompt} ${JSON.stringify(it.visual)}`
      expect(it.skillId).toBe(t.skillId)
      expect(it.format).toBe(t.format)
      expect(it.prompt.split(/\s+/).length, where).toBeLessThanOrEqual(40)
      expect(it.speak, where).not.toMatch(/\d:\d/)
      expect(it.speak, where).not.toMatch(/\$\d+\./)
      expect(it.speak, where).not.toMatch(/[\d$]/)
      expect(isCorrect(it, t.solve(it)), where).toBe(true)
      if (it.choices) {
        const n = (seed % 3) + 2
        // Spot-the-mistake: every worked line is a choice, whatever the choice count (user decision 2026-12-09).
        const expected = it.visual?.kind === 'worked' ? it.visual.lines.length : n
        expect(it.choices, where).toHaveLength(expected)
        expect(new Set(it.choices.map(c => c.id)).size).toBe(expected)
        expect(new Set(it.choices.map(c => c.label)).size).toBe(expected)
        const wrong = it.choices.filter(c => !isCorrect(it, c.id))
        expect(wrong).toHaveLength(expected - 1)
        for (const c of wrong) {
          expect(c.error, `${where} ${c.label}`).toBeDefined()
          const swapped: Item = { ...it, answer: { kind: 'choice', choiceId: c.id } }
          expect(isCorrect(swapped, t.solve(swapped)), `${where} wrong choice ${c.label}`).toBe(false)
        }
      } else if (it.answer.kind === 'money') {
        expect(it.answer.cents, where).toBeGreaterThan(0)
        const wrongItem: Item = { ...it, answer: { kind: 'money', cents: it.answer.cents + 1 } }
        expect(isCorrect(wrongItem, t.solve(wrongItem))).toBe(false)
      } else if (it.answer.kind === 'time') {
        const a = it.answer
        if (a.mode === 'clock') { expect(a.hours, where).toBeGreaterThanOrEqual(1); expect(a.hours, where).toBeLessThanOrEqual(12) }
        else expect(a.hours * 60 + a.minutes, where).toBeGreaterThan(0)
        expect(a.minutes, where).toBeLessThanOrEqual(59)
        const wrongItem: Item = { ...it, answer: { ...a, minutes: (a.minutes + 1) % 60 } }
        expect(isCorrect(wrongItem, t.solve(wrongItem))).toBe(false)
      } else if (it.answer.kind === 'number') {
        expect(Number.isInteger(it.answer.value) && it.answer.value > 0, where).toBe(true)
        const wrongItem: Item = { ...it, answer: { kind: 'number', value: it.answer.value + 1 } }
        expect(isCorrect(wrongItem, t.solve(wrongItem))).toBe(false)
      } else if (it.answer.kind === 'fraction') {
        const v = it.answer.value
        expect(v.num, where).toBeGreaterThan(0)
        expect(v.num, where).toBeLessThan(v.den)
        const wrongItem: Item = { ...it, answer: { kind: 'fraction', value: { ...v, num: v.num + 1 } } }
        expect(isCorrect(wrongItem, t.solve(wrongItem))).toBe(false)
      } else throw new Error(`unexpected answer kind ${it.answer.kind}`)
    }
  })
})

describe('read aloud (Review Focus #5)', () => {
  test.each([
    ['7:45', 'seven forty-five'],
    ['12:00', "twelve o'clock"],
    ['9:05', 'nine oh five'],
    ['$13.45', 'thirteen dollars and forty-five cents'],
    ['$0.55', 'fifty-five cents'],
    ['$20.00', 'twenty dollars'],
    ['The shift lasts 8 hours 30 minutes.', 'The shift lasts eight hours thirty minutes.'],
    ['How much time passes from 9:45 in the morning to 6:15 in the evening?', 'How much time passes from nine forty-five in the morning to six fifteen in the evening?'],
  ])('speakMath("%s") is "%s"', (text, words) => {
    expect(speakMath(text)).toBe(words)
  })
})

describe('time questions', () => {
  test('clock pictures mostly sit on 5-minute marks, with some exact minutes', () => {
    const minutes = Array.from({ length: 200 }, (_, i) => build(templatesFor('time-read').find(t => t.format === 'visual')!, i + 1).visual)
      .map(v => (v?.kind === 'clock' ? v.minutes : -1))
    expect(minutes.every(m => m >= 0 && m <= 59)).toBe(true)
    const onFive = minutes.filter(m => m % 5 === 0).length
    expect(onFive).toBeGreaterThan(100)
    expect(onFive).toBeLessThan(200)
  })
  test('time-read symbolic goes both ways: words to clock time, and clock time to words', () => {
    const t = templatesFor('time-read').find(x => x.format === 'symbolic')!
    const items = Array.from({ length: 100 }, (_, i) => build(t, i + 1))
    expect(items.some(i => /quarter|half|past|to \d|o'clock/.test(i.prompt) && i.choices!.every(c => /^\d{1,2}:\d{2}$/.test(c.label)))).toBe(true)
    expect(items.some(i => /\d:\d{2}/.test(i.prompt) && i.choices!.every(c => /past|to|o'clock/.test(c.label)))).toBe(true)
    expect(items.some(i => i.prompt.includes('quarter to'))).toBe(true)
  })
  test('how-long questions name the part of the day for every time (never hinge on am/pm)', () => {
    for (const t of templatesFor('time-elapsed')) for (let seed = 1; seed <= 300; seed++) {
      const it = build(t, seed)
      if (it.answer.kind !== 'time' || it.answer.mode !== 'duration') continue
      const times = it.prompt.match(/\d{1,2}:\d{2}( in the (morning|afternoon|evening)| noon)?/g) ?? []
      for (const x of times) expect(x, it.prompt).toMatch(/morning|afternoon|evening|noon/)
      if (it.visual?.kind === 'clock') expect(it.prompt).toMatch(/leaves in the (morning|afternoon) at the time on the clock/)
    }
  })

  /** [start, end] of an elapsed item on the clock face (minutes past 12), read from the picture, the text and the answer. */
  function interval(it: Item): [number, number] {
    const face = (h: number, m: number): number => (h % 12) * 60 + m
    const ts: number[] = []
    if (it.visual?.kind === 'clock') ts.push(face(it.visual.hours, it.visual.minutes))
    for (const m of it.prompt.matchAll(/(\d{1,2}):(\d{2})/g)) ts.push(face(Number(m[1]), Number(m[2])))
    if (it.answer.kind === 'time' && it.answer.mode === 'clock') ts.push(face(it.answer.hours, it.answer.minutes))
    expect(ts, it.prompt).toHaveLength(2)
    return / before /.test(it.prompt) ? [ts[1], ts[0]] : [ts[0], ts[1]]
  }

  test('elapsed items include crossing noon or midnight within 200 seeds', () => {
    for (const t of nonWord('time-elapsed')) {
      const spans = Array.from({ length: 200 }, (_, i) => interval(build(t, i + 1)))
      // Past 12 the clock face starts again, so the end reads earlier than the start.
      expect(spans.some(([a, b]) => b < a), t.id).toBe(true)
      // Crossing an hour: the end's minutes are fewer than the start's.
      expect(spans.some(([a, b]) => b > a && b % 60 < a % 60), t.id).toBe(true)
    }
  })
  test('elapsed answers come as clock times and as durations', () => {
    for (const t of nonWord('time-elapsed')) {
      const modes = new Set(Array.from({ length: 100 }, (_, i) => build(t, i + 1).answer).map(a => (a.kind === 'time' ? a.mode : a.kind)))
      expect([...modes].sort(), t.id).toEqual(['clock', 'duration'])
    }
  })
  test('typed time answers read back through parseTime', () => {
    for (const t of templatesFor('time-elapsed')) for (let seed = 1; seed <= 100; seed++) {
      const it = build(t, seed)
      if (it.answer.kind !== 'time') continue
      expect(parseTime(t.solve(it), it.answer.mode), it.prompt).toEqual({ hours: it.answer.hours, minutes: it.answer.minutes })
    }
  })
})

describe('money questions', () => {
  test('money-count totals equal the sum of the pictured bills and coins', () => {
    const t = templatesFor('money-count').find(x => x.format === 'visual')!
    for (let seed = 1; seed <= 500; seed++) {
      const it = build(t, seed)
      if (it.visual?.kind !== 'money' || it.answer.kind !== 'money') throw new Error('expected a money picture and a money answer')
      for (const b of it.visual.bills) expect([100, 500, 1000, 2000]).toContain(b)
      for (const c of it.visual.coins) expect([1, 5, 10, 25]).toContain(c)
      expect(it.answer.cents).toBe(sum(it.visual.bills) + sum(it.visual.coins))
    }
  })
  test('change is made from $5, $10, $20, $50 or $100', () => {
    for (const t of nonWord('money-change')) for (let seed = 1; seed <= 300; seed++) {
      const it = build(t, seed)
      const paid = it.visual?.kind === 'money' ? sum(it.visual.bills) + sum(it.visual.coins)
        : parseMoney(/to the (\$[\d.]+) paid/.exec(it.prompt)![1])!
      expect([500, 1000, 2000, 5000, 10000], it.prompt).toContain(paid)
      if (it.answer.kind === 'money') expect(it.answer.cents).toBeLessThan(paid)
    }
  })
  test('every worked line is a choice at every choice count (2, 3 and 4)', () => {
    for (const t of allTemplates.filter(x => x.format === 'spotMistake')) for (const n of [2, 3, 4] as const) for (let seed = 1; seed <= 200; seed++) {
      const it = instantiate(t, createRng(seed), seed, n)
      if (it.visual?.kind !== 'worked') throw new Error('expected worked lines')
      expect(it.choices!.length, it.id).toBe(it.visual.lines.length)
      expect(it.choices!.map(c => c.id)).toEqual(it.visual.lines.map((_, i) => `line${i + 1}`))
    }
  })
  test('a change count has exactly one wrong line, checked line by line', () => {
    const t = templatesFor('money-change').find(x => x.format === 'spotMistake')!
    for (let seed = 1; seed <= 500; seed++) {
      const it = build(t, seed)
      if (it.visual?.kind !== 'worked' || it.answer.kind !== 'choice') throw new Error('expected worked lines')
      const lines = it.visual.lines
      const cents = (s: string): number[] => (s.match(/\$[\d.]+\d/g) ?? []).map(x => parseMoney(x)!)
      const bad: string[] = []
      let at = cents(lines[0])[0]
      for (const line of lines.slice(1, -1)) {
        const [add, to] = cents(line)
        if (at + add !== to) bad.push(line)
        at = to
      }
      const last = cents(lines[lines.length - 1])
      if (sum(last.slice(0, -1)) !== last[last.length - 1]) bad.push(lines[lines.length - 1])
      expect(bad, lines.join(' | ')).toHaveLength(1)
      expect(`line${lines.indexOf(bad[0]) + 1}`).toBe(it.answer.choiceId)
      // The count ends at the payment.
      expect(at, lines.join(' | ')).toBe(parseMoney(/to the (\$[\d.]+) paid/.exec(it.prompt)![1]))
    }
  })
})

const W = (whole: number): Frac => ({ whole, num: 0, den: 1 })
/** The value the correct answer stands for: a typed number or fraction, or the correct choice's label. */
function answerValue(it: Item): Frac {
  const a = it.answer
  if (a.kind === 'number') return W(a.value)
  if (a.kind === 'fraction') return a.value
  if (a.kind === 'choice') return parseFraction(it.choices!.find(c => c.id === a.choiceId)!.label.replace(/,/g, ''))!
  throw new Error(`unexpected answer kind ${a.kind}`)
}

describe('units questions', () => {
  test('no metric answer is a decimal', () => {
    for (const t of templatesFor('units-metric')) for (let seed = 1; seed <= 500; seed++) {
      const it = build(t, seed)
      const where = `${it.id}: ${it.prompt}`
      expect(it.prompt, where).not.toMatch(/\d\.\d|\//)
      if (it.answer.kind === 'number') expect(Number.isInteger(it.answer.value), where).toBe(true)
      else expect(it.answer.kind, where).toBe('choice')
      for (const c of it.choices ?? []) if (it.visual?.kind !== 'worked') expect(c.label, where).toMatch(/^\d{1,3}(,\d{3})*$/)
      if (it.visual?.kind === 'worked') for (const l of it.visual.lines) expect(l, where).not.toMatch(/\d\.\d|\//)
    }
  })
  test('customary conversions give whole and fraction answers, both ways', () => {
    const t = templatesFor('units-customary').find(x => x.format === 'symbolic')!
    const items = Array.from({ length: 300 }, (_, i) => build(t, i + 1))
    const values = items.map(answerValue)
    expect(values.some(v => v.num === 0)).toBe(true)
    expect(values.some(v => v.num > 0 && v.whole > 0)).toBe(true)
    expect(values.some(v => v.num > 0 && v.whole === 0)).toBe(true)
    expect(items.some(i => /^Change 18 inches to feet\.$/.test(i.prompt) || /inches to feet/.test(i.prompt))).toBe(true)
    expect(items.some(i => /feet to inches/.test(i.prompt))).toBe(true)
    for (const c of CUSTOMARY) expect(items.some(i => i.prompt.includes(c.big[1]) || i.prompt.includes(c.big[0])), c.big[0]).toBe(true)
  })
  test('every unitConversion distractor differs from the correct answer', () => {
    const conv = (a: Frac, f: number, toSmall: boolean): Frac => {
      const n = (a.whole * a.den + a.num) * (toSmall ? f : 1), d = a.den * (toSmall ? 1 : f)
      return { whole: 0, num: n, den: d }
    }
    for (const c of CUSTOMARY) for (const toSmall of [true, false]) for (let n = 1; n <= 40; n++) for (const den of [1, ...c.dens]) {
      const amount: Frac = { whole: 0, num: n, den }
      const right = conv(amount, c.factor, toSmall)
      const wrongs = customaryWrongs(amount, c.factor, toSmall)
      expect(wrongs.length).toBeGreaterThanOrEqual(2)
      for (const w of wrongs) {
        expect(w.error).toBe('unitConversion')
        expect(fracValueEq(w.value, right), `${n}/${den} ${c.small[0]}/${c.big[0]} ${JSON.stringify(w.value)}`).toBe(false)
      }
    }
    // The named slips: 100 minutes in an hour; 12 <-> 10 <-> 16 <-> 8; multiplied instead of divided.
    expect(fracValueEq(hundredMinutes(W(3), true).value, W(300))).toBe(true)
    expect(wrongFactor(W(2), 12, true).map(w => w.value.whole).sort()).toEqual([20, 32])
    expect(wrongFactor(W(3), 16, true).map(w => w.value.whole).sort((a, b) => a - b)).toEqual([24, 30, 36])
    expect(fracValueEq(invertedConversion(W(18), 12, false).value, W(216))).toBe(true)
    expect(powerOfTenOff(3000).map(w => w.value).sort((a, b) => a - b)).toEqual([30, 300, 30000, 300000])
    expect(powerOfTenOff(3000).every(w => w.error === 'placeValue')).toBe(true)
    // In the generated items: some choices carry the tag, and none of them is the right answer.
    let tagged = 0
    for (const t of [...templatesFor('units-customary'), ...templatesFor('units-metric')]) for (let seed = 1; seed <= 500; seed++) {
      const it = build(t, seed)
      for (const c of it.choices ?? []) if (c.error === 'unitConversion') {
        tagged++
        expect(c.id, it.prompt).not.toBe(it.answer.kind === 'choice' ? it.answer.choiceId : '')
        expect(fracValueEq(parseFraction(c.label.replace(/,/g, ''))!, answerValue(it)), it.prompt).toBe(false)
      }
    }
    expect(tagged).toBeGreaterThan(100)
  })
  test('a customary worked conversion carries each line on from the one before, ending in the asked unit', () => {
    const t = templatesFor('units-customary').find(x => x.format === 'spotMistake')!
    for (let seed = 1; seed <= 300; seed++) {
      const it = build(t, seed)
      if (it.visual?.kind !== 'worked') throw new Error('expected worked lines')
      const lines = it.visual.lines
      expect(lines.length).toBeGreaterThanOrEqual(2)
      for (let i = 1; i < lines.length; i++) {
        const prevEnd = /= ([\d,]+) [a-z]+$/.exec(lines[i - 1])![1]
        expect(lines[i], lines.join(' | ')).toMatch(new RegExp(`^\\d+\\. ${prevEnd} `))
      }
      const asked = /change [^ ]+ [a-z]+ to ([a-z]+)\./.exec(it.prompt)![1]
      const lastUnit = /([a-z]+)$/.exec(lines[lines.length - 1])![1]
      expect(CUSTOMARY.some(c => [c.small, c.big].some(n => n.includes(asked) && n.includes(lastUnit))), it.prompt).toBe(true)
    }
  })
})

describe('fix round 1', () => {
  test('Ruling R16: a wrong metric choice equal to the reversed conversion is tagged unitConversion', () => {
    const t = templatesFor('units-metric').find(x => x.format === 'symbolic')!
    let seen = 0
    for (let seed = 1; seed <= 500; seed++) {
      const it = build(t, seed)
      if (!it.choices) continue
      const m = /^Change ([\d,]+) ([a-z]+) to ([a-z]+)\.$/.exec(it.prompt)!
      const amount = Number(m[1].replace(/,/g, ''))
      const c = METRIC.find(x => (x.big.includes(m[2]) && x.small.includes(m[3])) || (x.small.includes(m[2]) && x.big.includes(m[3])))!
      const toSmall = c.big.includes(m[2])
      const reversed = toSmall ? amount / c.factor : amount * c.factor
      const hit = it.choices.find(x => Number(x.label.replace(/,/g, '')) === reversed)
      if (hit) { seen++; expect(hit.error, it.prompt).toBe('unitConversion') }
    }
    expect(seen).toBeGreaterThan(20)
  })
  test('whole-number choice labels of 1,000 or more have thousands commas', () => {
    let big = 0
    for (const t of allTemplates) for (let seed = 1; seed <= 300; seed++) for (const c of build(t, seed).choices ?? []) {
      const m = /^[\d,]+$/.exec(c.label)
      if (!m) continue
      const n = Number(c.label.replace(/,/g, ''))
      if (n >= 1000) { big++; expect(c.label, t.id).toMatch(/^\d{1,3}(,\d{3})+$/) }
    }
    expect(big).toBeGreaterThan(20)
  })
  test('the city-street speedometer reads 45 or less', () => {
    const t = templatesFor('units-choose').find(x => x.format === 'visual')!
    for (let seed = 1; seed <= 300; seed++) {
      const v = build(t, seed).visual
      if (v?.kind === 'gauge' && v.label === 'Speedometer') expect(v.value).toBeLessThanOrEqual(45)
    }
  })
  test('a customary worked conversion sometimes swaps × and ÷, and that line is the mistake', () => {
    const t = templatesFor('units-customary').find(x => x.format === 'spotMistake')!
    let swaps = 0
    for (let seed = 1; seed <= 300; seed++) {
      const it = build(t, seed)
      if (it.visual?.kind !== 'worked' || it.answer.kind !== 'choice') throw new Error('expected worked lines')
      for (const line of it.visual.lines) {
        const m = /^(\d+)\. [\d,]+ ([a-z]+) = [\d,]+ ([×÷]) \d+ [a-z]+ = [\d,]+ ([a-z]+)$/.exec(line)!
        const toSmall = CUSTOMARY.some(c => c.big.includes(m[2]) && c.small.includes(m[4]))
        if ((m[3] === '×') !== toSmall) { swaps++; expect(`line${m[1]}`, it.visual.lines.join(' | ')).toBe(it.answer.choiceId) }
      }
    }
    expect(swaps).toBeGreaterThan(10)
  })
})

describe('instrument questions', () => {
  test('ruler mark is inside the drawn ruler and the answer equals mark / ticksPerUnit', () => {
    const t = templatesFor('read-ruler').find(x => x.format === 'visual')!
    const units = new Set<string>()
    for (let seed = 1; seed <= 500; seed++) {
      const it = build(t, seed)
      const v = it.visual
      if (v?.kind !== 'ruler') throw new Error('expected a ruler')
      units.add(v.unit)
      expect(v.mark, it.id).toBeGreaterThan(0)
      expect(v.mark, it.id).toBeLessThan(v.units * v.ticksPerUnit)
      expect(v.unit === 'in' ? [2, 4, 8] : [10]).toContain(v.ticksPerUnit)
      const expected: Frac = v.unit === 'cm' && /millimeters/.test(it.prompt) ? W(v.mark) : { whole: 0, num: v.mark, den: v.ticksPerUnit }
      expect(fracValueEq(answerValue(it), expected), `${it.prompt} ${JSON.stringify(v)}`).toBe(true)
      if (v.unit === 'cm') expect(it.answer.kind).toBe('number')
    }
    expect([...units].sort()).toEqual(['cm', 'in'])
  })
  test('inch readings are simplified fractions or mixed numbers; an unsimplified entry is accepted', () => {
    const t = templatesFor('read-ruler').find(x => x.format === 'visual')!
    let checked = 0
    for (let seed = 1; seed <= 300; seed++) {
      const it = build(t, seed)
      if (it.answer.kind !== 'fraction' || it.visual?.kind !== 'ruler') continue
      const v = it.answer.value
      expect(v.num).toBeLessThan(v.den)
      const g = (a: number, b: number): number => (b === 0 ? a : g(b, a % b))
      expect(g(v.num, v.den)).toBe(1)
      const raw = `${v.whole > 0 ? `${v.whole} ` : ''}${v.num * 2}/${v.den * 2}`
      expect(isCorrect(it, raw), raw).toBe(true)
      checked++
    }
    expect(checked).toBeGreaterThan(50)
  })
  test('gauge value lies on a tick between min and max', () => {
    let gauges = 0, cups = 0
    for (const t of allTemplates) for (let seed = 1; seed <= 500; seed++) {
      const v = build(t, seed).visual
      if (v?.kind === 'gauge') {
        gauges++
        expect(v.value, JSON.stringify(v)).toBeGreaterThan(v.min)
        expect(v.value, JSON.stringify(v)).toBeLessThan(v.max)
        expect(Number.isInteger((v.value - v.min) / v.step), JSON.stringify(v)).toBe(true)
        expect(Number.isInteger(v.labelEvery / v.step), JSON.stringify(v)).toBe(true)
        expect(Number.isInteger((v.max - v.min) / v.step), JSON.stringify(v)).toBe(true)
      } else if (v?.kind === 'measuringCup') {
        cups++
        expect(v.level).toBeGreaterThan(0)
        expect(v.level).toBeLessThan(v.cups * v.ticksPerCup)
      }
    }
    expect(gauges).toBeGreaterThan(100)
    expect(cups).toBeGreaterThan(50)
  })
  test('thermometers and gram scales read whole units; gas gauges and measuring cups read fractions', () => {
    const t = templatesFor('read-scale-gauge').find(x => x.format === 'visual')!
    const seen = new Set<string>()
    for (let seed = 1; seed <= 500; seed++) {
      const it = build(t, seed)
      const v = it.visual!
      const value = answerValue(it)
      const kind = v.kind === 'gauge' ? v.label : v.kind
      seen.add(kind)
      if (kind === 'Thermometer' || kind === 'Kitchen scale') expect(value.num, it.prompt).toBe(0)
      else expect(value.num, `${kind} ${JSON.stringify(v)}`).toBeGreaterThan(0)
    }
    expect([...seen].sort()).toEqual(['Gas gauge', 'Kitchen scale', 'Thermometer', 'measuringCup'])
  })
  test('unit-choice dials leave the unit off the picture', () => {
    const t = templatesFor('units-choose').find(x => x.format === 'visual')!
    for (let seed = 1; seed <= 100; seed++) {
      const v = build(t, seed).visual
      expect(v?.kind).toBe('gauge')
      if (v?.kind === 'gauge') expect(v.unit).toBe('')
    }
  })
})

describe('student-facing wording and realism (final review)', () => {
  const scanned: ItemTemplate[] = SKILLS.filter(s => s.strand === 'fractions' || s.strand === 'measurement').flatMap(s => templatesFor(s.id))
  test('every fraction and measurement template x 400 seeds: singular marks, no 0 marks, real-world amounts and prices', () => {
    let cups = 0, shelf = 0
    for (const t of scanned) {
      for (let seed = 1; seed <= 400; seed++) {
        const it = build(t, seed)
        const text = [it.prompt, ...(it.visual && 'lines' in it.visual ? it.visual.lines : [])].join('\n')
        expect(text, it.id).not.toMatch(/\b1 marks\b/)
        expect(text, it.id).not.toMatch(/\b0 marks\b/)
        if (/medicine cup/i.test(it.prompt)) {
          cups++
          const m = /marked every (\d+) .* (\d+) marks? above the (\d+)-milliliter/.exec(it.prompt)!
          expect(Number(m[3]) + Number(m[1]) * Number(m[2]), it.prompt).toBeLessThanOrEqual(30)
        }
        if (t.id === 'money-count.story.groceries' || t.id === 'money-change.story.store') {
          const prices = [...it.prompt.matchAll(/ for \$\d+\.(\d\d)/g)].map(m => m[1])
          expect(prices.length, it.prompt).toBeGreaterThan(0)
          for (const c of prices) { shelf++; expect(c, it.prompt).toMatch(/[59]$/) }
        }
        if (/screw ends/.test(it.prompt)) expect(Number(/the (\d+)-centimeter/.exec(it.prompt)![1]), it.prompt).toBeLessThanOrEqual(6)
        if (/lumber|board/.test(it.prompt)) expect(it.prompt, it.id).not.toMatch(/\byards?\b/)
        if (/IV bag/.test(it.prompt)) expect(it.prompt, it.id).toMatch(/\b(1 liter|1,000 milliliters)\b/)
      }
    }
    expect(cups).toBeGreaterThan(50)
    expect(shelf).toBeGreaterThan(200)
  })
})
