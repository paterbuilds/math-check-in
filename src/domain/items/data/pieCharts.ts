import type { Rng } from '../../rng'
import { speakMath } from '../../speakMath'
import type { Item, VisualSpec } from '../../types'
import { lineChoices } from '../distractors'
import type { ItemTemplate } from '../generator'
import { speakLines } from '../wholeOpsCommon'
import { amountText, cellValue, namedChoiceItem, numericDataItem, sliceAmount, solveNamed, solveNumeric } from './dataCommon'
import type { DataBase } from './dataCommon'

/**
 * read-pie-chart (spec §7.1): the largest share, a percent of a total, the amount in a slice. Visual: which slice is the
 * largest (a choice of slice labels), or how much one slice is (percent × the total printed under the pie). Word: a short
 * story over the pie asking a slice's amount, or what percent two slices make together (Ruling D7: the picture is kept).
 * Spot the mistake: no picture (Ruling D10); the prompt gives the total and two slices' percents, and the worked lines find
 * one slice's amount by way of 10%.
 *
 * Amounts are whole with no calculator: percent pies use multiples of 5% over totals that are multiples of 20; fraction
 * pies (show 'fraction', a quarter of the largest-share and amount items) use halves, quarters, eighths, fifths and tenths
 * over totals that are multiples of 40. Slices are drawn in random order, so the largest is not always first.
 */
const SKILL = 'read-pie-chart'

interface PieContext {
  title: string
  pool: string[]
  /** "$" or a plural unit word (Ruling D3: "Total: $2,400", "Total: 40 hours"). */
  unit: string
  totals: number[]
  shows: string
  story: string
  amount: (s: string) => string
  largest: string
  together: (a: string, b: string) => string
  /**
   * Task D6: the share (in percent) each slice can take when its name sets one (a budget's rent is 25–50%, its gas
   * 5–15%); pies are redrawn until every slice fits. A context with fits is never used for "which part is the largest":
   * rent would be the answer without reading the pie.
   */
  fits?: Record<string, [number, number]>
}

const lower = (s: string): string => s.toLowerCase()

const CONTEXTS: PieContext[] = [
  { title: 'Monthly budget', pool: ['Rent', 'Food', 'Gas', 'Utilities', 'Savings', 'Clothes'], unit: '$', totals: [1600, 2000, 2400, 3000, 3200, 4000],
    shows: "how Jordan's monthly budget is split", story: 'Jordan made a pie chart of his monthly budget.',
    amount: s => `How many dollars of the budget go to ${lower(s)}?`, largest: 'Which part of the budget is the largest?',
    together: (a, b) => `What percent of the budget goes to ${lower(a)} and ${lower(b)} together?`,
    fits: { Rent: [25, 50], Food: [10, 30], Gas: [5, 15], Utilities: [5, 20], Savings: [5, 20], Clothes: [5, 15] } },
  { title: 'Where the paycheck goes', pool: ['Rent', 'Car payment', 'Groceries', 'Bills', 'Savings', 'Fun money'], unit: '$', totals: [1200, 1600, 2000, 2400],
    shows: 'how Tasha spends her paycheck', story: 'Tasha made a pie chart of how she spends each paycheck.',
    amount: s => `How many dollars of the paycheck go to ${lower(s)}?`, largest: 'Which part of the paycheck is the largest?',
    together: (a, b) => `What percent of the paycheck goes to ${lower(a)} and ${lower(b)} together?`,
    fits: { Rent: [25, 50], 'Car payment': [10, 25], Groceries: [10, 30], Bills: [10, 30], Savings: [5, 20], 'Fun money': [5, 15] } },
  { title: 'Sales by department', pool: ['Shoes', 'Shirts', 'Coats', 'Jeans', 'Hats', 'Socks'], unit: '$', totals: [4000, 6000, 8000, 10000, 12000],
    shows: "a clothing store's sales last month", story: "A clothing store manager charts last month's sales by department.",
    amount: s => `How many dollars of sales came from ${lower(s)}?`, largest: 'Which department had the largest share of sales?',
    together: (a, b) => `What percent of sales came from ${lower(a)} and ${lower(b)} together?` },
  { title: 'Hours in a work week', pool: ['Meetings', 'Phone calls', 'Email', 'Paperwork', 'Training', 'Site visits'], unit: 'hours', totals: [40],
    shows: "how Sam's work week is spent", story: 'Sam charts how he spends his work week.',
    amount: s => `How many hours of the week go to ${lower(s)}?`, largest: 'Which task takes the largest share of the week?',
    together: (a, b) => `What percent of the week goes to ${lower(a)} and ${lower(b)} together?` },
  { title: 'Shifts workers chose', pool: ['Morning', 'Day', 'Evening', 'Night', 'Weekend'], unit: 'workers', totals: [40, 80, 120, 200],
    shows: "which shift a company's workers chose", story: 'A company asked its workers which shift they want.',
    amount: s => `How many workers chose the ${lower(s)} shift?`, largest: 'Which shift did the largest share of workers choose?',
    together: (a, b) => `What percent of workers chose the ${lower(a)} or ${lower(b)} shift?` },
]

