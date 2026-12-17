import type { Rng } from '../../rng'
import { decLabel, fracToDec } from '../../decimals'
import { fracText, fracValueEq, simplify } from '../../fractions'
import { gcd } from '../../math'
import { speakMath } from '../../speakMath'
import type { Choice, Frac, Item, VisualSpec } from '../../types'
import { formatNumber } from '../distractors'
import type { FracWrong } from '../fractionCommon'
import type { ChoiceCount, ItemTemplate } from '../generator'
import type { Made } from '../wholeOpsCommon'
import { cellValue, fairDataPick, fartherCells, gridOf, wrongCell } from './dataCommon'
import type { DataBase, DataGrid, ExtraRules } from './dataCommon'
import { percentSlices } from './pieCharts'

/**
 * Task D5 (spec §7.1): probability of one event, as a fraction, decimal or percent. Visual: a table of counts (with or
 * without a Total row) or a percent pie; the student reads the favourable count and the total off the picture (the prompt
 * and read-aloud never say them). Word: an adult story that gives the counts. Symbolic: the bare statement with no story
 * ("There are 20 equally likely outcomes, and 6 of them are favorable…"), as other strands' symbolic items are the bare
 * sum or list (candidate ruling).
 *
 * Answers: a choice set in one form (fraction, decimal or percent; the form is drawn per item from those that show the
 * key exactly, and a pie never asks the percent it prints), or a typed fraction on the fraction pad, graded by value
 * (2-R5: unsimplified is correct with the note) unless the prompt says "in simplest form" (mustSimplify).
 *
 * dataOperands: ask 'probability'; values [favourable, total, ...the story's other counts] (a pie: [percent, 100]);
 * labels: the row or slice read (visual items only).
 */
const SKILL = 'probability'

const fr = (num: number, den: number): Frac => ({ whole: 0, num, den })
const aOrAn = (word: string): string => (/^[aeiou]/i.test(word) ? 'an' : 'a')

/** The counts of a table's category rows (its Total row left out), or a pie's percents. */
function categoryValues(v: VisualSpec | undefined): { labels: string[]; values: number[] } | null {
  if (v?.kind === 'dataTable') {
    const rows = v.rows.filter(r => r[0] !== 'Total')
    return { labels: rows.map(r => r[0]), values: rows.map(r => cellValue(r[1])) }
  }
  if (v?.kind === 'pieChart') return { labels: v.slices.map(s => s.label), values: v.slices.map(s => s.percent) }
  return null
}

/**
 * The tagged wrong answers of a probability item (spec §10), most diagnostic first, each value once (its first tag
 * kept), never the key: the odds favourable : unfavourable as a fraction (concept), the fraction upside down (concept,
 * greater than 1), a neighbouring row or slice read instead of the asked one, then rows or slices farther off (misread:
 * wrongCell), a story's other count over the total (concept: no table was misread), the chance it does NOT happen
 * (concept), the odds against, unfavourable : favourable (concept), and the decimal point one or two places off
 * (placeValue: 0.3 as 0.03 or 0.003, 30% as 3% or 0.3%). The one source for an item's
 * wrong choices and for classifyData.
 */
export function probWrongs(item: Pick<Item, 'visual' | 'dataOperands'>): FracWrong[] {
  const ops = item.dataOperands
  if (!ops || ops.ask !== 'probability') return []
  const [f, t, ...others] = ops.values
  const raw: FracWrong[] = []
  if (t - f > 0) raw.push({ value: fr(f, t - f), error: 'concept' })
  raw.push({ value: fr(t, f), error: 'concept' })
  const cats = categoryValues(item.visual)
  const i = cats && ops.labels ? cats.labels.indexOf(ops.labels[0]) : -1
  if (cats && i >= 0) raw.push(...[...wrongCell(cats.values, i), ...fartherCells(cats.values, i)].map(w => ({ value: fr(w.value, t), error: w.error })))
  raw.push(...others.map(c => ({ value: fr(c, t), error: 'concept' as const })))
  raw.push({ value: fr(t - f, t), error: 'concept' }, { value: fr(t - f, f), error: 'concept' })
  raw.push({ value: fr(f, 10 * t), error: 'placeValue' }, { value: fr(f, 100 * t), error: 'placeValue' })
  const key = fr(f, t)
  const out: FracWrong[] = []
  for (const w of raw) {
    if (w.value.num <= 0 || fracValueEq(w.value, key) || out.some(o => fracValueEq(o.value, w.value))) continue
    out.push({ value: simplify(w.value), error: w.error })
  }
  return out
}

