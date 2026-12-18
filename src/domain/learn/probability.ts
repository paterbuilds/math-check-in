import type { VisualSpec } from '../types'
import { num } from './areaRect'
import { gcd } from './fracSimplify'
import { frac, row } from './lines'
import type { FigureLesson, FigureStep, Span } from './types'

type Table = Extract<VisualSpec, { kind: 'dataTable' }>

const side = (say: string, ...parts: (string | Span)[]): FigureStep => ({ say, line: row(...parts), note: true })
const lesson = (question: string, steps: FigureStep[]): FigureLesson => ({ board: 'figure', skillId: 'probability', title: question, steps })

/** The fraction in simplest form, as steps: written, then divided by the biggest common factor when it simplifies. */
function fractionSteps(want: number, total: number, last: boolean): { steps: FigureStep[]; top: number; bottom: number } {
  const g = gcd(want, total), top = want / g, bottom = total / g
  if (g === 1) return { steps: [side(`So the probability is ${want}/${total}. It does not simplify.`, 'P =', frac(want, total, { fresh: true }))], top, bottom }
  return {
    steps: [
      side(`So the probability is ${want}/${total}.`, 'P =', frac(want, total)),
      side(`Simplify: divide the top and the bottom by ${g}. ${want}/${total} = ${top}/${bottom}.`, frac(`${want} ÷ ${g}`, `${total} ÷ ${g}`), '=', last ? frac(top, bottom, { fresh: true }) : frac(top, bottom)),
    ],
    top, bottom,
  }
}

/**
 * Probability from a story (`probability`): the outcomes you want over all the outcomes, then simplest form.
 * `what` names the outcomes wanted, `all` names every outcome ("tickets Rosa bought", "tickets sold").
 */
export function probStoryLesson(question: string, want: number, total: number, what: string, all: string): FigureLesson {
  if (!(want > 0 && want < total)) throw new Error('want must be more than 0 and less than the total')
  const f = fractionSteps(want, total, true)
  return lesson(question, [
    { say: question },
    { say: 'Probability is the number of outcomes you want over the number of all the outcomes.', line: row('P =', frac('want', 'all')), note: true },
    side(`The outcomes you want: ${what}, ${want}. All the outcomes: ${all}, ${total}.`, `want: ${want},`, `all: ${total}`),
    ...f.steps,
    { say: `The probability is ${f.top}/${f.bottom}.` },
  ])
}

/** Probability from a table with no total: the row wanted over all the rows added up. Numbers are in the last column. */
export function probTableLesson(question: string, t: Table, rowName: string): FigureLesson {
  const n = (r: string[]): number => Number(r[r.length - 1].replace(/[^0-9.]/g, ''))
  const r = t.rows.find(x => x[0] === rowName)
  if (!r) throw new Error(`no ${rowName} row`)
  const want = n(r), counts = t.rows.map(n), total = counts.reduce((a, b) => a + b, 0)
  const f = fractionSteps(want, total, true)
  return lesson(question, [
    { say: question, figure: t },
    side(`The outcomes you want are in the ${rowName} row: ${num(want)}.`, `${rowName}:`, num(want)),
    side(`All the outcomes: the table has no total, so add every row. ${counts.map(num).join(' + ')} = ${num(total)}.`, ...counts.flatMap((c, i) => (i ? ['+', num(c)] : [num(c)])), '=', num(total)),
    ...f.steps,
    { say: `The probability is ${f.top}/${f.bottom}.` },
  ])
}

/** The same probability as a fraction, a decimal and a percent: simplest form, the top ÷ the bottom, then × 100. */
export function probFormsLesson(question: string, want: number, total: number): FigureLesson {
  const f = fractionSteps(want, total, false)
  const dec = f.top / f.bottom, d = num(dec), pct = num(dec * 100)
  if (Math.round(dec * 10000) !== dec * 10000) throw new Error('the decimal must end within 4 places')
  return lesson(question, [
    { say: question },
    ...f.steps,
    side(`To change it to a decimal, divide the top by the bottom: ${f.top} ÷ ${f.bottom} = ${d}.`, `${f.top}`, '÷', `${f.bottom}`, '=', d),
    side(`To change the decimal to a percent, multiply by 100: ${d} × 100 = ${pct}%.`, d, '×', '100', '=', { text: `${pct}%`, fresh: true }),
    { say: `The probability is ${f.top}/${f.bottom}, which is ${d} or ${pct}%.` },
  ])
}