/** Simple fraction pies, as percents: halves, quarters, eighths, fifths and tenths. */
const FRACTION_PIES: number[][] = [
  [50, 25, 25], [50, 25, 12.5, 12.5], [25, 25, 25, 12.5, 12.5], [40, 20, 20, 20], [50, 30, 20], [40, 30, 20, 10],
  [37.5, 25, 25, 12.5], [60, 20, 20], [75, 12.5, 12.5], [30, 30, 20, 20],
]

type PieChart = Extract<VisualSpec, { kind: 'pieChart' }>

const hasOneLargest = (ps: number[]): boolean => ps.filter(p => p === Math.max(...ps)).length === 1

/** 3–6 slices of whole multiples of 5%, at least 5% each. */
export function percentSlices(rng: Rng, max: number): number[] {
  const k = rng.int(3, Math.min(6, max))
  const parts = Array.from({ length: k }, () => 1)
  for (let r = 20 - k; r > 0; r--) parts[rng.int(0, k - 1)]++
  return parts.map(p => p * 5)
}

/** A pie for the context: percents (or a fraction pie), labels in random order, and a total that makes amounts whole. */
function pieOf(rng: Rng, ctx: PieContext, fraction: boolean, oneLargest: boolean): PieChart {
  for (;;) {
    const ps = rng.shuffle(fraction ? rng.pick(FRACTION_PIES) : percentSlices(rng, ctx.pool.length))
    if (oneLargest && !hasOneLargest(ps)) continue
    const labels = rng.shuffle(ctx.pool).slice(0, ps.length)
    if (ctx.fits && labels.some((l, i) => ps[i] < ctx.fits![l][0] || ps[i] > ctx.fits![l][1])) continue
    const totals = fraction ? ctx.totals.filter(t => t % 40 === 0) : ctx.totals
    return {
      kind: 'pieChart', title: ctx.title, slices: labels.map((label, i) => ({ label, percent: ps[i] })),
      total: { value: rng.pick(totals), unit: ctx.unit }, ...(fraction ? { show: 'fraction' as const } : {}),
    }
  }
}

type Made = ReturnType<ItemTemplate['make']>

const promptOf = (ctx: PieContext, format: 'visual' | 'word', question: string): string =>
  (format === 'word' ? `${ctx.story} ${question}` : `The pie chart shows ${ctx.shows}. ${question}`)

