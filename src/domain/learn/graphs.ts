import type { VisualSpec } from '../types'
import { num } from './areaRect'
import { row } from './lines'
import type { FigureLesson, FigureStep, Span } from './types'

type Bar = Extract<VisualSpec, { kind: 'barGraph' }>
type LineG = Extract<VisualSpec, { kind: 'lineGraph' }>
type Graph = Bar | LineG

const fresh = (t: string): Span => ({ text: t, fresh: true })
const sideLine = (...parts: (string | Span)[]): Pick<FigureStep, 'line' | 'note'> => ({ line: row(...parts), note: true })
const skillOf = (g: Graph): string => (g.kind === 'barGraph' ? 'read-bar-graph' : 'read-line-graph')
const minOf = (g: Graph): number => (g.kind === 'barGraph' ? 0 : g.min)
const valueOf = (g: Graph, cat: string): number => {
  const i = g.categories.indexOf(cat)
  if (i < 0) throw new Error(`no ${cat} on the graph`)
  return g.kind === 'barGraph' ? g.values[i] : g.series[0].values[i]
}
const lesson = (g: Graph, question: string, steps: FigureStep[]): FigureLesson => ({ board: 'figure', skillId: skillOf(g), title: question, steps })

/** Where to look for a category: the top of its bar, or the point above it on the line. */
function findStep(g: Graph, cat: string): FigureStep {
  if (g.kind === 'lineGraph') return { say: `Find ${cat} along the bottom, then go up to the point on the line above it.` }
  return g.horizontal
    ? { say: `Find the ${cat} bar on the left. Look at where the bar ends.` }
    : { say: `Find the ${cat} bar along the bottom. Look at where its top ends.` }
}

/**
 * Reading one value against the gridlines: on a gridline it is read straight off the scale; halfway between two it is
 * the number halfway between them. Values elsewhere are refused (the questions use neither).
 */
function readSteps(g: Graph, cat: string, freshAnswer: boolean): FigureStep[] {
  const v = valueOf(g, cat), min = minOf(g), k = (v - min) / g.step
  const what = g.kind === 'lineGraph' ? 'point' : g.horizontal ? 'end of the bar' : 'top of the bar'
  const scale = g.kind === 'barGraph' && g.horizontal ? 'the scale along the bottom' : 'the scale on the left'
  const answer = (t: string): string | Span => (freshAnswer ? fresh(t) : t)
  if (Number.isInteger(k)) return [{ say: `Read across to ${scale}: the ${what} is on the ${num(v)} line.`, ...sideLine(`${cat}:`, answer(num(v))) }]
  if (!Number.isInteger(2 * k)) throw new Error(`${v} is not on a gridline or halfway`)
  const lo = min + Math.floor(k) * g.step, hi = lo + g.step
  return [
    { say: `The scale counts by ${num(g.step)}s. The ${what} is between the ${num(lo)} line and the ${num(hi)} line.`, ...sideLine('between', num(lo), 'and', num(hi)) },
    { say: `It is halfway between them. Halfway between ${num(lo)} and ${num(hi)} is ${num(v)}.`, ...sideLine(`${cat}:`, answer(num(v))) },
  ]
}

/** One value off a bar graph or a line graph (`read-bar-graph`, `read-line-graph`). */
export function graphReadLesson(question: string, g: Graph, cat: string): FigureLesson {
  return lesson(g, question, [{ say: question, figure: g }, findStep(g, cat), ...readSteps(g, cat, true), { say: `The answer is ${num(valueOf(g, cat))}.` }])
}

/** The jumps counting up from lo to hi: to the next gridline, by whole gridlines, then what is left. */
export function countUpJumps(lo: number, hi: number, min: number, step: number): number[] {
  const jumps: number[] = []
  let at = lo
  const next = min + Math.ceil((at - min) / step - 1e-9) * step
  if (next > at && next <= hi) { jumps.push(next - at); at = next }
  while (at + step <= hi + 1e-9) { jumps.push(step); at += step }
  if (hi - at > 1e-9) jumps.push(hi - at)
  return jumps
}