// ---------- choice forms ----------

export type ProbForm = 'fraction' | 'decimal' | 'percent'

/**
 * A value as a choice in one form, with the number the cue battery reads from it: "3/8" (0.375), "0.375", "37.5%" (37.5);
 * a whole number as "5". Null when the form cannot show it exactly (1/3 as a decimal; at most 3 decimal places, or a
 * percent to 1 place, so the calculator-off student can work it).
 */
export function probChoice(f: Frac, form: ProbForm): { label: string; value: number } | null {
  const s = simplify(f)
  if (form === 'fraction') return { label: s.den === 1 ? formatNumber(s.num) : `${s.num}/${s.den}`, value: s.num / s.den }
  if (form === 'decimal') { const d = fracToDec(s, 3); return d ? { label: decLabel(d), value: s.num / s.den } : null }
  const p = fracToDec(fr(100 * s.num, s.den), 1)
  return p ? { label: `${decLabel(p)}%`, value: (100 * s.num) / s.den } : null
}

const NO_PICTURE: DataGrid = { rows: [], cols: [], cells: [], printed: [] }

/** A fraction label's denominator as shown ("3/10" 10; a whole number "5" 1). */
const shownDen = (label: string): number => { const m = /\/(\d+)$/.exec(label); return m ? Number(m[1]) : 1 }

/**
 * Ruling D19: a fraction set is judged by its denominators as shown — the largest (the count over the total has it unless
 * the complement or a misread ties or beats it: odds, upside down and odds against always show a smaller one), the
 * smallest, the ones another choice shares and the odd one out — as the battery's fractionRates judges them.
 */
function denominatorRules(denOf: Map<number, number>): ExtraRules {
  return opts => {
    const dens = opts.map(v => denOf.get(v)!)
    const shared = opts.filter((_, i) => dens.filter(d => d === dens[i]).length > 1)
    return [
      ['largest denominator', opts.filter((_, i) => dens[i] === Math.max(...dens))],
      ['smallest denominator', opts.filter((_, i) => dens[i] === Math.min(...dens))],
      ['shared denominator', shared],
      ['odd denominator out', shared.length ? opts.filter(v => !shared.includes(v)) : []],
    ]
  }
}

/**
 * Ruling D19: on a pie the printed percents are the probabilities ×100, so a choice of 0.25 or 1/4 "is" the printed 25%:
 * the printed-value rules read the slices in probability units, and the slice rules (largest, smallest, first, last slice)
 * pick the choice equal to that slice's share, as the battery reads a pie item's choices ×100.
 */
function pieGrid(v: Extract<VisualSpec, { kind: 'pieChart' }>): { grid: DataGrid; rules: ExtraRules } {
  const shares = v.slices.map(s => s.percent / 100)
  const pick = (target: number[]) => (opts: number[]): number[] => opts.filter(o => target.includes(o))
  const rules: ExtraRules = opts => [
    ['largest slice', pick(shares.filter(x => x === Math.max(...shares)))(opts)],
    ['smallest slice', pick(shares.filter(x => x === Math.min(...shares)))(opts)],
    ['first slice', pick([shares[0]])(opts)],
    ['last slice', pick([shares[shares.length - 1]])(opts)],
  ]
  return { grid: { ...gridOf(v)!, printed: shares }, rules }
}

