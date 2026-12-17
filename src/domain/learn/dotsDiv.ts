import { rep } from './chart'
import { array, fact } from './dotsMul'
import type { ChartLesson, ChartStep, DotBlock } from './types'

const divides = (total: number, by: number): number => {
  const q = total / by
  if (!fact(by, q)) throw new RangeError(`${total} ÷ ${by} is not a division fact`)
  return q
}

/** Think multiplication: lay rows of the divisor, counting by it, until the total is reached; the number of rows is the answer. */
export function rowsDivisionLesson(total: number, size: number): ChartLesson {
  const q = divides(total, size)
  const steps: ChartStep[] = [
    { say: `Find ${total} ÷ ${size}. Ask it as a multiplication question: how many rows of ${size} make ${total}?`, note: `? × ${size} = ${total}` },
    { say: `Lay down a row of ${size} and write the total so far: ${size}.`, dots: { blocks: [array(1, size, true)] } },
  ]
  for (let k = 2; k <= q; k++) steps.push({ say: `Row ${k}. ${size * (k - 1)} and ${size} more is ${size * k}.${k === q ? ` That is ${total}, so stop.` : ''}`, dots: { blocks: [array(k, size, true)] } })
  steps.push({ say: `Count the rows: ${q}. ${q} rows of ${size} make ${total}, so ${total} ÷ ${size} = ${q}.`, note: `${q} × ${size} = ${total}, so ${total} ÷ ${size} = ${q}` })
  steps.push({ say: `${total} ÷ ${size} is ${q}. To divide, think of the multiplication fact that fits.` })
  return { board: 'chart', skillId: 'div-facts', title: `${total} ÷ ${size}`, steps }
}

/** Sharing: deal the dots out one to each group, round after round, until none are left; one group's dots are the answer. */
export function shareLesson(total: number, groups: number): ChartLesson {
  const q = divides(total, groups)
  if (groups > 6) throw new RangeError('sharing is drawn for 6 groups at most')
  const dealt = (k: number): DotBlock[] => Array.from({ length: groups }, (_v, g) => ({ cols: 1, outline: true as const, cells: rep('dot', k), caption: `group ${g + 1}` }))
  const steps: ChartStep[] = [{ say: `Find ${total} ÷ ${groups}. Share ${total} dots between ${groups} groups, so that every group gets the same number.`, dots: { blocks: dealt(0) } }]
  for (let k = 1; k <= q; k++) {
    const used = `${k === 1 ? `Give each group 1 dot. That uses ${groups} dots` : `Give each group 1 more. ${groups * k} dots are used`}`
    steps.push({ say: k === q ? `Give each group 1 more. All ${total} dots are used.` : `${used}, so ${total - groups * k} are left${k === 1 ? ' to share' : ''}.`, dots: { blocks: dealt(k) } })
  }
  steps.push({ say: `Count the dots in one group: ${q}. Every group has the same.`, note: `${total} ÷ ${groups} = ${q}` })
  steps.push({ say: `${total} ÷ ${groups} is ${q}.` })
  return { board: 'chart', skillId: 'div-facts', title: `${total} ÷ ${groups}`, steps }
}
