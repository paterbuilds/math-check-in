import { count, rep } from './chart'
import type { ChartLesson, ChartStep, DotBlock } from './types'

const whole = (...ns: number[]): boolean => ns.every(n => Number.isInteger(n) && n >= 1 && n <= 9)
const open = (a: number, b: number, big: number, rest: string): string => `Find ${a} + ${b}. ${a < b ? `Start with the bigger number, ${big}. ` : ''}${rest}`

/** Make ten: the bigger number in a ten frame, enough of the other moved over to fill it, then 10 and what is left. */
export function makeTenLesson(a: number, b: number): ChartLesson {
  const [big, small] = [Math.max(a, b), Math.min(a, b)]
  if (!whole(a, b) || a + b < 11) throw new RangeError(`make ten needs two numbers from 1 to 9 that add to 11 or more, got ${a} + ${b}`)
  const need = 10 - big
  const left = small - need
  const frame = (cells: DotBlock['cells'], caption?: string): DotBlock => ({ cols: 5, frame: true, cells, ...(caption ? { caption } : {}) })
  const moved = (cap: boolean) => ({ blocks: [frame([...rep('dot', big), ...rep('ring', need)], '10'), frame([...rep('gap', need), ...rep('ring', left)], cap ? String(left) : undefined)], arrow: { from: 1, to: 0, label: String(need) } })
  const steps: ChartStep[] = [
    { say: open(a, b, big, `Draw ${count(big, 'dot')} in a ten frame, a box with 10 places. Draw ${count(small, 'ring')} beside it.`), dots: { blocks: [frame(rep('dot', big)), frame(rep('ring', small))] } },
    { say: `The ten frame has ${count(need, 'empty place')}. ${big} needs ${need} more to make 10.` },
    { say: `Move ${count(need, 'ring')} over to fill the frame. Now it holds 10.`, dots: moved(false) },
    { say: `The ${small} rings gave ${need} away, so ${left} ${left === 1 ? 'is' : 'are'} left.`, dots: moved(true) },
    { say: `10 and ${left} more is ${a + b}.`, note: `${a} + ${b} = 10 + ${left} = ${a + b}` },
    { say: `${a} + ${b} is ${a + b}. Make a ten first, then add what is left.` },
  ]
  return { board: 'chart', skillId: 'add-facts', title: `${a} + ${b}`, steps }
}

/** Count on: start at the bigger number and say one number for each ring. For adding 1 to 4. */
export function countOnLesson(a: number, b: number): ChartLesson {
  const [big, small] = [Math.max(a, b), Math.min(a, b)]
  if (!whole(a, b) || small > 4) throw new RangeError(`count on needs two numbers from 1 to 9, one of them 4 or less, got ${a} + ${b}`)
  const said = Array.from({ length: small }, (_v, i) => String(big + 1 + i))
  const blocks = (caption: boolean, counts: boolean): DotBlock[] => [
    { cols: big, cells: rep('dot', big), ...(caption ? { caption: String(big) } : {}) },
    { cols: small, cells: rep('ring', small), ...(counts ? { counts: said } : {}) },
  ]
  const steps: ChartStep[] = [
    { say: open(a, b, big, `Draw ${count(big, 'dot')} and ${count(small, 'ring')}.`), dots: { blocks: blocks(false, false) } },
    { say: `Do not count the dots again. You already know there are ${big}, so start at ${big}.`, dots: { blocks: blocks(true, false) } },
    { say: small === 1 ? `Count on one number for the ring: ${said[0]}.` : `Count on, one number for each ring: ${said.join(', ')}.`, dots: { blocks: blocks(true, true) } },
    { say: `The last number you said is the answer: ${a + b}.`, note: `${a} + ${b} = ${a + b}` },
    { say: `${a} + ${b} is ${a + b}.` },
  ]
  return { board: 'chart', skillId: 'add-facts', title: `${a} + ${b}`, steps }
}