function amountItem(rng: Rng, format: 'visual' | 'word', n: 2 | 3 | 4): Made {
  const ctx = rng.pick(CONTEXTS)
  const pie = pieOf(rng, ctx, rng.next() < 0.25, false)
  const s = rng.pick(pie.slices)
  const base: DataBase = {
    skillId: SKILL, format, prompt: promptOf(ctx, format, ctx.amount(s.label)), visual: pie,
    dataOperands: { ask: 'amount', values: [s.percent, pie.total!.value], labels: [s.label] },
  }
  // At most 3 choices: once ten-times-too-large is dropped when it tops the pie (Ruling D13), a fair set of 4 exists for
  // about 1 amount item in 100 (measured), too few for the battery to judge apart from noise.
  return numericDataItem(rng, base, Math.min(n, 3) as 2 | 3, ctx.unit === '$', 0.4)
}

/** "Which part is the largest": a choice of slice labels (the tallest picture rule is the skill: Ruling D9, by ask). */
function largestItem(rng: Rng, n: 2 | 3 | 4): Made {
  const ctx = rng.pick(CONTEXTS.filter(c => !c.fits))
  const pie = pieOf(rng, ctx, rng.next() < 0.25, true)
  const base: DataBase = {
    skillId: SKILL, format: 'visual', prompt: promptOf(ctx, 'visual', ctx.largest), visual: pie,
    dataOperands: { ask: 'largest', values: pie.slices.map(s => s.percent), labels: pie.slices.map(s => s.label) },
  }
  return namedChoiceItem(rng, base, n)
}

const percentText = (v: number): string => `${v}%`

/** What percent two slices make together (percent pies only). */
function togetherItem(rng: Rng, n: 2 | 3 | 4): Made {
  const ctx = rng.pick(CONTEXTS)
  const pie = pieOf(rng, ctx, false, false)
  const [a, b] = rng.shuffle(pie.slices).slice(0, 2)
  const base: DataBase = {
    skillId: SKILL, format: 'word', prompt: promptOf(ctx, 'word', ctx.together(a.label, b.label)), visual: pie,
    dataOperands: { ask: 'total', values: [a.percent, b.percent], labels: [a.label, b.label] },
  }
  return numericDataItem(rng, base, n, percentText, 0.4)
}

/** solve(): worked from the drawn pie. */
function solvePie(item: Item): string {
  const v = item.visual
  const ops = item.dataOperands
  if (v?.kind !== 'pieChart' || !ops) throw new Error(`${item.id}: no pie`)
  if (ops.ask === 'largest') return solveNamed(item)
  if (ops.ask === 'total') return solveNumeric(item, percentText)
  const slice = v.slices.find(s => s.label === ops.labels![0])!
  const key = sliceAmount(slice.percent, v.total!.value)
  if (item.answer.kind !== 'choice') return String(key)
  return item.choices!.find(c => c.label === amountText(key, v.total!.unit === '$'))!.id
}

const pieVisual: ItemTemplate = {
  id: `${SKILL}.visual`, skillId: SKILL, format: 'visual',
  make: (rng, { choices }) => (rng.next() < 0.4 ? largestItem(rng, choices) : amountItem(rng, 'visual', choices)),
  solve: solvePie,
}

const pieWord: ItemTemplate = {
  id: `${SKILL}.word`, skillId: SKILL, format: 'word',
  make: (rng, { choices }) => (rng.next() < 0.6 ? amountItem(rng, 'word', choices) : togetherItem(rng, choices)),
  solve: solvePie,
}

// ---------- spot the mistake: a slice's amount by way of 10% ----------

/** Each slice with the percents that suit its name (rent can be half a budget, gas cannot). */
const SPOT_CONTEXTS: { whole: string; slices: Record<string, number[]> }[] = [
  { whole: 'monthly budget', slices: { rent: [30, 40, 50], food: [20, 30], gas: [20], savings: [20, 30] } },
  { whole: 'paycheck', slices: { rent: [30, 40, 50], groceries: [20, 30], bills: [20, 30], savings: [20] } },
  { whole: 'yearly utility bill', slices: { heating: [30, 40, 50], electricity: [20, 30, 40], water: [20], internet: [20] } },
]
const PEOPLE = ['Kim', 'Raj', 'Dana', 'Luis', 'Keisha', 'Tom']
const SPOT_TOTALS = [1200, 1500, 1800, 2000, 2400, 3000]

