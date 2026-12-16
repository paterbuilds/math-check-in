import { describe, expect, test } from 'vitest'
import { createRng } from '../../../src/domain/rng'
import { SKILLS } from '../../../src/domain/skillmap'
import { instantiate, templatesFor } from '../../../src/domain/items/generator'
import type { ItemTemplate } from '../../../src/domain/items/generator'
import { registerAllTemplates } from '../../../src/domain/items'
import type { Item } from '../../../src/domain/types'
import { cueBound, cueRates } from '../../helpers/cueBattery'
import type { CueRates } from '../../helpers/cueBattery'
import { pictureCueRates, printedNumbers, readNumber } from '../../helpers/pictureCues'
import { TREND_LABELS } from '../../../src/domain/items/data/lineGraphs'

registerAllTemplates()

/**
 * The Data part's cue battery (Stage 5 spec §12; rulings 4-T7, 4-T8, 4-T10, 4-T12): every Data choice template at 2, 3
 * and 4 choices, grouped by the choices actually shown, through the generic battery and the picture rules (tallest,
 * shortest, first and last category, a value printed on the picture). Spot-the-mistake is left out (its choices are the
 * worked lines).
 */
const DATA: ItemTemplate[] = [...new Map(SKILLS.filter(s => s.strand === 'data')
  .flatMap(s => templatesFor(s.id)).filter(t => t.format !== 'spotMistake').map(t => [t.id, t])).values()]

/**
 * Picture rules that are the skill itself, by the item's ask (Ruling D9, as 4-T7's ORDER_IS_THE_SKILL): "which row is
 * largest" (a table, a bar graph, or a pie's "largest share", Task D3) is answered by finding the largest, so the tallest
 * rule is left out for it, and the shortest rule for "which is smallest". Every other rule still applies to those items.
 * Task D4: a dot plot's mode is its tallest stack (Ruling F3's tallestStack rule), so that rule is left out for mode asks.
 */
const PICTURE_SKILL_RULE: Record<string, string> = { largest: 'tallest', smallest: 'shortest', mode: 'tallestStack' }

/**
 * Task D4 (this file's own rules, for measure items): on a decimal or money pad a key of 7.5 among whole choices would be
 * found by its decimal point, so "pick a choice with a point" and "pick a whole one" are judged; and a list item prints
 * its values in the prompt, so "pick a value from the list" and "pick one not in the list" are judged as the printed
 * picture rules are.
 */
function measureRates(group: Item[]): CueRates {
  const sum: Record<string, number> = {}, count: Record<string, number> = {}
  const add = (rule: string, opts: { v: number; key: boolean }[], set: { v: number; key: boolean }[]): void => {
    const s = set.length ? set : opts
    sum[rule] = (sum[rule] ?? 0) + (s.some(o => o.key) ? 1 / s.length : 0)
    count[rule] = (count[rule] ?? 0) + 1
  }
  for (const it of group) {
    const opts = it.choices!.map(c => ({ v: readNumber(c.label), key: c.id === (it.answer as { choiceId: string }).choiceId }))
    if (opts.some(o => o.v === null)) continue
    const read = opts as { v: number; key: boolean }[]
    add('decimal point', read, read.filter(o => !Number.isInteger(o.v)))
    add('whole', read, read.filter(o => Number.isInteger(o.v)))
    const ops = it.dataOperands
    if (it.visual || !ops || !['mode', 'range', 'median', 'mean'].includes(ops.ask)) continue
    const listed = (o: { v: number }): boolean => ops.values.some(x => Math.abs(x - o.v) < 1e-9)
    add('listed', read, read.filter(listed))
    add('not listed', read, read.filter(o => !listed(o)))
  }
  const out: CueRates = {}
  for (const k of Object.keys(sum)) out[k] = sum[k] / count[k]
  return out
}