/**
 * How many more, or how far up or down, between two categories. `'subtract'`: read both, then the larger − the
 * smaller. `'count'`: count up the gridlines from the smaller to the larger and add the jumps.
 */
export function graphDiffLesson(question: string, g: Graph, a: string, b: string, method: 'subtract' | 'count'): FigureLesson {
  const va = valueOf(g, a), vb = valueOf(g, b)
  const [hiCat, loCat] = va >= vb ? [a, b] : [b, a]
  const hi = Math.max(va, vb), lo = Math.min(va, vb), d = hi - lo
  const steps: FigureStep[] = [{ say: question, figure: g }]
  for (const c of [a, b]) steps.push(findStep(g, c), ...readSteps(g, c, false))
  if (method === 'subtract') {
    const how = g.kind === 'lineGraph' ? 'The change is the larger value minus the smaller' : 'How many more means take away'
    steps.push({ say: `${how}: ${num(hi)} − ${num(lo)} = ${num(d)}.`, ...sideLine(num(hi), '−', num(lo), '=', fresh(num(d))) })
  } else {
    if (d === 0) throw new Error('nothing to count')
    const jumps = countUpJumps(lo, hi, minOf(g), g.step)
    steps.push({ say: `Count up the gridlines from ${loCat}, ${num(lo)}, to ${hiCat}, ${num(hi)}: ${jumps.map(num).join(', then ')}.`, ...sideLine(...jumps.flatMap((j, i) => (i ? ['+', num(j)] : [num(j)]))) })
    steps.push({ say: `Add the jumps: ${jumps.map(num).join(' + ')} = ${num(d)}.`, ...sideLine('=', fresh(num(d))) })
  }
  steps.push({ say: `The answer is ${num(d)}.` })
  return lesson(g, question, steps)
}

/** The biggest rise or drop from one point to the next on a line graph: each step's change, then the biggest. */
export function biggestChangeLesson(question: string, g: LineG, dir: 'rise' | 'drop'): FigureLesson {
  const v = g.series[0].values, c = g.categories
  const steps: FigureStep[] = [
    { say: question, figure: g },
    { say: `Go along the line one point at a time. For each step, see if it goes ${dir === 'drop' ? 'down' : 'up'}, and by how much.` },
  ]
  let best = 0, at = -1
  for (let i = 0; i + 1 < v.length; i++) {
    const ch = v[i + 1] - v[i], good = dir === 'drop' ? ch < 0 : ch > 0
    const span = `${c[i]} to ${c[i + 1]}:`
    if (!good) steps.push({ say: `${c[i]} to ${c[i + 1]}: ${num(v[i])} to ${num(v[i + 1])} goes ${ch === 0 ? 'nowhere' : ch > 0 ? 'up' : 'down'}, so it is not a ${dir}.`, ...sideLine(span, ch === 0 ? 'same' : ch > 0 ? 'up' : 'down') })
    else {
      steps.push({ say: `${c[i]} to ${c[i + 1]}: ${num(v[i])} to ${num(v[i + 1])} goes ${dir === 'drop' ? 'down' : 'up'} ${num(Math.abs(ch))}.`, ...sideLine(span, dir === 'drop' ? 'down' : 'up', num(Math.abs(ch))) })
      if (Math.abs(ch) > best) { best = Math.abs(ch); at = i }
    }
  }
  if (at < 0) throw new Error(`no ${dir}`)
  steps.push({ say: `The biggest ${dir} is ${num(best)}, from ${c[at]} to ${c[at + 1]}.`, ...sideLine(`Biggest ${dir}:`, fresh(num(best))) })
  steps.push({ say: `The answer is ${num(best)}.` })
  return lesson(g, question, steps)
}
