import { rep } from './chart'
import type { ChartLesson, ChartStep, DotBlock } from './types'

export const fact = (...ns: number[]): boolean => ns.every(n => Number.isInteger(n) && n >= 2 && n <= 9)
const skip = (size: number, rows: number): string[] => Array.from({ length: rows }, (_v, i) => String(size * (i + 1)))
export const array = (rows: number, size: number, numbered = false): DotBlock => ({ cols: size, cells: rep('dot', rows * size), rowEnds: skip(size, rows), ...(numbered ? { rowNumbers: true as const } : {}) })

/** An array: r rows of c dots laid down one row at a time, with the count so far written at the end of each row. */
export function arrayLesson(r: number, c: number): ChartLesson {
  if (!fact(r, c)) throw new RangeError(`an array needs two numbers from 2 to 9, got ${r} × ${c}`)
  const steps: ChartStep[] = [
    { say: `Find ${r} × ${c}. Think of it as ${r} rows with ${c} dots in each row.` },
    { say: `Draw the first row: ${c} dots. Write ${c} at the end of the row.`, dots: { blocks: [array(1, c)] } },
  ]
  for (let k = 2; k <= r; k++) steps.push({ say: `Add row ${k}. ${c * (k - 1)} and ${c} more is ${c * k}.`, dots: { blocks: [array(k, c)] } })
  steps.push({ say: `That is all ${r} rows. The last number is the total: ${r * c}.`, note: `${r} × ${c} = ${r * c}` })
  steps.push({ say: `${r} × ${c} is ${r * c}. Counting by ${c}s gets you there: ${skip(c, r).join(', ')}.` })
  return { board: 'chart', skillId: 'mul-facts', title: `${r} × ${c}`, steps }
}

/** Equal groups: r groups filled one at a time with c dots, the count so far written under each. For 5 groups at most. */
export function equalGroupsLesson(r: number, c: number): ChartLesson {
  if (!fact(r, c) || r > 5) throw new RangeError(`equal groups needs 2 to 5 groups of 2 to 9, got ${r} × ${c}`)
  const groups = (k: number): DotBlock[] => Array.from({ length: r }, (_v, g) => ({ cols: 2, outline: true as const, cells: rep('dot', g < k ? c : 0), ...(g < k ? { caption: String(c * (g + 1)) } : {}) }))
  const steps: ChartStep[] = [
    { say: `Find ${r} × ${c}. Think of it as ${r} groups with ${c} dots in each group.`, dots: { blocks: groups(0) } },
    { say: `Fill the first group with ${c} dots. Write ${c} under it.`, dots: { blocks: groups(1) } },
  ]
  for (let k = 2; k <= r; k++) steps.push({ say: `Fill group ${k}. ${c * (k - 1)} and ${c} more is ${c * k}.`, dots: { blocks: groups(k) } })
  steps.push({ say: `That is all ${r} groups. The last number is the total: ${r * c}.`, note: `${r} × ${c} = ${r * c}` })
  steps.push({ say: `${r} × ${c} is ${r * c}. Counting by ${c}s gets you there: ${skip(c, r).join(', ')}.` })
  return { board: 'chart', skillId: 'mul-facts', title: `${r} × ${c}`, steps }
}

/** Break apart: split every row of c into 5 and the rest, work out the two easier facts, then add them. For c from 6 to 9. */
export function breakApartLesson(r: number, c: number): ChartLesson {
  if (!fact(r, c) || c < 6) throw new RangeError(`break apart needs rows of 6 to 9, got ${r} × ${c}`)
  const rest = c - 5
  const whole: DotBlock = { cols: c, cells: rep('dot', r * c) }
  const split: DotBlock = { cols: c, split: 5, cells: Array.from({ length: r }, () => [...rep('dot', 5), ...rep('ring', rest)]).flat() }
  const steps: ChartStep[] = [
    { say: `Find ${r} × ${c}. Think of it as ${r} rows with ${c} dots in each row.`, dots: { blocks: [whole] } },
    { say: `${c} is a hard number to count by. Split every row into 5 and ${rest}.`, dots: { blocks: [split] } },
    { say: `The left part is ${r} rows of 5. Count by 5s: ${r} × 5 = ${r * 5}.`, note: `${r} × 5 = ${r * 5}` },
    { say: `The right part is ${r} rows of ${rest}. ${r} × ${rest} = ${r * rest}.`, note: `${r} × 5 = ${r * 5} and ${r} × ${rest} = ${r * rest}` },
    { say: `Add the two parts. ${r * 5} + ${r * rest} = ${r * c}.`, note: `${r * 5} + ${r * rest} = ${r * c}` },
    { say: `${r} × ${c} is ${r * c}. Break a hard fact into two easier ones, then add.` },
  ]
  return { board: 'chart', skillId: 'mul-facts', title: `${r} × ${c}`, steps }
}