/**
 * The generic battery reads "45%" as no number (cueBattery.ts is shared), so percent choices (what percent two pie slices
 * make together) are read as their numbers for it; the picture rules read "%" themselves. Task D5: a probability's
 * percent ("37.5%", "1,000%") likewise, and a fraction choice ("3/8") as its value ("0.375"), as readNumber reads it.
 */
const asNumber = (label: string): string => {
  const frac = /^(\d+)\/(\d+)$/.exec(label)
  return frac ? String(Number(frac[1]) / Number(frac[2])) : label.replace(/^(\d[\d,]*(?:\.\d+)?)%$/, '$1')
}
const percentAsNumber = (it: Item): Item => ({ ...it, choices: it.choices?.map(c => ({ ...c, label: asNumber(c.label) })) })

/**
 * Task D5 (this file's own rules, for fraction choices: a probability's set in fraction form): a student who never works
 * the problem may pick by the denominators alone — the choices sharing a denominator with another choice, the odd
 * denominator out, the largest or the smallest denominator, as shown (a whole number counts as a denominator of 1).
 * Ruling D19: the largest denominator is judged like any other rule (it answers without reading the favourable count:
 * the odds, upside down and odds against always show a smaller denominator than the key), so a fair fraction set holds the
 * complement or a misread whose shown denominator is at least the key's (probability.ts scores these rules too).
 */
function fractionRates(group: Item[]): CueRates {
  const sum: Record<string, number> = {}, count: Record<string, number> = {}
  for (const it of group) {
    const keyId = (it.answer as { choiceId: string }).choiceId
    const dens = it.choices!.map(c => { const m = /^(\d+)\/(\d+)$/.exec(c.label); return m ? Number(m[2]) : /^\d[\d,]*$/.test(c.label) ? 1 : null })
    if (dens.some(d => d === null) || !dens.some(d => d !== 1)) continue
    const opts = it.choices!.map((c, i) => ({ den: dens[i]!, key: c.id === keyId }))
    const add = (rule: string, set: typeof opts): void => {
      const s = set.length ? set : opts
      sum[rule] = (sum[rule] ?? 0) + (s.some(o => o.key) ? 1 / s.length : 0)
      count[rule] = (count[rule] ?? 0) + 1
    }
    const shared = opts.filter(o => opts.filter(p => p.den === o.den).length > 1)
    add('shared denominator', shared)
    add('odd denominator out', shared.length ? opts.filter(o => !shared.includes(o)) : [])
    add('largest denominator', opts.filter(o => o.den === Math.max(...dens as number[])))
    add('smallest denominator', opts.filter(o => o.den === Math.min(...dens as number[])))
  }
  const out: CueRates = {}
  for (const k of Object.keys(sum)) out[k] = sum[k] / count[k]
  return out
}

/** A trend choice item (read-line-graph): every choice is a trend word. */
const TRENDS: string[] = Object.values(TREND_LABELS)
const isTrend = (it: Item): boolean => !!it.choices?.length && it.choices.every(c => TRENDS.includes(c.label))

/**
 * Trend items (this file's own rules; the generic and picture rules cannot read trend words): a student who always
 * picks one trend word when it is shown ("Went up" every time), guessing evenly when it is not.
 */
function trendRates(group: Item[]): CueRates {
  const sum: Record<string, number> = {}, count: Record<string, number> = {}
  for (const it of group.filter(isTrend)) {
    const keyId = (it.answer as { choiceId: string }).choiceId
    for (const word of TRENDS) {
      const set = it.choices!.filter(c => c.label === word)
      const s = set.length ? set : it.choices!
      sum[word] = (sum[word] ?? 0) + (s.some(c => c.id === keyId) ? 1 / s.length : 0)
      count[word] = (count[word] ?? 0) + 1
    }
  }
  const out: CueRates = {}
  for (const k of Object.keys(sum)) out[`always "${k}"`] = sum[k] / count[k]
  return out
}

