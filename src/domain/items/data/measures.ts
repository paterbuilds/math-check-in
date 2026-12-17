import type { Rng } from '../../rng'
import { decLabel, decNorm, moneyLabel } from '../../decimals'
import type { Item, VisualSpec } from '../../types'
import { formatNumber } from '../distractors'
import type { ChoiceCount, ItemTemplate } from '../generator'
import type { Made } from '../wholeOpsCommon'
import type { DataBase } from './dataCommon'
import { workedMade } from './dataSpot'
import { measureItem, medianOf, padText } from './measuresCommon'
import type { MeasureAsk, MeasurePad } from './measuresCommon'

/**
 * Task D4 (spec §7.1): mode-range (visual on a dot plot, symbolic, word), median (visual, symbolic, word,
 * spotMistake) and mean (symbolic, word, spotMistake; calculator on). Symbolic items are a bare list ("Find the median:
 * 12, 5, 9, 7, 3"); word items an adult story; visual items a dot plot, whose values the student reads off it (the
 * prompt and read-aloud never say them).
 *
 * The pad is fixed per template (Review Focus #5): mode and range of whole numbers on the number pad; every median, and a
 * mean of plain numbers, on the decimal pad (8 or 4.5 alike); a mean of money on the money pad (to the cent).
 */

const hund = (x: number): number => Math.round(x * 100)
const COUNT_WORDS = ['', '', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight']
const ORDINALS = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth']

/** 1250 -> "1,250"; 7.5 -> "7.5". */
const plain = (v: number): string => decLabel(decNorm({ units: hund(v), places: 2 }))
/** Whole dollars as "$42", else to the cent: "$1,237.50". */
const dollars = (v: number): string => (Number.isInteger(v) ? `$${formatNumber(v)}` : moneyLabel({ units: hund(v), places: 2 }))
/** Always to the cent: "$86.50". */
const cents = (v: number): string => moneyLabel({ units: hund(v), places: 2 })

/** "a, b, c and d" (a story) or "a, b, c, d" (a bare list). */
const listText = (vs: number[], fmt: (v: number) => string, and = true): string =>
  (and ? `${vs.slice(0, -1).map(fmt).join(', ')} and ${fmt(vs[vs.length - 1])}` : vs.map(fmt).join(', '))

/** Every number in a prompt, in order ("$1,250", "7.5", "42"); measure prompts print no number but the list. */
const NUMBER = /\$?\d{1,3}(?:,\d{3})+(?:\.\d+)?|\$?\d+(?:\.\d+)?/g
const numbersOf = (text: string): number[] => [...text.matchAll(NUMBER)].map(m => Number(m[0].replace(/[$,]/g, '')))

/** n values from lo..hi by step, no value more than `cap` times. */
function randomList(rng: Rng, n: number, lo: number, hi: number, step = 1, cap = n): number[] {
  const out: number[] = []
  while (out.length < n) {
    const v = lo + step * rng.int(0, Math.round((hi - lo) / step))
    if (out.filter(x => x === v).length < cap) out.push(v)
  }
  return out
}

/**
 * A list with exactly one mode, strictly between the smallest and largest values (the largest is a wrong choice), coming
 * up `c` times; every other value fewer times. Shuffled.
 */
function modeList(rng: Rng, n: number, lo: number, hi: number, c: number, step = 1): number[] {
  for (;;) {
    const m = lo + step * rng.int(1, Math.round((hi - lo) / step) - 1)
    const others: number[] = []
    while (others.length < n - c) {
      const v = lo + step * rng.int(0, Math.round((hi - lo) / step))
      if (v !== m && others.filter(x => x === v).length < c - 1) others.push(v)
    }
    const all = [...Array<number>(c).fill(m), ...others]
    if (Math.min(...all) < m && m < Math.max(...all)) return rng.shuffle(all)
  }
}

/** The middle of a list as shown (not put in order). */
const shownMiddle = (vs: number[]): number =>
  (vs.length % 2 ? vs[(vs.length - 1) / 2] : (vs[vs.length / 2 - 1] + vs[vs.length / 2]) / 2)

/** A median list, shown out of order; 90% of the time its middle as shown is not the median (the concept slip shows). */
function medianList(rng: Rng, n: number, lo: number, hi: number, step = 1): number[] {
  const vs = randomList(rng, n, lo, hi, step, (hi - lo) / step + 1 >= 2 * n ? 1 : 2)
  const differ = rng.next() < 0.9
  let shown = rng.shuffle(vs)
  for (let i = 0; i < 40 && (!differ ? false : hund(shownMiddle(shown)) === hund(medianOf(vs)!)); i++) shown = rng.shuffle(vs)
  return shown
}

// ---------- dot plots ----------

type DotPlot = Extract<VisualSpec, { kind: 'dotPlot' }>
interface PlotContext { label: string; shows: string; lo: number; hi: number }

const PLOTS: PlotContext[] = [
  { label: 'Hours worked', shows: 'how many hours each worker at a cafe worked on Saturday', lo: 2, hi: 12 },
  { label: 'People in each apartment', shows: 'how many people live in each apartment in a building', lo: 1, hi: 8 },
  { label: 'Minutes late', shows: 'how many minutes late each bus was this morning', lo: 1, hi: 15 },
  { label: 'Sick days', shows: 'how many sick days each worker at a warehouse took last year', lo: 1, hi: 12 },
  { label: 'Shoe size', shows: 'the shoe sizes a store sold this morning', lo: 5, hi: 13 },
  { label: 'Minutes to get to work', shows: 'how many minutes each worker at an office takes to get to work', lo: 10, hi: 30 },
  { label: 'Customers each hour', shows: 'how many customers came into a shop each hour', lo: 3, hi: 20 },
]

/** A window of 5–12 values inside the context's range. */
function plotWindow(rng: Rng, ctx: PlotContext): [number, number] {
  const width = rng.int(5, Math.min(12, ctx.hi - ctx.lo))
  const a = rng.int(ctx.lo, ctx.hi - width)
  return [a, a + width]
}

/** The dot plot of these values: the number line runs from up to 2 below the smallest to up to 2 above the largest. */
function dotPlot(rng: Rng, ctx: PlotContext, values: number[]): DotPlot {
  const lo = Math.min(...values), hi = Math.max(...values)
  const min = Math.max(0, lo - rng.int(0, 2)), max = hi + rng.int(0, 2)
  return { kind: 'dotPlot', label: ctx.label, min, max, values: [...values].sort((x, y) => x - y) }
}

/** The values with the most dots. */
function tallestStacks(vs: number[]): number[] {
  const c = new Map<number, number>()
  for (const v of vs) c.set(v, (c.get(v) ?? 0) + 1)
  const most = Math.max(...c.values())
  return [...c.keys()].filter(v => c.get(v) === most)
}

/** The values a dot plot item asks about: a unique mode of 3–5 dots, any spread for the range, a median off the tallest stack. */
function plotValues(rng: Rng, ctx: PlotContext, ask: MeasureAsk): number[] {
  for (;;) {
    const [a, b] = plotWindow(rng, ctx)
    if (ask === 'mode') {
      // Every other value has at most c − 1 dots, so the window must hold the rest.
      const c = rng.int(3, 5)
      return modeList(rng, rng.int(8, Math.min(15, c + (b - a) * (c - 1))), a, b, c)
    }
    if (ask === 'range') return randomList(rng, rng.int(6, 14), a, b, 1, 4)
    const vs = randomList(rng, rng.int(7, 15), a, b, 1, 4)
    // The tallest stack is a picture rule (Ruling F3); a median on it would be found by that rule, not by the skill.
    if (!tallestStacks(vs).includes(medianOf(vs)!)) return vs
  }
}

function plotItem(rng: Rng, skillId: string, ask: MeasureAsk, n: ChoiceCount, pad: MeasurePad): Made {
  const ctx = rng.pick(PLOTS)
  const values = plotValues(rng, ctx, ask)
  const visual = dotPlot(rng, ctx, values)
  const base: DataBase = {
    skillId, format: 'visual', visual, prompt: `The dot plot shows ${ctx.shows}. What is the ${ask}?`,
    dataOperands: { ask, values: visual.values },
  }
  return measureItem(rng, base, n, pad, plain, 0.4)
}

// ---------- solve: worked from the picture or the prompt's list, independently of the builders ----------

function computeMeasure(ask: string, vs: number[]): number {
  const s = [...vs].sort((x, y) => x - y), n = s.length
  switch (ask) {
    case 'mode': {
      const tally = new Map<number, number>()
      for (const v of vs) tally.set(v, (tally.get(v) ?? 0) + 1)
      const best = [...tally.entries()].sort((x, y) => y[1] - x[1])
      if (best.length > 1 && best[0][1] === best[1][1]) throw new Error('no single mode')
      return best[0][0]
    }
    case 'range': return s[n - 1] - s[0]
    case 'median': return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2
    case 'mean': return Math.round((vs.reduce((x, y) => x + y, 0) / n) * 100) / 100
    default: throw new Error(`no measure "${ask}"`)
  }
}

function solveMeasure(item: Item): string {
  const vs = item.visual?.kind === 'dotPlot' ? item.visual.values : numbersOf(item.prompt)
  const v = computeMeasure(item.dataOperands!.ask, vs)
  const a = item.answer
  if (a.kind === 'choice') {
    const c = item.choices!.find(x => hund(Number(x.label.replace(/[$,]/g, ''))) === hund(v))
    if (!c) throw new Error(`${item.id}: no choice worth ${v}`)
    return c.id
  }
  if (a.kind !== 'number' && a.kind !== 'decimal' && a.kind !== 'money') throw new Error(a.kind)
  return padText(a.kind, v)
}

// ---------- mode-range ----------

interface ModeRangeContext { story: (list: string) => string; mode: string; range: string; lo: number; hi: number; money: boolean }

const MODE_RANGE: ModeRangeContext[] = [
  { story: l => `Tia worked ${l} hours on her shifts this week.`, mode: 'Which number of hours did she work most often?', range: 'What is the range of her hours?', lo: 3, hi: 10, money: false },
  { story: l => `A shoe store sold these sizes this morning: ${l}.`, mode: 'Which size sold most often?', range: 'What is the range of the sizes?', lo: 5, hi: 13, money: false },
  { story: l => `Raj's bus rides to work took ${l} minutes.`, mode: 'Which ride time came up most often, in minutes?', range: 'What is the range of the ride times, in minutes?', lo: 15, hi: 45, money: false },
  { story: l => `A phone charger costs ${l} at different stores.`, mode: 'Which price is the most common, in dollars?', range: 'What is the range of the prices, in dollars?', lo: 8, hi: 25, money: true },
  { story: l => `A diner counted the people at each table at noon: ${l}.`, mode: 'Which number of people at a table was most common?', range: 'What is the range of the table sizes?', lo: 1, hi: 8, money: false },
  { story: l => `The overtime hours of the workers on a crew last month were ${l}.`, mode: 'Which number of overtime hours came up most often?', range: 'What is the range of the overtime hours?', lo: 1, hi: 15, money: false },
]

/** A mode or range list: a mode of 2 (or 3 in a longer list), else any whole values, shown out of order. */
function modeRangeList(rng: Rng, ask: 'mode' | 'range', lo: number, hi: number): number[] {
  const n = rng.int(5, 8)
  if (ask === 'mode') return modeList(rng, Math.max(n, 6), lo, hi, n >= 7 && rng.next() < 0.5 ? 3 : 2)
  for (;;) { const vs = randomList(rng, n, lo, hi, 1, 2); if (Math.max(...vs) - Math.min(...vs) >= 2) return vs }
}

const MR = 'mode-range'

const modeRangeVisual: ItemTemplate = {
  id: `${MR}.visual`, skillId: MR, format: 'visual',
  make: (rng, { choices }) => plotItem(rng, MR, rng.next() < 0.5 ? 'mode' : 'range', choices, 'number'),
  solve: solveMeasure,
}

const modeRangeSymbolic: ItemTemplate = {
  id: `${MR}.symbolic`, skillId: MR, format: 'symbolic',
  make(rng, { choices }) {
    const ask = rng.next() < 0.5 ? 'mode' : 'range'
    const [lo, hi] = rng.pick([[1, 20], [10, 60]])
    const values = modeRangeList(rng, ask, lo, hi)
    const base: DataBase = { skillId: MR, format: 'symbolic', prompt: `Find the ${ask}: ${listText(values, plain, false)}`, dataOperands: { ask, values } }
    return measureItem(rng, base, choices, 'number', plain, 0.4)
  },
  solve: solveMeasure,
}

const modeRangeWord: ItemTemplate = {
  id: `${MR}.word`, skillId: MR, format: 'word',
  make(rng, { choices }) {
    const ask = rng.next() < 0.5 ? 'mode' : 'range'
    const ctx = rng.pick(MODE_RANGE)
    const values = modeRangeList(rng, ask, ctx.lo, ctx.hi)
    const fmt = ctx.money ? dollars : plain
    const base: DataBase = { skillId: MR, format: 'word', prompt: `${ctx.story(listText(values, fmt))} ${ask === 'mode' ? ctx.mode : ctx.range}`, dataOperands: { ask, values } }
    return measureItem(rng, base, choices, 'number', fmt, 0.4)
  },
  solve: solveMeasure,
}

// ---------- median ----------

interface MedianContext { story: (list: string, count: string) => string; question: string; lo: number; hi: number; step: number; money: boolean; who?: string }

const MEDIAN: MedianContext[] = [
  { story: (l, k) => `The ${k} cooks at a diner worked ${l} hours last week.`, question: 'What is the median number of hours?', lo: 20, hi: 45, step: 1, money: false },
  { story: l => `The rents in a small building are ${l} a month.`, question: 'What is the median rent, in dollars?', lo: 800, hi: 1600, step: 25, money: true },
  { story: l => `Kim drove ${l} miles on her delivery shifts this week.`, question: 'What is the median number of miles?', lo: 20, hi: 120, step: 1, money: false },
  { story: (l, k) => `Dana's tips on her last ${k} shifts were ${l}.`, question: 'What is the median tip, in dollars?', lo: 20, hi: 90, step: 1, money: true },
  { story: (l, k) => `A coffee maker costs ${l} at ${k} stores.`, question: 'What is the median price, in dollars?', lo: 30, hi: 80, step: 1, money: true },
  { story: (l, k) => `Marcus's electric bills for the last ${k} months were ${l}.`, question: 'What is the median bill, in dollars?', lo: 60, hi: 140, step: 1, money: true },
]

const MED = 'median'

/**
 * At most 3 choices (Ruling D15, D14 pattern): a fair 4-choice set exists for about 1 dot-plot median in 300 (131 in
 * 40,000 seeds), a group too small for the battery to judge; otherwise typed.
 */
const medianVisual: ItemTemplate = {
  id: `${MED}.visual`, skillId: MED, format: 'visual',
  make: (rng, { choices }) => plotItem(rng, MED, 'median', Math.min(choices, 3) as ChoiceCount, 'decimal'),
  solve: solveMeasure,
}

const medianSymbolic: ItemTemplate = {
  id: `${MED}.symbolic`, skillId: MED, format: 'symbolic',
  make(rng, { choices }) {
    const [lo, hi] = rng.pick([[1, 30], [10, 99], [10, 99]])
    const values = medianList(rng, rng.int(5, 8), lo, hi)
    const base: DataBase = { skillId: MED, format: 'symbolic', prompt: `Find the median: ${listText(values, plain, false)}`, dataOperands: { ask: 'median', values } }
    return measureItem(rng, base, choices, 'decimal', plain, 0.4)
  },
  solve: solveMeasure,
}

const medianWord: ItemTemplate = {
  id: `${MED}.word`, skillId: MED, format: 'word',
  make(rng, { choices }) {
    const ctx = rng.pick(MEDIAN)
    const values = medianList(rng, rng.int(4, 7), ctx.lo, ctx.hi, ctx.step)
    const fmt = ctx.money ? dollars : plain
    const base: DataBase = {
      skillId: MED, format: 'word', prompt: `${ctx.story(listText(values, fmt), COUNT_WORDS[values.length])} ${ctx.question}`,
      dataOperands: { ask: 'median', values },
    }
    return measureItem(rng, base, choices, 'decimal', fmt, 0.4)
  },
  solve: solveMeasure,
}

const PEOPLE = ['Kim', 'Raj', 'Dana', 'Luis', 'Keisha', 'Tom']

/** Spot-the-mistake stories: who, the list, the count word. */
interface SpotContext { story: (who: string, list: string, count: string) => string; lo: number; hi: number; step: number; money: boolean }

const MEDIAN_SPOT: SpotContext[] = [
  { story: (w, l, k) => `${w}'s tips on ${k} shifts were ${l}.`, lo: 20, hi: 90, step: 1, money: true },
  { story: (w, l, k) => `${w} worked ${l} hours in ${k} weeks.`, lo: 20, hi: 45, step: 1, money: false },
  { story: (w, l) => `The rents ${w} looked at were ${l} a month.`, lo: 800, hi: 1600, step: 25, money: true },
  { story: (w, l, k) => `${w} drove ${l} miles on ${k} delivery days.`, lo: 20, hi: 120, step: 1, money: false },
]

/**
 * median.spotMistake: the list as given in the prompt, then worked lines. Odd count: 1. In order: …; 2. There are five
 * numbers, so the median is the third one; 3. The third number is 42, so the median is 42. Even count: 1. In order: …;
 * 2. The middle two numbers are 40 and 47; 3. 40 + 47 = 87, and 87 ÷ 2 = 43.5. One line is wrong: the list left as given
 * (not put in order), the wrong place counted (n ÷ 2 for an odd count; the pair next to the middle), or the last step
 * (the number next to the middle; the .5 dropped, or the half one off). Later lines carry a wrong value forward.
 */
const medianSpot: ItemTemplate = {
  id: `${MED}.spotMistake`, skillId: MED, format: 'spotMistake',
  make(rng) {
    for (;;) {
      const ctx = rng.pick(MEDIAN_SPOT)
      const n = rng.int(4, 7)
      const shown = medianList(rng, n, ctx.lo, ctx.hi, ctx.step)
      const s = [...shown].sort((x, y) => x - y)
      if (shownMiddle(shown) === medianOf(shown)) continue
      const fmt = ctx.money ? dollars : plain
      const bad = rng.int(1, 3)
      const list = bad === 1 ? shown : s
      const lines = [`1. In order: ${listText(list, fmt, false)}`]
      if (n % 2) {
        const place = bad === 2 ? Math.floor(n / 2) : (n + 1) / 2
        let v = list[place - 1]
        if (bad === 3) v = s[place - 1 + rng.pick([-1, 1])]
        lines.push(`2. There are ${COUNT_WORDS[n]} numbers, so the median is the ${ORDINALS[place]} one.`, `3. The ${ORDINALS[place]} number is ${fmt(v)}, so the median is ${fmt(v)}.`)
      } else {
        const lo = bad === 2 ? n / 2 - 1 + rng.pick([-1, 1]) : n / 2 - 1
        const [a, b] = [list[lo], list[lo + 1]]
        const sum = a + b
        let half = sum / 2
        if (bad === 3) half = Number.isInteger(half) ? half + 1 : Math.floor(half)
        lines.push(`2. The middle two numbers are ${fmt(a)} and ${fmt(b)}.`, `3. ${fmt(a)} + ${fmt(b)} = ${fmt(sum)}, and ${fmt(sum)} ÷ 2 = ${fmt(half)}`)
      }
      if (new Set(lines).size !== lines.length) continue
      const who = rng.pick(PEOPLE)
      const prompt = `${ctx.story(who, listText(shown, fmt), COUNT_WORDS[n])} ${who} found the median. Which line has a mistake?`
      return { ...workedMade(MED, prompt, lines, bad), dataOperands: { ask: 'median', values: shown } }
    }
  },
  // The list is the prompt's numbers; each line is checked against the list put in order.
  solve(item) {
    if (item.visual?.kind !== 'worked') throw new Error('no worked lines')
    const vs = numbersOf(item.prompt), n = vs.length
    const s = [...vs].sort((x, y) => x - y)
    const [l1, l2, l3] = item.visual.lines
    if (numbersOf(l1.slice(3)).join() !== s.join()) return 'line1'
    if (n % 2) {
      if (!l2.includes(`the ${ORDINALS[(n + 1) / 2]} one`)) return 'line2'
      const [v1, v2] = numbersOf(l3.slice(3))
      if (v1 !== s[(n - 1) / 2] || v2 !== s[(n - 1) / 2]) return 'line3'
      throw new Error('no mistake found')
    }
    const [a, b] = numbersOf(l2.slice(3))
    if (a !== s[n / 2 - 1] || b !== s[n / 2]) return 'line2'
    const [x, y, sum, sum2, , half] = numbersOf(l3.slice(3))
    if (x === a && y === b && sum === a + b && sum2 === sum && half === sum / 2) throw new Error('no mistake found')
    return 'line3'
  },
}

// ---------- mean ----------

/** n whole values from lo..hi whose sum divides by n within 2 places (the mean is exact). */
function meanWhole(rng: Rng, n: number, lo: number, hi: number): number[] {
  for (;;) { const vs = randomList(rng, n, lo, hi, 1, 2); if ((vs.reduce((a, b) => a + b, 0) * 100) % n === 0) return vs }
}

/** n money amounts from lo..hi cents whose total in cents divides by n (the mean is to the cent). */
function meanMoney(rng: Rng, n: number, lo: number, hi: number): number[] {
  for (;;) {
    const cs = Array.from({ length: n }, () => rng.int(lo, hi))
    if (new Set(cs).size === n && cs.reduce((a, b) => a + b, 0) % n === 0) return cs.map(c => c / 100)
  }
}

const MN = 'mean'

const meanSymbolic: ItemTemplate = {
  id: `${MN}.symbolic`, skillId: MN, format: 'symbolic',
  make(rng, { choices }) {
    const [lo, hi] = rng.pick([[10, 99], [10, 99], [100, 999]])
    const values = meanWhole(rng, rng.int(3, 8), lo, hi)
    const base: DataBase = { skillId: MN, format: 'symbolic', prompt: `Find the mean: ${listText(values, plain, false)}`, dataOperands: { ask: 'mean', values } }
    return measureItem(rng, base, choices, 'decimal', plain, 0.4)
  },
  solve: solveMeasure,
}

interface MeanContext { story: (list: string, count: string) => string; question: string; lo: number; hi: number; most: number }

const MEAN_MONEY: MeanContext[] = [
  { story: (l, k) => `Marcus's electric bills for the last ${k} months were ${l}.`, question: 'What was his mean monthly bill?', lo: 6000, hi: 15000, most: 6 },
  { story: (l, k) => `Dana made ${l} in tips on her last ${k} shifts.`, question: 'What was her mean tip amount per shift?', lo: 2500, hi: 9000, most: 6 },
  { story: (l, k) => `Luis paid ${l} to fill his gas tank ${k} times this month.`, question: 'What was the mean cost of a fill-up?', lo: 3000, hi: 6500, most: 5 },
  { story: (l, k) => `A family spent ${l} on groceries over ${k} weeks.`, question: 'What was the mean weekly grocery bill?', lo: 8000, hi: 16000, most: 6 },
  { story: (l, k) => `Keisha's last ${k} paychecks were ${l}.`, question: 'What is the mean of her paychecks?', lo: 50000, hi: 90000, most: 5 },
  { story: (l, k) => `A pack of paper towels costs ${l} at ${k} stores.`, question: 'What is the mean price?', lo: 1099, hi: 1999, most: 6 },
]

const meanWord: ItemTemplate = {
  id: `${MN}.word`, skillId: MN, format: 'word',
  make(rng, { choices }) {
    const ctx = rng.pick(MEAN_MONEY)
    const values = meanMoney(rng, rng.int(3, ctx.most), ctx.lo, ctx.hi)
    const base: DataBase = {
      skillId: MN, format: 'word', prompt: `${ctx.story(listText(values, cents), COUNT_WORDS[values.length])} ${ctx.question}`,
      dataOperands: { ask: 'mean', values },
    }
    return measureItem(rng, base, choices, 'money', cents, 0.4)
  },
  solve: solveMeasure,
}

const MEAN_SPOT: (SpotContext & { noun: string })[] = [
  { story: (w, l, k) => `${w} worked ${l} hours on ${k} days.`, noun: 'days', lo: 4, hi: 10, step: 1, money: false },
  { story: (w, l, k) => `${w} drove ${l} miles on ${k} delivery days.`, noun: 'days', lo: 20, hi: 120, step: 1, money: false },
  { story: (w, l, k) => `${w}'s electric bills for ${k} months were ${l}.`, noun: 'bills', lo: 6000, hi: 15000, step: 1, money: true },
  { story: (w, l, k) => `${w} made ${l} in tips on ${k} shifts.`, noun: 'shifts', lo: 2500, hi: 9000, step: 1, money: true },
]

/**
 * mean.spotMistake: 1. Add: a + b + c = S; 2. Count: n days; 3. S ÷ n = mean. One line is wrong: the sum off by 10 or 1
 * (or a value left out), the count one off, or the quotient's decimal point one place off (or one off). Later lines
 * carry a wrong value forward, so every shown quotient is exact to 2 places.
 */
const meanSpot: ItemTemplate = {
  id: `${MN}.spotMistake`, skillId: MN, format: 'spotMistake',
  make(rng) {
    for (;;) {
      const ctx = rng.pick(MEAN_SPOT)
      const n = rng.int(3, 5)
      const vs = ctx.money ? meanMoney(rng, n, ctx.lo, ctx.hi) : meanWhole(rng, n, ctx.lo, ctx.hi)
      const fmt = ctx.money ? cents : plain
      const S = vs.reduce((a, v) => a + hund(v), 0)
      const bad = rng.int(1, 3)
      const sums = [S + 1000, S - 1000, S + 100, S - 100, ...vs.map(v => S - hund(v))].filter(x => x > 0 && x % n === 0)
      const counts = [n - 1, n + 1].filter(k => S % k === 0)
      if ((bad === 1 && !sums.length) || (bad === 2 && !counts.length)) continue
      const sum = bad === 1 ? rng.pick(sums) : S
      const count = bad === 2 ? rng.pick(counts) : n
      let q = sum / count
      if (bad === 3) q = q % 10 === 0 ? q / 10 : q + 100
      const lines = [
        `1. Add: ${vs.map(fmt).join(' + ')} = ${fmt(sum / 100)}`,
        `2. Count: ${count} ${ctx.noun}`,
        `3. ${fmt(sum / 100)} ÷ ${count} = ${fmt(q / 100)}`,
      ]
      const who = rng.pick(PEOPLE)
      const prompt = `${ctx.story(who, listText(vs, fmt), COUNT_WORDS[n])} ${who} found the mean. Which line has a mistake?`
      return { ...workedMade(MN, prompt, lines, bad), dataOperands: { ask: 'mean', values: vs } }
    }
  },
  // The values are the prompt's numbers; each line is checked against their sum, count and mean.
  solve(item) {
    if (item.visual?.kind !== 'worked') throw new Error('no worked lines')
    const vs = numbersOf(item.prompt), n = vs.length
    const S = vs.reduce((a, v) => a + hund(v), 0)
    const [l1, l2, l3] = item.visual.lines.map(l => numbersOf(l.slice(3)))
    if (hund(l1[l1.length - 1]) !== S || l1.slice(0, -1).map(hund).join() !== vs.map(hund).join()) return 'line1'
    if (l2[0] !== n) return 'line2'
    if (hund(l3[0]) !== S || l3[1] !== n || hund(l3[2]) * n !== S) return 'line3'
    throw new Error('no mistake found')
  },
}

export const MEASURE_TEMPLATES: ItemTemplate[] = [
  modeRangeVisual, modeRangeSymbolic, modeRangeWord,
  medianVisual, medianSymbolic, medianWord, medianSpot,
  meanSymbolic, meanWord, meanSpot,
]