/**
 * A probability item: typed `typedShare` of the time (the fraction pad; "in simplest form" on about a third of those whose
 * plain count fraction is not already simplest), otherwise a choice set in one form drawn from `forms` (in random order,
 * the first that shows the key and has a fair set) by fairDataPick, so that no generic guessing rule, decimal-point rule
 * or printed-value rule (on a pie, in the picture's units: Ruling D19), nor a denominator rule on a fraction set (Ruling D19),
 * finds the key more than chance + 6 points; typed when no form has a fair set. Placement slips are
 * decimal-point slips, so a fraction set leaves them out.
 */
function probItem(rng: Rng, base: DataBase, n: ChoiceCount, forms: ProbForm[], typedShare: number): Made {
  const [f, t] = base.dataOperands.values
  const key = fr(f, t)
  if (rng.next() >= typedShare) {
    const wrongs = probWrongs(base)
    for (const form of rng.shuffle(forms)) {
      const k = probChoice(key, form)
      if (!k) continue
      const pool = wrongs.filter(w => form !== 'fraction' || w.error !== 'placeValue')
        .flatMap(w => { const c = probChoice(w.value, form); return c ? [{ w, c }] : [] })
      const pie = base.visual?.kind === 'pieChart' ? pieGrid(base.visual) : null
      const dens = form === 'fraction' ? denominatorRules(new Map([[k.value, shownDen(k.label)], ...pool.map(x => [x.c.value, shownDen(x.c.label)] as [number, number])])) : null
      const extra: ExtraRules | undefined = pie || dens ? opts => [...(pie ? pie.rules(opts) : []), ...(dens ? dens(opts) : [])] : undefined
      const picked = fairDataPick(rng, k.value, pool.map(x => ({ value: x.c.value, error: x.w.error })), n, pie?.grid ?? gridOf(base.visual) ?? NO_PICTURE, [], true, extra)
      if (!picked) continue
      const id = (v: Frac): string => { const s = simplify(v); return `p${s.num}-${s.den}` }
      const choices: Choice[] = rng.shuffle([
        { id: id(key), label: k.label },
        ...picked.map(p => { const x = pool.find(y => y.c.value === p.value)!; return { id: id(x.w.value), label: x.c.label, error: x.w.error } }),
      ])
      return { ...base, speak: speakMath(base.prompt), answer: { kind: 'choice', choiceId: id(key) }, choices }
    }
  }
  const mustSimplify = gcd(f, t) > 1 && rng.next() < 0.35
  const prompt = `${base.prompt} ${mustSimplify ? 'Answer as a fraction in simplest form.' : 'Answer as a fraction.'}`
  return { ...base, prompt, speak: speakMath(prompt), answer: { kind: 'fraction', value: simplify(key), ...(mustSimplify ? { mustSimplify: true as const } : {}) } }
}

// ---------- visual: a table of counts or a percent pie ----------

interface PictureContext {
  /** Table title and pie title. */
  title: string
  pie: string
  corner: string
  header: string
  cats: string[]
  draw: string
  ask: (cat: string) => string
}

const PICTURES: PictureContext[] = [
  { title: 'Raffle tickets sold', pie: 'Raffle tickets by seller', corner: 'Seller', header: 'Tickets', cats: ['Ana', 'Ben', 'Carla', 'Dev', 'Eli'],
    draw: 'One winning ticket is drawn at random.', ask: c => `it was sold by ${c}` },
  { title: 'Cars in the parking lot', pie: 'Cars in the lot by color', corner: 'Color', header: 'Cars', cats: ['White', 'Black', 'Silver', 'Red', 'Blue'],
    draw: 'One car in the lot is picked at random.', ask: c => `it is ${c.toLowerCase()}` },
  { title: 'Bolts in a bag', pie: 'Bolts in a bag by type', corner: 'Type', header: 'Bolts', cats: ['Hex', 'Carriage', 'Lag', 'Stove', 'Machine'],
    draw: 'One bolt is taken out without looking.', ask: c => `it is ${aOrAn(c)} ${c.toLowerCase()} bolt` },
  { title: 'Socks in a drawer', pie: 'Socks in a drawer by color', corner: 'Color', header: 'Socks', cats: ['Black', 'White', 'Gray', 'Navy', 'Brown'],
    draw: 'One sock is pulled out without looking.', ask: c => `it is ${c.toLowerCase()}` },
  { title: 'Shifts on the schedule', pie: 'Shifts on the schedule', corner: 'Shift', header: 'Shifts', cats: ['Morning', 'Day', 'Evening', 'Night', 'Weekend'],
    draw: 'A new worker is given one shift at random.', ask: c => `it is ${aOrAn(c)} ${c.toLowerCase()} shift` },
]

