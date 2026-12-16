import type { Rng } from '../../rng'
import { speakMath } from '../../speakMath'
import type { Choice, Item, VisualSpec } from '../../types'
import type { ItemTemplate } from '../generator'
import { amountText, dataKey, numericDataItem, readingLabel, gridOf, solveNumeric } from './dataCommon'
import type { DataBase } from './dataCommon'
import { spotMade, spotSolve } from './dataSpot'

/**
 * read-line-graph (spec §7.1): a value, the change between two points, the biggest rise or drop, the trend. Visual: one
 * point's value, the change between two points, the biggest rise or drop from one point to the next (answered as the
 * amount), or the trend from the first point to the last as a choice of words. Word: a short story over the graph asking
 * a change or the biggest rise or drop (the picture is kept, Ruling D7). Spot the mistake: no picture (Ruling D10); the
 * prompt says where two points sit against the gridlines, and the worked lines read them and subtract.
 *
 * Points sit on min + k·step/2 (Ruling D1); on scales whose half step is whole (2, 10, 20, 500, 1000) a point read by the
 * question lands between gridlines 60% of the time; scales of 5s count whole steps (Ruling D8). A change is asked with its
 * direction named ("go up", "go down", "more", "fewer"), so the answer is a whole number: values are the larger first.
 */
const SKILL = 'read-line-graph'

export type Trend = 'up' | 'down' | 'same'
export const TREND_LABELS: Record<Trend, string> = { up: 'Went up', down: 'Went down', same: 'Stayed about the same' }

