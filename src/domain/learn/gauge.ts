import { formatNumber } from '../items/distractors'
import { gcd } from '../math'
import type { VisualSpec } from '../types'
import { frac, row } from './lines'
import type { FigureLesson, FigureStep } from './types'

type Gauge = Extract<VisualSpec, { kind: 'gauge' }>
const fmt = formatNumber
const count = (n: number): string => Array.from({ length: n }, (_, i) => i + 1).join(', ')

/** What a whole-number dial measures, and its question. */
const DIALS: Record<string, { question: string; what: string; unit: string }> = {
  Thermometer: { question: 'What temperature does the thermometer show, in degrees?', what: 'The thermometer', unit: 'degrees' },
  'Kitchen scale': { question: 'How many grams does the kitchen scale show?', what: 'The kitchen scale', unit: 'grams' },
}

/**
 * Reading a dial (`read-scale-gauge`). A numbered dial: the numbers on each side of the needle, what one space is
 * worth (the gap between them ÷ the spaces), then counting on from the lower number. A gas gauge: the whole tank cut
 * into equal spaces, the spaces from E counted as a fraction, then simplified.
 */
export function gaugeLesson(v: Gauge): FigureLesson {
  const steps: FigureStep[] = []
  if (v.unit === 'tank') {
    const parts = Math.round(1 / v.step), k = Math.round(v.value / v.step), g = gcd(k, parts)
    steps.push({ say: 'The gas gauge goes from E, for empty, to F, for full. What fraction of a tank of gas is left?', figure: v })
    steps.push({ say: `From E to F is one whole tank. Count all the spaces: there are ${parts}. So each space is 1/${parts} of a tank.`, line: row('One space', '=', frac(1, parts), 'tank'), note: true })
    steps.push({ say: `Count the spaces from E to the needle: ${count(k)}. That is ${k}/${parts} of a tank.`, line: row(`${k} ${k === 1 ? 'space' : 'spaces'}`, '=', frac(k, parts, g === 1 ? { fresh: true } : {}), 'tank'), note: true })
    if (g > 1) steps.push({ say: `Simplify: ${k} and ${parts} can both be divided by ${g}. ${k}/${parts} = ${k / g}/${parts / g}.`, line: row(frac(k, parts), '=', frac(k / g, parts / g, { fresh: true })), note: true })
    steps.push({ say: `There is ${k / g}/${parts / g} of a tank of gas left.` })
    return { board: 'figure', skillId: 'read-scale-gauge', title: 'What fraction of a tank of gas is left?', steps }
  }
  const dial = DIALS[v.label]
  if (!dial) throw new Error(`no lesson for a ${v.label}`)
  steps.push({ say: dial.question, figure: v })
  const lo = v.min + Math.floor((v.value - v.min) / v.labelEvery + 1e-9) * v.labelEvery
  if (Math.abs(v.value - lo) < 1e-9) {
    steps.push({ say: `The needle points right at the ${fmt(lo)}.`, line: [{ text: fmt(lo), fresh: true }], note: true })
  } else {
    const hi = lo + v.labelEvery, spaces = Math.round(v.labelEvery / v.step), k = Math.round((v.value - lo) / v.step)
    const stops = Array.from({ length: k }, (_, i) => fmt(lo + v.step * (i + 1)))
    steps.push({ say: `Find the numbers on each side of the needle. It is between ${fmt(lo)} and ${fmt(hi)}.`, line: row('between', fmt(lo), 'and', fmt(hi)), note: true })
    steps.push({ say: `Count the spaces from ${fmt(lo)} to ${fmt(hi)}: there are ${spaces}. So each space is ${fmt(v.labelEvery)} ÷ ${spaces} = ${fmt(v.step)} ${dial.unit}.`, line: row(fmt(v.labelEvery), '÷', String(spaces), '=', fmt(v.step)), note: true })
    steps.push({
      say: `Count on from ${fmt(lo)} by ${fmt(v.step)}s to the needle: ${stops.join(', ')}.`,
      line: [fmt(lo), ...stops].flatMap((t, i, all) => [...(i > 0 ? [{ text: ' ' }] : []), i === all.length - 1 ? { text: t, fresh: true } : { text: `${t},` }]), note: true,
    })
  }
  steps.push({ say: `${dial.what} shows ${fmt(v.value)} ${dial.unit}.` })
  return { board: 'figure', skillId: 'read-scale-gauge', title: dial.question, steps }
}