/** 3–5 categories of distinct counts 2–15, a Total row half the time; the asked row is never half the total. */
function tableItem(rng: Rng, n: ChoiceCount): Made {
  for (;;) {
    const ctx = rng.pick(PICTURES)
    const cats = ctx.cats.slice(0, rng.int(3, 5))
    const counts: number[] = []
    while (counts.length < cats.length) { const c = rng.int(2, 15); if (!counts.includes(c)) counts.push(c) }
    const total = counts.reduce((a, b) => a + b, 0)
    const i = rng.int(0, cats.length - 1)
    if (2 * counts[i] === total) continue
    const withTotal = rng.next() < 0.5
    const visual: VisualSpec = {
      kind: 'dataTable', title: ctx.title, columns: [ctx.corner, ctx.header],
      rows: [...cats.map((c, j) => [c, String(counts[j])]), ...(withTotal ? [['Total', String(total)]] : [])],
    }
    const base: DataBase = {
      skillId: SKILL, format: 'visual', visual,
      prompt: `The table shows ${ctx.title.toLowerCase()}. ${ctx.draw} What is the probability ${ctx.ask(cats[i])}?`,
      dataOperands: { ask: 'probability', values: [counts[i], total], labels: [cats[i]] },
    }
    return probItem(rng, base, n, ['fraction', 'decimal', 'percent'], 0.45)
  }
}

/** A percent pie (multiples of 5%); the answer is the slice's share as a fraction or decimal, never the printed percent. */
function pieItem(rng: Rng, n: ChoiceCount): Made {
  for (;;) {
    const ctx = rng.pick(PICTURES)
    const ps = percentSlices(rng, ctx.cats.length)
    const cats = rng.shuffle(ctx.cats).slice(0, ps.length)
    const i = rng.int(0, ps.length - 1)
    if (ps[i] === 50) continue
    const visual: VisualSpec = { kind: 'pieChart', title: ctx.pie, slices: cats.map((label, j) => ({ label, percent: ps[j] })) }
    const base: DataBase = {
      skillId: SKILL, format: 'visual', visual,
      prompt: `The pie chart shows ${ctx.pie.toLowerCase()}. ${ctx.draw} What is the probability ${ctx.ask(cats[i])}?`,
      dataOperands: { ask: 'probability', values: [ps[i], 100], labels: [cats[i]] },
    }
    return probItem(rng, base, n, ['fraction', 'decimal'], 0.45)
  }
}

// ---------- word: adult stories that give the counts ----------

const PEOPLE = ['Rosa', 'Marcus', 'Dana', 'Luis', 'Keisha', 'Tom']
/** Totals a calculator-off student can turn into a decimal or percent. */
const NICE = [4, 5, 8, 10, 20, 25, 40, 50]

/** A favourable count 2..t − 1 (at most max) that is not half of t. */
const favOf = (rng: Rng, t: number, max = t - 1): number => { for (;;) { const f = rng.int(2, Math.min(max, t - 1)); if (2 * f !== t) return f } }

