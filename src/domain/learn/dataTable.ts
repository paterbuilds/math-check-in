import type { VisualSpec } from '../types'
import { num } from './areaRect'
import { row } from './lines'
import type { FigureLesson, FigureStep } from './types'

type Table = Extract<VisualSpec, { kind: 'dataTable' }>

/** The cell where a row meets a column, as the table writes it. */
export function cellOf(t: Table, r: string, c: string): string {
  const ri = t.rows.findIndex(x => x[0] === r), ci = t.columns.indexOf(c)
  if (ri < 0 || ci < 1) throw new Error(`no cell ${r}, ${c}`)
  return t.rows[ri][ci]
}
/** A cell's number: "$1,200" is 1200. */
export const cellValue = (cell: string): number => Number(cell.replace(/[^0-9.]/g, ''))
const write = (n: number, asMoney: boolean): string => `${asMoney ? '$' : ''}${num(n)}`
const sentence = (s: string): string => `The answer is ${s}.`

/** One cell of a table (`read-table`): the row first (down the first column), then the column (across the top), then where they meet. */
export function tableCellLesson(question: string, t: Table, r: string, c: string): FigureLesson {
  const cell = cellOf(t, r, c)
  const steps: FigureStep[] = [
    { say: question, figure: t },
    { say: `Find the row first. Go down the first column to the ${r} row.`, line: row('Row:', r), note: true },
    { say: `Then find the column. Go across the top to the ${c} column.`, line: row('Column:', c), note: true },
    { say: `Where the ${r} row meets the ${c} column, the table shows ${cell}.`, line: [...row(`${r},`, `${c}:`), { text: ' ' }, { text: cell, fresh: true }], note: true },
    { say: sentence(cell) },
  ]
  return { board: 'figure', skillId: 'read-table', title: question, steps }
}

/** Two cells, each found by its row and column, then taken away ("how many more") or added ("together"). */
export function tableTwoLesson(question: string, t: Table, a: [string, string], b: [string, string], op: '+' | '−'): FigureLesson {
  const ca = cellOf(t, ...a), cb = cellOf(t, ...b)
  const m = ca.startsWith('$'), x = cellValue(ca), y = cellValue(cb), z = op === '+' ? x + y : x - y
  if (z < 0) throw new Error('the larger number goes first')
  const steps: FigureStep[] = [
    { say: question, figure: t },
    { say: 'Find each number the same way: its row, then its column.' },
    { say: `The ${a[0]} row meets the ${a[1]} column at ${ca}.`, line: row(`${a[0]},`, `${a[1]}:`, ca), note: true },
    { say: `The ${b[0]} row meets the ${b[1]} column at ${cb}.`, line: row(`${b[0]},`, `${b[1]}:`, cb), note: true },
    {
      say: `${op === '+' ? 'Together means add' : 'How many more means take away'}: ${ca} ${op} ${cb} = ${write(z, m)}.`,
      line: [...row(ca, op, cb, '='), { text: ' ' }, { text: write(z, m), fresh: true }], note: true,
    },
    { say: sentence(write(z, m)) },
  ]
  return { board: 'figure', skillId: 'read-table', title: question, steps }
}
