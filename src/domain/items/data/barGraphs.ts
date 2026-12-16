import type { Rng } from '../../rng'
import type { Item, VisualSpec } from '../../types'
import type { ItemTemplate } from '../generator'
import { numericDataItem, solveNumeric } from './dataCommon'
import type { DataBase } from './dataCommon'
import { spotMade, spotSolve } from './dataSpot'

/**
 * read-bar-graph (spec §7.1): scales counting by 1s, 2s, 5s, 10s, 50s and 100s; a bar between gridlines; the difference
 * between two bars. Visual: one bar's value, or how many more. Word: a short story over the graph asking how many more
 * or how many together (the picture is kept, as read-table's word items). Spot the mistake: the bars are described by
 * where they end against the gridlines, and the worked lines read them and add or subtract.
 *
 * A bar between gridlines sits on a half step, so only scales with a whole half step have them (2, 10, 50, 100: bars on
 * odd numbers, 5s, 25s, 50s); scales of 1s and 5s count whole steps (candidate ruling: no 0.5 or 2.5 readings, as Data
 * answers are whole here). The bars a question reads land between gridlines 65% of the time on those scales.
 */
const SKILL = 'read-bar-graph'

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const FIRST_HALF = ['January', 'February', 'March', 'April', 'May', 'June']
const SECOND_HALF = ['July', 'August', 'September', 'October', 'November', 'December']

interface BarContext {
  title: string
  /** What the graph shows, for "The graph shows …". */
  shows: string
  valueLabel: string
  /** Categories in display order; a run of 4–6 (or a subset in order) is shown. */
  pool: string[]
  consecutive: boolean
  steps: number[]
  money: boolean
  story: string
  cell: (c: string) => string
  difference: (a: string, b: string) => string
  total: (a: string, b: string) => string
}

const lower = (c: string): string => c.toLowerCase()

const CONTEXTS: BarContext[] = [
  { title: 'Meals sold', shows: 'meals sold at a food truck', valueLabel: 'Meals', pool: DAYS, consecutive: true, steps: [5, 10, 50], money: false,
    story: 'Lena runs a food truck and graphs her sales.',
    cell: c => `How many meals were sold on ${c}?`, difference: (a, b) => `How many more meals were sold on ${a} than on ${b}?`,
    total: (a, b) => `How many meals were sold on ${a} and ${b} together?` },
  { title: 'Hours worked this week', shows: 'the hours each worker worked this week', valueLabel: 'Hours', pool: ['Ana', 'Ben', 'Carla', 'Dev', 'Eli', 'Fay'], consecutive: false, steps: [1, 2, 5], money: false,
    story: 'A manager graphs the hours her crew worked this week.',
    cell: c => `How many hours did ${c} work this week?`, difference: (a, b) => `How many more hours did ${a} work than ${b}?`,
    total: (a, b) => `How many hours did ${a} and ${b} work together?` },
  { title: 'Electric bill', shows: 'the electric bill each month', valueLabel: 'Dollars', pool: FIRST_HALF, consecutive: true, steps: [10], money: true,
    story: 'Marcus graphs his electric bill each month.',
    cell: c => `How many dollars was the electric bill in ${c}?`, difference: (a, b) => `How many dollars more was the bill in ${a} than in ${b}?`,
    total: (a, b) => `How many dollars were the bills for ${a} and ${b} together?` },
  { title: 'Online orders', shows: 'online orders each month', valueLabel: 'Orders', pool: SECOND_HALF, consecutive: true, steps: [50, 100], money: false,
    story: 'A small online shop graphs its orders each month.',
    cell: c => `How many orders did the shop get in ${c}?`, difference: (a, b) => `How many more orders came in ${a} than in ${b}?`,
    total: (a, b) => `How many orders came in ${a} and ${b} together?` },
  { title: 'Items in stock', shows: 'the items in stock at a store', valueLabel: 'Items', pool: ['Shirts', 'Jeans', 'Jackets', 'Hats', 'Socks', 'Belts'], consecutive: false, steps: [2, 5, 10], money: false,
    story: 'Before a sale, a clerk graphs the stock in the store.',
    cell: c => `How many ${lower(c)} are in stock?`, difference: (a, b) => `How many more ${lower(a)} than ${lower(b)} are in stock?`,
    total: (a, b) => `How many ${lower(a)} and ${lower(b)} are in stock together?` },
  { title: 'Cars parked', shows: 'cars parked in a lot each day', valueLabel: 'Cars', pool: DAYS, consecutive: true, steps: [1, 2, 10], money: false,
    story: 'The owner of a small parking lot graphs how many cars park each day.',
    cell: c => `How many cars were parked in the lot on ${c}?`, difference: (a, b) => `How many more cars parked on ${a} than on ${b}?`,
    total: (a, b) => `How many cars parked on ${a} and ${b} together?` },
  { title: 'Hotline calls', shows: 'calls to a hotline each day', valueLabel: 'Calls', pool: DAYS, consecutive: true, steps: [10, 50, 100], money: false,
    story: 'A hotline graphs the calls it gets each day.',
    cell: c => `How many calls did the hotline get on ${c}?`, difference: (a, b) => `How many more calls came on ${a} than on ${b}?`,
    total: (a, b) => `How many calls came on ${a} and ${b} together?` },
]