/** Distinct counts lo..hi, the first of which is asked about once shuffled back (never half the total). */
function parts(rng: Rng, k: number, lo: number, hi: number): number[] {
  for (;;) {
    const cs: number[] = []
    while (cs.length < k) { const c = rng.int(lo, hi); if (!cs.includes(c)) cs.push(c) }
    const total = cs.reduce((a, b) => a + b, 0)
    if (cs.every(c => 2 * c !== total)) return cs
  }
}

interface Story { prompt: string; values: number[] }

const DECK: [string, string, number][] = [
  ['hearts', 'a heart', 13], ['face cards', 'a face card', 12], ['aces', 'an ace', 4], ['clubs', 'a club', 13], ['red face cards', 'a red face card', 6],
]

const STORIES: ((rng: Rng) => Story)[] = [
  rng => {
    const who = rng.pick(PEOPLE)
    const t = rng.pick([20, 25, 40, 50, 60, 80, 100, 120, 200]), f = favOf(rng, t, 12)
    return { prompt: `A raffle sold ${t} tickets. ${who} bought ${f} of them. One winning ticket is drawn at random. What is the probability that ${who} wins?`, values: [f, t] }
  },
  rng => {
    const [many, one, f] = rng.pick(DECK)
    return { prompt: `A standard deck has 52 cards, and ${f} of them are ${many}. One card is drawn at random. What is the probability it is ${one}?`, values: [f, 52] }
  },
  rng => {
    const t = rng.pick([20, 25, 40, 50, 80, 100, 120]), f = favOf(rng, t, Math.min(t - 1, 60))
    const color = rng.pick(['white', 'black', 'silver', 'red'])
    return { prompt: `A parking lot has ${t} cars, and ${f} of them are ${color}. One car is picked at random for a check. What is the probability it is ${color}?`, values: [f, t] }
  },
  rng => {
    const t = rng.pick([10, 20, 25, 30, 40, 50]), f = favOf(rng, t, Math.min(t - 1, 15))
    return { prompt: `This month's schedule has ${t} shifts, and ${f} of them are night shifts. A new worker is given one shift at random. What is the probability it is a night shift?`, values: [f, t] }
  },
  rng => {
    const kinds = rng.shuffle(['hex', 'carriage', 'lag', 'machine']).slice(0, rng.int(2, 3))
    const cs = parts(rng, kinds.length, 2, 15)
    const i = rng.int(0, kinds.length - 1)
    const list = kinds.map((k, j) => `${cs[j]} ${k} bolts`)
    const listed = list.length === 2 ? list.join(' and ') : `${list[0]}, ${list[1]} and ${list[2]}`
    return {
      prompt: `A bag holds ${listed}. One bolt is taken out without looking. What is the probability it is ${aOrAn(kinds[i])} ${kinds[i]} bolt?`,
      values: [cs[i], cs.reduce((a, b) => a + b, 0), ...cs.filter((_, j) => j !== i)],
    }
  },
  rng => {
    const colors = rng.shuffle(['black', 'white', 'gray', 'navy', 'brown']).slice(0, 3)
    const cs = parts(rng, 3, 2, 12)
    const i = rng.int(0, 2)
    return {
      prompt: `A drawer has ${cs[0]} ${colors[0]}, ${cs[1]} ${colors[1]} and ${cs[2]} ${colors[2]} socks. One sock is pulled out without looking. What is the probability it is ${colors[i]}?`,
      values: [cs[i], cs[0] + cs[1] + cs[2], ...cs.filter((_, j) => j !== i)],
    }
  },
]

/**
 * Word and symbolic items show at most 3 choices (D14/D17 pattern): with no picture there are only the concept and
 * placement wrongs, and a fair set of 4 was found for about 1 word item in 80 and no symbolic item (measured), a group too
 * small for the battery to judge (Ruling D15).
 */
