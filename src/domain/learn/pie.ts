import type { VisualSpec } from '../types'
import { show } from './amounts'
import { row } from './lines'
import { pctOfLesson } from './pctOf'
import type { FigureLesson, FigureStep, Span } from './types'

type Pie = Extract<VisualSpec, { kind: 'pieChart' }>

const fresh = (t: string): Span => ({ text: t, fresh: true })
const pctOf = (pie: Pie, label: string): number => {
  const s = pie.slices.find(x => x.label === label)
  if (!s) throw new Error(`no ${label} slice`)
  return s.percent
}
const lesson = (question: string, steps: FigureStep[]): FigureLesson => ({ board: 'figure', skillId: 'read-pie-chart', title: question, steps })
const listText = (xs: string[]): string => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`)

/** The largest share (`read-pie-chart`): each slice's percent read, then the biggest. */
export function pieLargestLesson(question: string, pie: Pie): FigureLesson {
  const top = [...pie.slices].sort((a, b) => b.percent - a.percent)
  if (top.length > 1 && top[0].percent === top[1].percent) throw new Error('two largest slices')
  return lesson(question, [
    { say: question, figure: pie },
    { say: 'Each slice is a percent of the whole. Compare the percents on the slices.' },
    { say: `The slices are ${listText(pie.slices.map(s => `${s.label} ${s.percent}%`))}.` },
    { say: `The biggest percent is ${top[0].percent}%, for ${top[0].label}. It is also the biggest slice.`, line: row(`${top[0].label}:`, fresh(`${top[0].percent}%`)), note: true },
    { say: `${top[0].label} had the largest share.` },
  ])
}

/**
 * One slice's amount: its percent of the total printed under the pie, worked as the percent lessons work it
 * (`pctOfLesson`: `'tens'` builds from 10%, `'decimal'` multiplies by the percent as a decimal).
 */
export function pieAmountLesson(question: string, pie: Pie, label: string, method: 'tens' | 'decimal'): FigureLesson {
  if (!pie.total) throw new Error('the pie has no total')
  const p = pctOf(pie, label), isMoney = pie.total.unit === '$', whole = pie.total.value * 100
  const work = pctOfLesson(p, whole, isMoney, method).steps
  const answer = show(Math.round(whole * p / 100), isMoney)
  return lesson(question, [
    { say: question, figure: pie },
    { say: `Find the ${label} slice: it is ${p}%. The total under the pie is ${show(whole, isMoney)}${isMoney ? '' : ` ${pie.total.unit}`}.` },
    ...work.slice(0, -1),
    { say: `The answer is ${answer}${isMoney ? '' : ` ${pie.total.unit}`}.` },
  ])
}

/** What percent two slices make together: read both, then add the percents. */
export function pieTogetherLesson(question: string, pie: Pie, a: string, b: string): FigureLesson {
  const pa = pctOf(pie, a), pb = pctOf(pie, b)
  return lesson(question, [
    { say: question, figure: pie },
    { say: `Find the two slices: ${a} is ${pa}% and ${b} is ${pb}%.`, line: row(`${a}: ${pa}%,`, `${b}: ${pb}%`), note: true },
    { say: `Together means add the percents: ${pa}% + ${pb}% = ${pa + pb}%.`, line: row(`${pa}%`, '+', `${pb}%`, '=', fresh(`${pa + pb}%`)), note: true },
    { say: `The answer is ${pa + pb}%.` },
  ])
}