/** The smallest unit a bar may end on: a half step when the step is even, else the step. */
const unitOf = (step: number): number => (step % 2 === 0 ? step / 2 : step)

/**
 * A bar value at least one step tall on the scale. `half`: on an even scale, between gridlines (true) or on one (false);
 * ignored on scales of 1s and 5s.
 */
function barValue(rng: Rng, step: number, max: number, half?: boolean): number {
  const u = unitOf(step)
  const lo = step / u, hi = max / u
  for (;;) {
    const k = rng.int(lo, hi)
    if (u === step || half === undefined || (k % 2 === 1) === half) return k * u
  }
}

type BarGraph = Extract<VisualSpec, { kind: 'barGraph' }>

function barGraph(rng: Rng, ctx: BarContext): BarGraph {
  const count = rng.int(4, ctx.pool.length)
  let categories: string[]
  if (ctx.consecutive) { const s = rng.int(0, ctx.pool.length - count); categories = ctx.pool.slice(s, s + count) }
  else categories = ctx.pool.filter(() => rng.next() < 0.75).slice(0, count)
  while (categories.length < 4) { categories.push(ctx.pool.find(c => !categories.includes(c))!); categories.sort((a, b) => ctx.pool.indexOf(a) - ctx.pool.indexOf(b)) }
  const step = rng.pick(ctx.steps)
  const max = step * rng.int(5, 10)
  const values = categories.map(() => barValue(rng, step, max))
  return { kind: 'barGraph', title: ctx.title, valueLabel: ctx.valueLabel, categories, values, max, step, ...(rng.next() < 0.3 ? { horizontal: true as const } : {}) }
}

/** Sets bar i's value between gridlines 65% of the time (on even scales), else on a gridline. */
function readBar(rng: Rng, g: BarGraph, i: number): void {
  g.values[i] = barValue(rng, g.step, g.max, rng.next() < 0.65)
}

function barItem(rng: Rng, format: 'visual' | 'word', ask: 'cell' | 'difference' | 'total', n: 2 | 3 | 4): ReturnType<ItemTemplate['make']> | null {
  const ctx = rng.pick(CONTEXTS)
  const g = barGraph(rng, ctx)
  const idx = rng.shuffle(g.categories.map((_, i) => i)).slice(0, ask === 'cell' ? 1 : 2)
  for (const i of idx) readBar(rng, g, i)
  if (ask === 'difference') {
    if (g.values[idx[0]] === g.values[idx[1]]) return null
    if (g.values[idx[0]] < g.values[idx[1]]) idx.reverse()
  }
  const [a, b] = idx.map(i => g.categories[i])
  const question = ask === 'cell' ? ctx.cell(a) : ask === 'difference' ? ctx.difference(a, b) : ctx.total(a, b)
  const prompt = format === 'word' ? `${ctx.story} ${question}` : `The graph shows ${ctx.shows}. ${question}`
  const base: DataBase = {
    skillId: SKILL, format, prompt, visual: g,
    dataOperands: { ask, values: idx.map(i => g.values[i]), labels: idx.map(i => g.categories[i]) },
  }
  return numericDataItem(rng, base, n, ctx.money, 0.4)
}

const isMoneyGraph = (item: Item): boolean => item.visual?.kind === 'barGraph' && item.visual.valueLabel === 'Dollars'

const barVisual: ItemTemplate = {
  id: `${SKILL}.visual`, skillId: SKILL, format: 'visual',
  make(rng, { choices }) {
    const ask = rng.next() < 0.6 ? 'cell' : 'difference'
    for (;;) { const made = barItem(rng, 'visual', ask, choices); if (made) return made }
  },
  solve: item => solveNumeric(item, isMoneyGraph(item)),
}

