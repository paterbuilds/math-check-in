import { describe, expect, test } from 'vitest'
import { isCorrect, parseMoney, parseTime } from '../../../src/domain/answers'
import { createRng } from '../../../src/domain/rng'
import { SKILLS } from '../../../src/domain/skillmap'
import { speakMath } from '../../../src/domain/speakMath'
import { instantiate, templatesFor } from '../../../src/domain/items/generator'
import type { ItemTemplate } from '../../../src/domain/items/generator'
import { registerAllTemplates, registerMeasurement } from '../../../src/domain/items'
import type { Item } from '../../../src/domain/types'

registerAllTemplates()

/** Task 10 covers these four skills' non-word formats; Task 11 adds the units and instrument skills. */
const TASK10_SKILLS = ['time-read', 'time-elapsed', 'money-count', 'money-change']
const skills = SKILLS.filter(s => TASK10_SKILLS.includes(s.id))
const allTemplates: ItemTemplate[] = SKILLS.filter(s => s.strand === 'measurement').flatMap(s => templatesFor(s.id))
const build = (t: ItemTemplate, seed: number): Item => instantiate(t, createRng(seed), seed, ((seed % 3) + 2) as 2 | 3 | 4)
const sum = (xs: number[]): number => xs.reduce((a, b) => a + b, 0)

describe('registration and coverage', () => {
  test('time and money skills have templates for every declared non-word format, and only declared formats', () => {
    expect(skills.map(s => s.id)).toEqual(TASK10_SKILLS)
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
    for (const t of templatesFor('time-elapsed')) {
      const spans = Array.from({ length: 200 }, (_, i) => interval(build(t, i + 1)))
      // Past 12 the clock face starts again, so the end reads earlier than the start.
      expect(spans.some(([a, b]) => b < a), t.id).toBe(true)
      // Crossing an hour: the end's minutes are fewer than the start's.
      expect(spans.some(([a, b]) => b > a && b % 60 < a % 60), t.id).toBe(true)
    }
  })
  test('elapsed answers come as clock times and as durations', () => {
    for (const t of templatesFor('time-elapsed')) {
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
    for (const t of templatesFor('money-change')) for (let seed = 1; seed <= 300; seed++) {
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