/**
 * Picture-rule rates over a group, with the rule that is the skill left out per ask. Rates are pooled item by item
 * (Ruling D12): pictureCueRates on one item gives that item's score for each rule it can read, so a rule counts only the
 * items it applies to, whatever mix of asks and choice kinds the group holds.
 */
/**
 * Ruling D19: a probability item on a pie prints its slices as percents, and a choice of 0.25 or 1/4 is the printed 25%,
 * so for the picture rules its choices are read in the picture's units (×100).
 */
function inPictureUnits(it: Item): Item {
  if (it.dataOperands?.ask !== 'probability' || it.visual?.kind !== 'pieChart') return it
  return { ...it, choices: it.choices?.map(c => ({ ...c, label: String(Number((readNumber(c.label)! * 100).toFixed(9))) })) }
}

function pictureRates(raw: Item[]): CueRates {
  const sum: Record<string, number> = {}, count: Record<string, number> = {}
  const group = raw.map(inPictureUnits)
  for (const it of group) {
    const ask = it.dataOperands?.ask ?? ''
    for (const [rule, v] of Object.entries(pictureCueRates([it]))) {
      if (PICTURE_SKILL_RULE[ask] === rule) continue
      sum[rule] = (sum[rule] ?? 0) + v
      count[rule] = (count[rule] ?? 0) + 1
    }
  }
  // The opposite of the printed-value rule (this file's own addition): a value NOT printed on the picture, as a bar
  // between gridlines is often the one asked about. Numeric choices only.
  for (const it of group) {
    const opts = it.choices!.map(c => ({ v: readNumber(c.label), key: c.id === (it.answer as { choiceId: string }).choiceId }))
    if (!it.visual || opts.some(o => o.v === null)) continue
    const printed = printedNumbers(it.visual)
    const set = opts.filter(o => !printed.some(p => Math.abs(p - o.v!) < 1e-9))
    const s = set.length ? set : opts
    sum['not printed'] = (sum['not printed'] ?? 0) + (s.some(o => o.key) ? 1 / s.length : 0)
    count['not printed'] = (count['not printed'] ?? 0) + 1
  }
  // Task D6 (this file's own addition): the opposite of tallestStack on a dot plot — never pick a value on the tallest
  // stack. A median is never drawn on the tallest stack (it would be found by that rule), so a mode wrong there could be
  // ruled out unread (measured before the fix: 67% at 2 choices, bound 65%). Mode asks are left out (their key is the stack).
  for (const it of group) {
    const v = it.visual
    if (v?.kind !== 'dotPlot' || it.dataOperands?.ask === 'mode') continue
    const opts = it.choices!.map(c => ({ v: readNumber(c.label), key: c.id === (it.answer as { choiceId: string }).choiceId }))
    if (opts.some(o => o.v === null)) continue
    const dots = (x: number): number => v.values.filter(y => y === x).length
    const most = Math.max(...v.values.map(dots))
    const set = opts.filter(o => dots(o.v!) !== most)
    const s = set.length ? set : opts
    sum['not tallest stack'] = (sum['not tallest stack'] ?? 0) + (s.some(o => o.key) ? 1 / s.length : 0)
    count['not tallest stack'] = (count['not tallest stack'] ?? 0) + 1
  }
  const out: CueRates = {}
  for (const k of Object.keys(sum)) out[k] = sum[k] / count[k]
  return out
}