const barWord: ItemTemplate = {
  id: `${SKILL}.word`, skillId: SKILL, format: 'word',
  make(rng, { choices }) {
    const ask = rng.pick(['difference', 'total'] as const)
    for (;;) { const made = barItem(rng, 'word', ask, choices); if (made) return made }
  },
  solve: item => solveNumeric(item, isMoneyGraph(item)),
}

/** Spot-the-mistake contexts: even scales only, so one bar can end halfway between gridlines. */
const SPOT_CONTEXTS: { noun: string; unit: string; pool: string[]; steps: number[] }[] = [
  { noun: 'meals sold', unit: 'meals', pool: DAYS, steps: [10, 50] },
  { noun: 'online orders', unit: 'orders', pool: SECOND_HALF, steps: [50, 100] },
  // "hotline" across the strand (pictures too): one word, so the longest prompt keeps to 40 words.
  { noun: 'hotline calls', unit: 'calls', pool: DAYS, steps: [10, 50, 100] },
  { noun: 'cars parked', unit: 'cars', pool: DAYS, steps: [2, 10] },
]
const PEOPLE = ['Kim', 'Raj', 'Dana', 'Luis', 'Keisha', 'Tom']

/** Where a bar ends, in words: "at 60" or "halfway between 30 and 40". */
const position = (v: number, step: number): string =>
  (v % step === 0 ? `at ${v}` : `halfway between ${Math.floor(v / step) * step} and ${Math.floor(v / step) * step + step}`)

const barSpot: ItemTemplate = {
  id: `${SKILL}.spotMistake`, skillId: SKILL, format: 'spotMistake',
  make(rng) {
    // The wrong line is drawn once, so redraws keep each line a third of the time.
    const bad = rng.int(1, 3) as 1 | 2 | 3
    for (;;) {
      const ctx = rng.pick(SPOT_CONTEXTS)
      const step = rng.pick(ctx.steps)
      const max = step * rng.int(6, 10)
      const [ca, cb] = rng.shuffle(ctx.pool).slice(0, 2)
      // Ruling D22: both bars end halfway between gridlines, so each line is as likely a slip as the other (with one bar
      // on a gridline, "pick the halfway bar's line" found the key 49% at 3 choices).
      const values = [barValue(rng, step, max - step, true), barValue(rng, step, max - step, true)] as [number, number]
      const ask = rng.pick(['difference', 'total'] as const)
      if (values[0] === values[1]) continue
      const [ia, ib] = ask === 'difference' && values[0] < values[1] ? [1, 0] : [0, 1]
      const labels: [string, string] = [[ca, cb][ia], [ca, cb][ib]]
      const vals: [number, number] = [values[ia], values[ib]]
      // A misread (Ruling D23): the bar read one gridline step off, at the next halfway mark below or above it (45 or 65
      // for 55). Never a value the prompt prints, and every line's number has the same shape (a gridline value made
      // "pick the round number, else line 3" find the key every time).
      const wrong = (v: number): number => rng.pick([v - step, v + step].filter(w => w > 0 && w < max))
      const who = rng.pick(PEOPLE)
      const task = ask === 'difference' ? `${who} found how many more ${ctx.unit} ${labels[0]} had than ${labels[1]}.` : `${who} added the ${labels[0]} and ${labels[1]} bars.`
      const prompt = `A graph of ${ctx.noun} has gridlines every ${step}. ${labels[0]}'s bar ends ${position(vals[0], step)}. ${labels[1]}'s bar ends ${position(vals[1], step)}. ${task} Which line has a mistake?`
      const made = spotMade(rng, SKILL, prompt, { labels, values: vals, wrongs: [wrong(vals[0]), wrong(vals[1])], ask, money: false, bad })
      if (made) return made
    }
  },
  // The prompt says where each bar ends; "halfway between L and U" is (L + U) / 2.
  solve: item => {
    const bars = [...item.prompt.matchAll(/([A-Z][a-z]+)'s bar ends (?:at (\d+)|halfway between (\d+) and (\d+))/g)]
      .map(m => [m[1].toLowerCase(), m[2] !== undefined ? Number(m[2]) : (Number(m[3]) + Number(m[4])) / 2] as const)
    return spotSolve(item, label => bars.find(b => b[0] === label)![1])
  },
}

export const BAR_GRAPH_TEMPLATES: ItemTemplate[] = [barVisual, barWord, barSpot]
