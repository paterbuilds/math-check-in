import { num } from './numberline'
import type { NumberLineLesson, NumberLineStep } from './types'

interface Units {
  /** A value in whole units (ones, or cents) as it is written. */
  show: (u: number) => string
  /** Where that value sits on the line. */
  at: (u: number) => number
  /** The round numbers to stop at on the way up, smallest first: its size in units and its name. */
  rounds: [number, string][]
}

/**
 * Subtracting by counting up (Michael, 2026-12-17: a second method beside borrowing), on an open number line: from
 * the bottom number jump to the next ten, the next hundred and so on while that does not pass the top number, then
 * one jump to the top number. The jumps added together are the answer.
 */
function countUp(a: number, b: number, u: Units, skillId: string, open: string, close: string): NumberLineLesson {
  const jumps: { from: number; to: number; name?: string }[] = []
  let cur = b
  for (const [size, name] of u.rounds) {
    const next = Math.ceil(cur / size) * size
    if (next > a) break
    if (next > cur) jumps.push({ from: cur, to: next, name })
    cur = next
  }
  if (cur < a) jumps.push({ from: cur, to: a })
  if (!Number.isInteger(a) || !Number.isInteger(b) || b <= 0 || jumps.length < 2) throw new Error('counting up needs a top number at least two jumps above the bottom one')
  const size = (j: { from: number; to: number }): string => u.show(j.to - j.from)
  const sum = jumps.map(size).join(' + ')
  const title = `${u.show(a)} − ${u.show(b)}`
  const steps: NumberLineStep[] = [
    { say: open, points: [{ at: u.at(b), label: u.show(b) }, { at: u.at(a), label: u.show(a) }], note: title },
    ...jumps.map((j, i): NumberLineStep => ({
      say: `${i === 0 ? 'Jump' : 'Now jump'} from ${u.show(j.from)} to ${j.name ? `the next ${j.name}, ` : ''}${u.show(j.to)}. That is ${size(j)}.`,
      hops: [{ from: u.at(j.from), to: u.at(j.to), label: `+${size(j)}` }],
      ...(j.to === a ? {} : { points: [{ at: u.at(j.to), label: u.show(j.to) }] }),
    })),
    { say: `Add the jumps. ${sum} is ${u.show(a - b)}.`, note: `${sum} = ${u.show(a - b)}` },
    { say: `${title} is ${u.show(a - b)}.${close}` },
  ]
  return { board: 'numberline', skillId, title, min: u.at(b), max: u.at(a), tick: u.at(a) - u.at(b), labelEvery: 1, open: true, steps }
}

const WHOLE: Units = { show: u => num(u), at: u => u, rounds: [[10, 'ten'], [100, 'hundred'], [1000, 'thousand']] }
const MONEY: Units = { show: u => `$${num(u / 100, 2)}`, at: u => u / 100, rounds: [[10, '10 cents'], [100, 'dollar']] }

/** a − b for whole numbers, by counting up from b to a. */
export function countUpLesson(a: number, b: number, skillId: string): NumberLineLesson {
  return countUp(a, b, WHOLE, skillId, `Find ${num(a)} − ${num(b)} by counting up. Put ${num(b)} and ${num(a)} on a line. The distance from ${num(b)} up to ${num(a)} is the answer.`, '')
}

/** Making change the way a cashier does: count up from the price to the money paid. Amounts as written: "10.00". */
export function changeCountUpLesson(paid: string, price: string): NumberLineLesson {
  if (![paid, price].every(s => /^\d+\.\d\d$/.test(s))) throw new Error('needs amounts written with two decimal places')
  const [a, b] = [paid, price].map(s => Math.round(Number(s) * 100))
  const [pa, pr] = [MONEY.show(a), MONEY.show(b)]
  return countUp(a, b, MONEY, 'money-change', `The price is ${pr} and you pay ${pa}. Count up from ${pr} to ${pa}. The distance between them is the change.`, ' That is the change.')
}