const cap = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1)
/** A short slip in a written-out product (worked lines only, never a choice). */
const arithSlip = (x: number): number => x + (x >= 20 ? 10 : 1)

/**
 * The worked lines: 1. Rent: 30%, 2. 10% of $2,400 = $240, 3. 3 × $240 = $720. One line is wrong: the other slice's percent
 * copied (misread), 10% found by dividing by 100, or a slip in the product. Later lines carry a wrong value forward, so the
 * first wrong line is the mistake. Every line is a choice (U-1209c).
 */
const pieSpot: ItemTemplate = {
  id: `${SKILL}.spotMistake`, skillId: SKILL, format: 'spotMistake',
  make(rng) {
    const ctx = rng.pick(SPOT_CONTEXTS)
    // Two slices with different percents adding to at most 90%, so the pie has room for the rest.
    let a: string, b: string, p: number, q: number
    do {
      [a, b] = rng.shuffle(Object.keys(ctx.slices)).slice(0, 2)
      p = rng.pick(ctx.slices[a]); q = rng.pick(ctx.slices[b])
    } while (p === q || p + q > 90)
    const total = rng.pick(SPOT_TOTALS)
    const who = rng.pick(PEOPLE)
    const bad = rng.int(1, 3)
    const pRead = bad === 1 ? q : p
    const tenth = bad === 2 ? total / 100 : total / 10
    const product = (pRead / 10) * tenth
    const result = bad === 3 ? arithSlip(product) : product
    const t = (v: number): string => amountText(v, true)
    const lines = [`1. ${cap(a)}: ${pRead}%`, `2. 10% of ${t(total)} = ${t(tenth)}`, `3. ${pRead / 10} × ${t(tenth)} = ${t(result)}`]
    const prompt = `${who}'s ${ctx.whole} is ${t(total)}. A pie chart shows ${p}% for ${a} and ${q}% for ${b}. ${who} found how many dollars go to ${a}. Which line has a mistake?`
    return {
      skillId: SKILL, format: 'spotMistake', prompt,
      speak: `${speakMath(prompt)} ${speakLines(lines, l => cap(speakMath(l)))}`,
      answer: { kind: 'choice', choiceId: `line${bad}` },
      choices: lineChoices(lines.length, bad),
      visual: { kind: 'worked', lines },
    }
  },
  // The prompt gives the total and the asked slice's percent; check each line in turn.
  solve: item => {
    if (item.visual?.kind !== 'worked') throw new Error('no worked lines')
    const total = cellValue(/ is (\$[\d,]+)\. /.exec(item.prompt)![1])
    const asked = /go to ([a-z ]+)\. Which/.exec(item.prompt)![1]
    const m = /shows (\d+)% for ([a-z]+) and (\d+)% for ([a-z]+)\./.exec(item.prompt)!
    const p = m[2] === asked ? Number(m[1]) : Number(m[3])
    const [l1, l2, l3] = item.visual.lines
    const m1 = /^1\. .+: (\d+)%$/.exec(l1)!, m2 = /^2\. 10% of (\$[\d,]+) = (\$[\d,]+)$/.exec(l2)!, m3 = /^3\. (\d+) × (\$[\d,]+) = (\$[\d,]+)$/.exec(l3)!
    if (Number(m1[1]) !== p) return 'line1'
    if (cellValue(m2[1]) !== total || cellValue(m2[2]) !== total / 10) return 'line2'
    if (Number(m3[1]) !== p / 10 || cellValue(m3[2]) !== total / 10 || cellValue(m3[3]) !== (p * total) / 100) return 'line3'
    throw new Error('no mistake found')
  },
}

export const PIE_CHART_TEMPLATES: ItemTemplate[] = [pieVisual, pieWord, pieSpot]