function storyItem(rng: Rng, n: ChoiceCount): Made {
  const s = rng.pick(STORIES)(rng)
  const base: DataBase = { skillId: SKILL, format: 'word', prompt: s.prompt, dataOperands: { ask: 'probability', values: s.values } }
  return probItem(rng, base, Math.min(n, 3) as 2 | 3, ['fraction', 'decimal', 'percent'], 0.45)
}

// ---------- symbolic: the bare statement ----------

function symbolicItem(rng: Rng, n: ChoiceCount): Made {
  const t = rng.next() < 0.6 ? rng.pick(NICE) : rng.pick([6, 9, 12, 15, 16, 24, 30, 36])
  const f = favOf(rng, t)
  const prompt = rng.next() < 0.5
    ? `There are ${t} equally likely outcomes, and ${f} of them are favorable. What is the probability of a favorable outcome?`
    : `An event happens in ${f} out of ${t} equally likely outcomes. What is the probability of the event?`
  const base: DataBase = { skillId: SKILL, format: 'symbolic', prompt, dataOperands: { ask: 'probability', values: [f, t] } }
  return probItem(rng, base, Math.min(n, 3) as 2 | 3, ['fraction', 'decimal', 'percent'], 0.45)
}

// ---------- solve: worked from the picture or the prompt, independently of the builders ----------

/** The favourable count and the total, read from the picture (the asked row or slice) or the prompt's numbers. */
function readCounts(item: Item): [number, number] {
  const v = item.visual
  const ops = item.dataOperands!
  if (v?.kind === 'dataTable') {
    const row = v.rows.find(r => r[0] === ops.labels![0])!
    const totalRow = v.rows.find(r => r[0] === 'Total')
    const total = totalRow ? cellValue(totalRow[1]) : v.rows.reduce((a, r) => a + cellValue(r[1]), 0)
    return [cellValue(row[1]), total]
  }
  if (v?.kind === 'pieChart') return [v.slices.find(s => s.label === ops.labels![0])!.percent, 100]
  const nums = (item.prompt.match(/\d+/g) ?? []).map(Number)
  // A story listing its counts ("9 hex bolts and 7 carriage bolts"): the total is their sum; else "f of t" or "t …, f of them".
  if (ops.values.length > 2) {
    if (!nums.includes(ops.values[0])) throw new Error(`${item.id}: the asked count is not in the prompt`)
    return [ops.values[0], nums.reduce((a, b) => a + b, 0)]
  }
  return [Math.min(...nums), Math.max(...nums)]
}

/** A choice label's value as a probability: "3/8", "0.375", "37.5%". */
const labelValue = (label: string): number => {
  const m = /^(\d+)\/(\d+)$/.exec(label)
  if (m) return Number(m[1]) / Number(m[2])
  return label.endsWith('%') ? Number(label.slice(0, -1)) / 100 : Number(label.replace(/,/g, ''))
}

function solveProbability(item: Item): string {
  const [f, t] = readCounts(item)
  if (item.answer.kind !== 'choice') return fracText(simplify(fr(f, t)))
  const c = item.choices!.find(x => Math.abs(labelValue(x.label) - f / t) < 1e-12)
  if (!c) throw new Error(`${item.id}: no choice worth ${f}/${t}`)
  return c.id
}

const probVisual: ItemTemplate = {
  id: `${SKILL}.visual`, skillId: SKILL, format: 'visual',
  make: (rng, { choices }) => (rng.next() < 0.6 ? tableItem(rng, choices) : pieItem(rng, choices)),
  solve: solveProbability,
}

const probSymbolic: ItemTemplate = {
  id: `${SKILL}.symbolic`, skillId: SKILL, format: 'symbolic',
  make: (rng, { choices }) => symbolicItem(rng, choices),
  solve: solveProbability,
}

const probWord: ItemTemplate = {
  id: `${SKILL}.word`, skillId: SKILL, format: 'word',
  make: (rng, { choices }) => storyItem(rng, choices),
  solve: solveProbability,
}

export const PROBABILITY_TEMPLATES: ItemTemplate[] = [probVisual, probSymbolic, probWord]
