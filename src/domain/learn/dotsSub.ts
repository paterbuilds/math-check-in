import { count, rep } from './chart'
import type { ChartLesson, ChartStep, DotBlock } from './types'

const frame = (cells: DotBlock['cells'], caption?: string): DotBlock => ({ cols: 5, frame: true, cells, ...(caption ? { caption } : {}) })
const made = (a: number, b: number, steps: ChartStep[]): ChartLesson => ({ board: 'chart', skillId: 'sub-facts', title: `${a} − ${b}`, steps })
const ints = (...ns: number[]): boolean => ns.every(Number.isInteger)

/** Take away: draw the dots, cross some out from the end, count what is left. For 10 or fewer. */
export function takeAwayLesson(a: number, b: number): ChartLesson {
  if (!ints(a, b) || a < 2 || a > 10 || b < 1 || b >= a) throw new RangeError(`take away needs a number up to 10 and a smaller one, got ${a} − ${b}`)
  const d = a - b
  return made(a, b, [
    { say: `Find ${a} − ${b}. Draw ${a} dots in a ten frame.`, dots: { blocks: [frame(rep('dot', a))] } },
    { say: `Take away ${b}. Cross out ${count(b, 'dot')}, starting from the end.`, dots: { blocks: [frame([...rep('dot', d), ...rep('cross', b)])] } },
    { say: `Count the dots that are not crossed out: ${d}.`, dots: { blocks: [frame([...rep('dot', d), ...rep('cross', b)], `${d} left`)] }, note: `${a} − ${b} = ${d}` },
    { say: `${a} − ${b} is ${d}.` },
  ])
}

/** Back through ten: take the loose dots first to get down to 10, then the rest from the ten frame. For 11 to 18. */
export function throughTenLesson(a: number, b: number): ChartLesson {
  const loose = a - 10
  const more = b - loose
  if (!ints(a, b) || a < 11 || a > 18 || b > 9 || more < 1) throw new RangeError(`back through ten needs 11 to 18 take away more than its ones, got ${a} − ${b}`)
  const d = 10 - more
  const gone = frame(rep('cross', loose))
  return made(a, b, [
    { say: `Find ${a} − ${b}. Draw ${a} dots: a full ten frame and ${loose} more.`, dots: { blocks: [frame(rep('dot', 10)), frame(rep('dot', loose))] } },
    { say: `Take away ${b} in two parts. First take the ${loose === 1 ? 'loose dot' : `${loose} loose dots`}. That gets you down to 10.`, dots: { blocks: [frame(rep('dot', 10)), gone] } },
    { say: `${b} is ${loose} and ${more}, so ${more} more ${more === 1 ? 'has' : 'have'} to go. Cross ${more === 1 ? 'it' : 'them'} out in the ten frame.`, dots: { blocks: [frame([...rep('dot', d), ...rep('cross', more)]), gone] } },
    { say: `10 take away ${more} is ${d}. Count the dots that are left to check: ${d}.`, dots: { blocks: [frame([...rep('dot', d), ...rep('cross', more)], `${d} left`), gone] }, note: `${a} − ${loose} − ${more} = ${d}` },
    { say: `${a} − ${b} is ${d}. Go down to 10 first, then take the rest.` },
  ])
}

/** Think addition: turn a − b into "b plus what makes a", count up with rings, and read the answer off the rings. */
export function thinkAdditionLesson(a: number, b: number): ChartLesson {
  const d = a - b
  if (!ints(a, b) || b < 1 || b > 10 || d < 1 || d > 9) throw new RangeError(`think addition needs a difference from 1 to 9 and 10 or fewer taken away, got ${a} − ${b}`)
  const said = Array.from({ length: d }, (_v, i) => String(b + 1 + i))
  const start = frame(rep('dot', b))
  const rings = (caption?: string): DotBlock => ({ cols: d, cells: rep('ring', d), counts: said, ...(caption ? { caption } : {}) })
  return made(a, b, [
    { say: `Find ${a} − ${b}. Turn it into an addition question: ${b} plus what makes ${a}?`, dots: { blocks: [start] }, note: `${b} + ? = ${a}` },
    { say: `Start at ${b}. Add rings and count up until you reach ${a}: ${said.join(', ')}.`, dots: { blocks: [start, rings()] } },
    { say: `Count the rings you added: ${d}. So ${b} + ${d} = ${a}.`, dots: { blocks: [start, rings(count(d, 'ring'))] }, note: `${b} + ${d} = ${a}` },
    { say: `If ${b} + ${d} = ${a}, then ${a} − ${b} = ${d}. The two facts go together.`, note: `${a} − ${b} = ${d}` },
    { say: `${a} − ${b} is ${d}.` },
  ])
}