describe('Data cue battery (generic rules and picture rules)', () => {
  test('there are Data choice templates', () => {
    expect(DATA.length).toBeGreaterThanOrEqual(4)
  })
  /**
   * Ruling D15: every group judged (template × n × choices shown) holds at least MIN_GROUP items, or its verdict is a coin
   * flip (Task D4 review: 18 items, SE ≈ 10 points, failed or passed by seed range). Seeds start at 4000 per template × n
   * and grow in steps of 4000 until every group shown has MIN_GROUP items, up to MAX_SEEDS; a group still smaller fails
   * loudly (cap that template's choices instead, D14 pattern).
   */
  const MIN_GROUP = 150, MAX_SEEDS = 40_000, STEP = 4000
  test('no single-rule guess beats chance + 15 points at n = 2, 3, 4 (≥ 150 items per group, grouped by choice count)', () => {
    const bad: string[] = [], small: string[] = [], sizes: string[] = []
    for (const t of DATA) {
      for (const n of [2, 3, 4] as const) {
        const its: Item[] = []
        let seeds = 0
        const groupSizes = (): number[] => [2, 3, 4].map(size => its.filter(i => i.choices!.length === size).length)
        do {
          for (let s = seeds + 1; s <= seeds + STEP; s++) { const it = instantiate(t, createRng(s), s, n); if (it.choices) its.push(it) }
          seeds += STEP
        } while (seeds < MAX_SEEDS && groupSizes().some(k => k > 0 && k < MIN_GROUP))
        sizes.push(`${t.id} n=${n}: ${seeds} seeds, groups 2/3/4 = ${groupSizes().join('/')}`)
        for (const size of [2, 3, 4]) {
          const group = its.filter(i => i.choices!.length === size)
          if (!group.length) continue
          if (group.length < MIN_GROUP) small.push(`${t.id} n=${n} (${size} choices): ${group.length} items in ${seeds} seeds`)
          const rates = { ...cueRates(group.map(percentAsNumber)), ...Object.fromEntries(Object.entries(pictureRates(group)).map(([k, v]) => [`picture: ${k}`, v])), ...trendRates(group), ...measureRates(group), ...fractionRates(group) }
          const worst = Object.entries(rates).sort((x, y) => y[1] - x[1])[0]
          if (worst) sizes.push(`  ${size} choices: worst ${worst[0]} ${(100 * worst[1]).toFixed(0)}% (bound ${(100 * cueBound(size)).toFixed(0)}%)`)
          for (const [rule, v] of Object.entries(rates)) {
            if (v > cueBound(size) + 1e-9) bad.push(`${t.id} n=${n} (${size} choices, ${group.length} items): ${rule} ${(100 * v).toFixed(0)}%`)
          }
        }
      }
    }
    if ((globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.DATA_FIGURES) console.log(sizes.join('\n'))
    expect(small).toEqual([])
    expect(bad).toEqual([])
  }, 600_000)
  /** Templates that are always typed (none yet). Every other template keeps a share of choice items. */
  const ALWAYS_TYPED: string[] = []
  test('always-typed templates are exactly the list; every other template keeps a share of choice items', () => {
    for (const t of DATA) {
      const share = Array.from({ length: 500 }, (_, i) => instantiate(t, createRng(i + 1), i + 1, 4)).filter(i => i.choices).length / 500
      if (ALWAYS_TYPED.includes(t.id)) expect([t.id, share]).toEqual([t.id, 0])
      else expect([t.id, share >= 0.1], `${t.id}: ${share}`).toEqual([t.id, true])
    }
    expect(ALWAYS_TYPED.filter(id => !DATA.some(t => t.id === id))).toEqual([])
  }, 60_000)
  test('every choice item is read by the battery: numbers by the generic rules, category names by the picture rules, trend words by the trend rules', () => {
    const unread: string[] = []
    for (const t of DATA) {
      for (let seed = 1; seed <= 300; seed++) {
        const it = instantiate(t, createRng(seed), seed, ((seed % 3) + 2) as 2 | 3 | 4)
        if (!it.choices) continue
        if (Object.keys(cueRates([percentAsNumber(it)])).length === 0 && Object.keys(pictureCueRates([it])).length === 0 && Object.keys(trendRates([it])).length === 0) unread.push(`${t.id}: ${it.choices.map(c => c.label).join(' | ')}`)
      }
    }
    expect(unread.slice(0, 10)).toEqual([])
  })
})
