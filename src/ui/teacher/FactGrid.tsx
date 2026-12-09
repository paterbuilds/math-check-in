import { factGrid } from '../../domain/profile/facts'
import type { FactState } from '../../domain/profile/facts'
import type { Op, Response } from '../../domain/types'

interface Props { title: string; op: Op; responses: Response[]; multiplier: number }

const N = Array.from({ length: 12 }, (_, i) => i + 1)

/** Cell (row, col) → fact key as items/facts.ts writes it. Subtraction and division rows are the answer: (r + c) − c, (r × c) ÷ c. */
export function factKeyAt(op: Op, row: number, col: number): string {
  switch (op) {
    case '+': return `${row}+${col}`
    case '×': return `${row}×${col}`
    case '-': return `${row + col}-${col}`
    case '÷': return `${row * col}÷${col}`
  }
}

const MARK: Record<FactState, string> = { fluent: 'F', slow: 'S', notYet: 'N', untested: '' }
const NAME: Record<FactState, string> = { fluent: 'fluent', slow: 'correct but slow', notYet: 'not yet', untested: 'not tested' }

/** The 12×12 fact grid (spec §7.2): fluent, correct but slow, not yet, untested. Teacher only. */
export function FactGrid({ title, op, responses, multiplier }: Props) {
  const grid = factGrid(responses, op, multiplier)
  const axis = op === '-' || op === '÷' ? 'Rows: the answer. Columns: the number ' + (op === '-' ? 'taken away.' : 'divided by.') : 'Rows: the first number. Columns: the second.'
  return (
    <div class="fact-grid-wrap">
      <table class="fact-grid" aria-label={title}>
        <caption>{axis}</caption>
        <thead>
          <tr><th scope="col"><span class="sr-only">Row</span></th>{N.map(c => <th key={c} scope="col">{c}</th>)}</tr>
        </thead>
        <tbody>
          {N.map(r => (
            <tr key={r}>
              <th scope="row">{r}</th>
              {N.map(c => {
                const k = factKeyAt(op, r, c)
                const state: FactState = grid[k] ?? 'untested'
                return <td key={c} class={`fact fact-${state}`} data-fact={k} data-state={state} title={`${k}: ${NAME[state]}`}>{MARK[state]}</td>
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p class="legend">
        {(['fluent', 'slow', 'notYet', 'untested'] as FactState[]).map(s => (
          <span key={s}><span class={`swatch fact-${s}`}>{MARK[s]}</span> {NAME[s]}</span>
        ))}
      </p>
    </div>
  )
}