/** The trend from the first point to the last: up or down by more than one step, else about the same. */
export function trendOf(values: number[], step: number): Trend {
  const d = values[values.length - 1] - values[0]
  return Math.abs(d) <= step ? 'same' : d > 0 ? 'up' : 'down'
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const WEEKS = Array.from({ length: 10 }, (_, i) => `Week ${i + 1}`)
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

interface LineContext {
  title: string
  valueLabel: string
  /** The single line's label (the legend). */
  name: string
  cats: string[]
  /** Axis choices: gridlines every `step` from `min` (min a multiple of step). */
  axes: { step: number; min: number }[]
  /** No point below this (hours stay above the week numbers the prompt names). */
  lo: number
  money: boolean
  /** Two lines (value and change asks only). */
  pair?: [string, string]
  shows: (pair: boolean) => string
  story: (pair: boolean) => string
  cell: (c: string, s?: string) => string
  change: (a: string, b: string, up: boolean, s?: string) => string
  biggest: (dir: 'rise' | 'drop') => string
  trend: (a: string, b: string) => string
}

const CONTEXTS: LineContext[] = [
  { title: 'Electric bill', valueLabel: 'Dollars', name: 'Bill', cats: MONTHS, axes: [{ step: 10, min: 0 }, { step: 10, min: 40 }, { step: 20, min: 0 }, { step: 20, min: 40 }], lo: 20, money: true,
    shows: () => 'the electric bill each month', story: () => 'Marcus tracks his electric bill each month.',
    cell: c => `How many dollars was the electric bill in ${c}?`,
    change: (a, b, up) => `How many dollars did the bill go ${up ? 'up' : 'down'} from ${a} to ${b}?`,
    biggest: d => `How many dollars was the biggest ${d} in the bill from one month to the next?`,
    trend: (a, b) => `How did the electric bill change from ${a} to ${b}?` },
  { title: 'Cost to fill the tank', valueLabel: 'Dollars', name: 'Cost', cats: MONTHS, axes: [{ step: 2, min: 30 }, { step: 2, min: 40 }, { step: 5, min: 20 }, { step: 5, min: 30 }], lo: 20, money: true,
    shows: () => 'what it cost to fill a gas tank each month', story: () => 'Rosa writes down what it costs to fill her gas tank each month.',
    cell: c => `How many dollars did it cost to fill the tank in ${c}?`,
    change: (a, b, up) => `How many dollars did the cost go ${up ? 'up' : 'down'} from ${a} to ${b}?`,
    biggest: d => `How many dollars was the biggest ${d} in the cost from one month to the next?`,
    trend: (a, b) => `How did the cost to fill the tank change from ${a} to ${b}?` },
  { title: 'Hours worked', valueLabel: 'Hours', name: 'Dee', cats: WEEKS, axes: [{ step: 2, min: 20 }, { step: 2, min: 24 }, { step: 5, min: 10 }, { step: 5, min: 0 }], lo: 11, money: false, pair: ['Ana', 'Ben'],
    shows: p => (p ? 'the hours Ana and Ben worked each week' : 'the hours Dee worked each week'),
    story: p => (p ? 'A manager tracks the hours Ana and Ben work each week.' : 'Dee tracks the hours she works each week.'),
    cell: (c, s) => `How many hours did ${s ?? 'Dee'} work in ${c}?`,
    change: (a, b, up, s) => `How many ${up ? 'more' : 'fewer'} hours did ${s ?? 'Dee'} work in ${b} than in ${a}?`,
    biggest: d => `What was the biggest ${d} in Dee's hours from one week to the next?`,
    trend: (a, b) => `How did Dee's hours change from ${a} to ${b}?` },
  { title: 'Shoe store sales', valueLabel: 'Dollars', name: 'Sales', cats: MONTHS, axes: [{ step: 500, min: 0 }, { step: 500, min: 1000 }, { step: 1000, min: 0 }], lo: 0, money: true,
    shows: () => 'sales at a shoe store each month', story: () => 'The owner of a shoe store graphs sales each month.',
    cell: c => `How many dollars of shoes did the store sell in ${c}?`,
    change: (a, b, up) => `How many dollars did sales go ${up ? 'up' : 'down'} from ${a} to ${b}?`,
    biggest: d => `How many dollars was the biggest ${d} in sales from one month to the next?`,
    trend: (a, b) => `How did the store's sales change from ${a} to ${b}?` },
  { title: 'Customers each day', valueLabel: 'Customers', name: 'Customers', cats: DAYS, axes: [{ step: 10, min: 0 }, { step: 20, min: 0 }, { step: 10, min: 40 }], lo: 20, money: false, pair: ['Downtown', 'Uptown'],
    shows: p => (p ? 'customers at two cafes each day' : 'customers at a cafe each day'),
    story: p => (p ? 'Two cafes count their customers each day.' : 'A cafe owner counts customers each day.'),
    cell: (c, s) => `How many customers did the ${s ? `${s} ` : ''}cafe have on ${c}?`,
    change: (a, b, up, s) => `How many ${up ? 'more' : 'fewer'} customers did the ${s ? `${s} ` : ''}cafe have on ${b} than on ${a}?`,
    biggest: d => `What was the biggest ${d} in customers from one day to the next?`,
    trend: (a, b) => `How did the number of customers change from ${a} to ${b}?` },
]

type LineGraph = Extract<VisualSpec, { kind: 'lineGraph' }>

/** The smallest unit a point may sit on: a half step when the step is even, else the step. */
const unitOf = (step: number): number => (step % 2 === 0 ? step / 2 : step)

interface Axis { step: number; min: number; max: number; u: number; kLo: number; kHi: number }

/** An axis of 6–10 gridline steps; points sit on min + k·u for k in kLo..kHi. */
function axisOf(rng: Rng, ctx: LineContext): Axis {
  const a = rng.pick(ctx.axes)
  const max = a.min + a.step * rng.int(6, 10)
  const u = unitOf(a.step)
  return { step: a.step, min: a.min, max, u, kLo: Math.max(1, Math.ceil((ctx.lo - a.min) / u)), kHi: (max - a.min) / u }
}

/**
 * A line's points: each within `jump` units of the one before, kept on the axis (no jump: anywhere on the axis). Value and
 * change items use points anywhere, as bars do: points close to the one asked about crowd the key into the middle of its
 * misreadings, and few choice sets are then fair (measured: 4 of 5 such items typed).
 */
function walk(rng: Rng, ax: Axis, count: number, jump?: number): number[] {
  const ks = [rng.int(ax.kLo, ax.kHi)]
  while (ks.length < count) ks.push(jump === undefined ? rng.int(ax.kLo, ax.kHi) : Math.min(ax.kHi, Math.max(ax.kLo, ks[ks.length - 1] + rng.int(-jump, jump))))
  return ks.map(k => ax.min + k * ax.u)
}

/** Moves a point between gridlines (half) or onto one, by one unit, when the scale has a half step. */
function setHalf(rng: Rng, ax: Axis, v: number, half: boolean): number {
  if (ax.u === ax.step || ((v - ax.min) % ax.step !== 0) === half) return v
  const opts = [v - ax.u, v + ax.u].filter(x => x >= ax.min + ax.kLo * ax.u && x <= ax.max)
  return rng.pick(opts)
}

/** A line with a clear trend: up or down by at least 3 steps with at most one small dip, or about the same throughout. */
function trendLine(rng: Rng, ax: Axis, count: number, t: Trend): number[] | null {
  const per = ax.step / ax.u
  let ks: number[]
  if (t === 'same') {
    const k0 = rng.int(ax.kLo + 1, ax.kHi - 1)
    ks = [k0, ...Array.from({ length: count - 1 }, () => k0 + rng.int(-1, 1))]
  } else {
    const dip = rng.next() < 0.5 ? rng.int(1, count - 2) : -1
    const incs = Array.from({ length: count - 1 }, (_, i) => (i === dip ? -rng.int(1, per) : rng.int(1, 2 * per)))
    const path = incs.reduce((p, d) => [...p, p[p.length - 1] + d], [0])
    const lo = Math.min(...path), hi = Math.max(...path)
    if (path[path.length - 1] < 3 * per || hi - lo > ax.kHi - ax.kLo) return null
    const k0 = rng.int(ax.kLo - lo, ax.kHi - hi)
    ks = path.map(p => k0 + p)
    if (t === 'down') ks.reverse()
  }
  const values = ks.map(k => ax.min + k * ax.u)
  return trendOf(values, ax.step) === t ? values : null
}

function graphOf(ctx: LineContext, ax: Axis, cats: string[], series: { label: string; values: number[] }[]): LineGraph {
  return { kind: 'lineGraph', title: ctx.title, valueLabel: ctx.valueLabel, categories: cats, series, min: ax.min, max: ax.max, step: ax.step }
}

/** A run of 5–8 categories in order. */
function catsOf(rng: Rng, ctx: LineContext): string[] {
  const count = rng.int(5, Math.min(8, ctx.cats.length))
  const s = rng.int(0, ctx.cats.length - count)
  return ctx.cats.slice(s, s + count)
}

type Ask = 'cell' | 'difference' | 'rise' | 'drop' | 'trend'
type Made = ReturnType<ItemTemplate['make']>

const promptOf = (ctx: LineContext, format: 'visual' | 'word', pair: boolean, question: string): string =>
  (format === 'word' ? `${ctx.story(pair)} ${question}` : `The graph shows ${ctx.shows(pair)}. ${question}`)

/** A value or a change between two points, on one line or (sometimes) two. null: draw again. */
function pointItem(rng: Rng, format: 'visual' | 'word', ask: 'cell' | 'difference', n: 2 | 3 | 4): Made | null {
  const ctx = rng.pick(CONTEXTS)
  const ax = axisOf(rng, ctx)
  const cats = catsOf(rng, ctx)
  const pair = ctx.pair !== undefined && rng.next() < 0.35
  const series = (pair ? ctx.pair! : [ctx.name]).map(label => ({ label, values: walk(rng, ax, cats.length) }))
  const s = rng.int(0, series.length - 1)
  const idx = ask === 'cell' ? [rng.int(0, cats.length - 1)] : rng.shuffle(cats.map((_, i) => i)).slice(0, 2).sort((a, b) => a - b)
  for (const i of idx) series[s].values[i] = setHalf(rng, ax, series[s].values[i], rng.next() < 0.6)
  const g = graphOf(ctx, ax, cats, series)
  const grid = gridOf(g)!
  const who = pair ? ctx.pair![s] : undefined
  let question: string, read: number[]
  if (ask === 'cell') {
    question = ctx.cell(cats[idx[0]], who)
    read = idx
  } else {
    const [i, j] = idx
    const [a, b] = [series[s].values[i], series[s].values[j]]
    if (a === b) return null
    question = ctx.change(cats[i], cats[j], b > a, who)
    // Larger first: the later point for a rise, the earlier for a drop.
    read = b > a ? [j, i] : [i, j]
  }
  const base: DataBase = {
    skillId: SKILL, format, prompt: promptOf(ctx, format, pair, question), visual: g,
    dataOperands: { ask, values: read.map(i => series[s].values[i]), labels: read.map(i => readingLabel(grid, i, s)) },
  }
  return numericDataItem(rng, base, n, ctx.money, 0.4)
}

/** The biggest rise or drop from one point to the next, on one line; it must be one pair (no tie). */
function biggestItem(rng: Rng, format: 'visual' | 'word', n: 2 | 3 | 4): Made | null {
  const ctx = rng.pick(CONTEXTS)
  const ax = axisOf(rng, ctx)
  const cats = catsOf(rng, ctx)
  const dir = rng.pick(['rise', 'drop'] as const)
  const values = walk(rng, ax, cats.length, 4)
  const ch = values.slice(1).map((x, i) => (dir === 'rise' ? x - values[i] : values[i] - x))
  const best = Math.max(...ch)
  if (best <= 0 || ch.filter(c => c === best).length > 1) return null
  const g = graphOf(ctx, ax, cats, [{ label: ctx.name, values }])
  const base: DataBase = {
    skillId: SKILL, format, prompt: promptOf(ctx, format, false, ctx.biggest(dir)), visual: g,
    dataOperands: { ask: dir, values, labels: cats },
  }
  return numericDataItem(rng, base, n, ctx.money, 0.4)
}

/**
 * The trend from the first point to the last, as a choice of words. Each trend is the key a third of the time; at 2
 * choices the other word is drawn at random, at 3 or 4 all three words show (only 3 are honest). Every wrong word is a
 * misread (the line read the wrong way). The cue battery's trend rules check that no one word finds the key too often.
 */
function trendItem(rng: Rng, n: 2 | 3 | 4): Made {
  // The trend is drawn once, so redrawing a line that does not fit keeps each trend a third of the time.
  const t = rng.pick(['up', 'down', 'same'] as const)
  for (;;) {
    const ctx = rng.pick(CONTEXTS)
    const ax = axisOf(rng, ctx)
    const cats = catsOf(rng, ctx)
    const values = trendLine(rng, ax, cats.length, t)
    if (!values) continue
    const g = graphOf(ctx, ax, cats, [{ label: ctx.name, values }])
    const prompt = `The graph shows ${ctx.shows(false)}. ${ctx.trend(cats[0], cats[cats.length - 1])}`
    const others = rng.shuffle((['up', 'down', 'same'] as const).filter(x => x !== t)).slice(0, n === 2 ? 1 : 2)
    const choices: Choice[] = rng.shuffle([
      { id: t, label: TREND_LABELS[t] },
      ...others.map(o => ({ id: o, label: TREND_LABELS[o], error: 'misread' as const })),
    ])
    return {
      skillId: SKILL, format: 'visual', prompt, speak: speakMath(prompt), visual: g,
      dataOperands: { ask: 'trend', values, labels: cats },
      answer: { kind: 'choice', choiceId: t }, choices,
    }
  }
}

const isMoney = (item: Item): boolean => item.visual?.kind === 'lineGraph' && item.visual.valueLabel === 'Dollars'

/** solve(): worked from the drawn line (dataOperands names what is read, not its value). */
function solveLine(item: Item): string {
  const v = item.visual
  const ask = item.dataOperands?.ask
  if (v?.kind !== 'lineGraph') throw new Error(`${item.id}: no line graph`)
  if (ask === 'trend') return trendOf(v.series[0].values, v.step)
  if (ask === 'rise' || ask === 'drop') {
    const key = dataKey(ask, v.series[0].values)
    if (item.answer.kind !== 'choice') return String(key)
    return item.choices!.find(c => c.label === amountText(key, isMoney(item)))!.id
  }
  return solveNumeric(item, isMoney(item))
}

function until(make: () => Made | null): Made {
  for (;;) { const m = make(); if (m) return m }
}

const lineVisual: ItemTemplate = {
  id: `${SKILL}.visual`, skillId: SKILL, format: 'visual',
  make(rng, { choices }) {
    const x = rng.next()
    const ask: Ask = x < 0.3 ? 'cell' : x < 0.6 ? 'difference' : x < 0.8 ? 'rise' : 'trend'
    if (ask === 'trend') return trendItem(rng, choices)
    if (ask === 'rise') return until(() => biggestItem(rng, 'visual', choices))
    return until(() => pointItem(rng, 'visual', ask as 'cell' | 'difference', choices))
  },
  solve: solveLine,
}

const lineWord: ItemTemplate = {
  id: `${SKILL}.word`, skillId: SKILL, format: 'word',
  make(rng, { choices }) {
    return rng.next() < 0.6 ? until(() => pointItem(rng, 'word', 'difference', choices)) : until(() => biggestItem(rng, 'word', choices))
  },
  solve: solveLine,
}

/** Spot-the-mistake contexts: even scales only, so a point can sit halfway between gridlines. */
/** lo: no point below it (a cafe has at least 20 customers a day, as the pictures: Task D6). */
const SPOT_CONTEXTS: { noun: string; what: string; cats: string[]; axes: { step: number; min: number }[]; money: boolean; lo: number }[] = [
  { noun: 'an electric bill', what: 'the bill', cats: MONTHS, axes: [{ step: 10, min: 0 }, { step: 10, min: 40 }, { step: 20, min: 0 }], money: true, lo: 0 },
  { noun: 'shoe sales', what: 'sales', cats: MONTHS, axes: [{ step: 500, min: 0 }, { step: 1000, min: 0 }], money: true, lo: 0 },
  { noun: 'cafe customers', what: 'the customer count', cats: DAYS, axes: [{ step: 10, min: 0 }, { step: 20, min: 0 }, { step: 10, min: 40 }], money: false, lo: 20 },
]
const PEOPLE = ['Kim', 'Raj', 'Dana', 'Luis', 'Keisha', 'Tom']

const lineSpot: ItemTemplate = {
  id: `${SKILL}.spotMistake`, skillId: SKILL, format: 'spotMistake',
  make(rng) {
    // The wrong line is drawn once, so redraws keep each line a third of the time.
    const bad = rng.int(1, 3) as 1 | 2 | 3
    for (;;) {
      const ctx = rng.pick(SPOT_CONTEXTS)
      const { step, min } = rng.pick(ctx.axes)
      const max = min + step * rng.int(6, 10)
      const t = (v: number): string => amountText(v, ctx.money)
      const [i, j] = rng.shuffle(ctx.cats.map((_, k) => k)).slice(0, 2).sort((a, b) => a - b)
      // Ruling D22: both points sit halfway between gridlines, so each line is as likely a slip as the other (with one point
      // on a gridline, "pick the halfway point's line" found the key 49% at 3 choices). Each point at least a step inside
      // the axis, so a gridline either side is on it, and not below the context's floor.
      const kLo = Math.max(2, Math.ceil((2 * (ctx.lo - min)) / step))
      const point = (): number => {
        for (;;) { const k = rng.int(kLo, 2 * ((max - min) / step) - 2); if (k % 2 === 1) return min + (k * step) / 2 }
      }
      const [a, b] = [point(), point()]
      if (a === b) continue
      const up = b > a
      const [ca, cb] = [ctx.cats[i], ctx.cats[j]]
      const labels: [string, string] = up ? [cb, ca] : [ca, cb]
      const vals: [number, number] = up ? [b, a] : [a, b]
      const where = (v: number): string => ((v - min) % step === 0 ? `at ${t(v)}` : `halfway between ${t(v - step / 2)} and ${t(v + step / 2)}`)
      // A misread (Ruling D23): the point read one gridline step off, at the next halfway mark below or above it (45 or
      // 65 for 55), on the axis and not below the context's floor. Never a value the prompt prints, and every line's
      // number has the same shape (a gridline value made "pick the round number, else line 3" find the key every time).
      const wrong = (v: number): number => rng.pick([v - step, v + step].filter(w => w > min && w < max && w >= ctx.lo))
      const prompt = `A graph of ${ctx.noun} has gridlines every ${t(step)}. ${ca} is ${where(a)}; ${cb} is ${where(b)}. ${rng.pick(PEOPLE)} found how much ${ctx.what} went ${up ? 'up' : 'down'}. Which line has a mistake?`
      const made = spotMade(rng, SKILL, prompt, { labels, values: vals, wrongs: [wrong(vals[0]), wrong(vals[1])], ask: 'difference', money: ctx.money, bad, swapShare: 0.25 })
      if (made) return made
    }
  },
  // The prompt says where each point sits; "halfway between L and U" is (L + U) / 2. The change is always a difference.
  solve: item => {
    const num = (s: string): number => Number(s.replace(/[$,]/g, ''))
    const pts = [...item.prompt.matchAll(/([A-Z][a-z]+) is (?:at (\$?[\d,]+)|halfway between (\$?[\d,]+) and (\$?[\d,]+))/g)]
      .map(m => [m[1].toLowerCase(), m[2] !== undefined ? num(m[2]) : (num(m[3]) + num(m[4])) / 2] as const)
    return spotSolve(item, label => pts.find(p => p[0] === label)![1], true)
  },
}

export const LINE_GRAPH_TEMPLATES: ItemTemplate[] = [lineVisual, lineWord, lineSpot]
