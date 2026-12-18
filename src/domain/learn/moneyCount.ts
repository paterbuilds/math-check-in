import { moneyText } from '../items/money'
import { row } from './lines'
import type { FigureLesson, FigureStep, Span } from './types'

const NAME: Record<number, [string, string]> = {
  2000: ['twenty-dollar bill', 'twenty-dollar bills'], 1000: ['ten-dollar bill', 'ten-dollar bills'], 500: ['five-dollar bill', 'five-dollar bills'],
  100: ['one-dollar bill', 'one-dollar bills'], 25: ['quarter', 'quarters'], 10: ['dime', 'dimes'], 5: ['nickel', 'nickels'], 1: ['penny', 'pennies'],
}
const named = (v: number, k: number): string => `${k} ${NAME[v][k === 1 ? 0 : 1]}`
/** "25 cents each" for several coins, "10 cents" for one; bills say nothing more. */
const each = (v: number, k: number): string => (v >= 100 ? '' : `, ${v} ${v === 1 ? 'cent' : 'cents'}${k > 1 ? ' each' : ''}`)
const side = (say: string, line: Span[]): FigureStep => ({ say, line, note: true })

/** The bills and coins (cents), biggest value first, as [value, how many]. */
function groups(bills: number[], coins: number[]): [number, number][] {
  const all = [...bills, ...coins]
  return [...new Set(all)].sort((a, b) => b - a).map(v => [v, all.filter(x => x === v).length])
}

/** "3 five-dollar bills, 6 quarters and 4 dimes". */
const list = (gs: [number, number][]): string => {
  const names = gs.map(([v, k]) => named(v, k))
  return names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
}

/**
 * Counting money (`money-count`). count: from the biggest bill to the smallest coin, saying each running total.
 * group: the same bills and coins together, each group multiplied out, then the groups added. words: the question
 * names the money in words instead of showing it; the lesson still draws it.
 */
export function moneyCountLesson(bills: number[], coins: number[], method: 'count' | 'group', words = false): FigureLesson {
  const gs = groups(bills, coins)
  const total = gs.reduce((s, [v, k]) => s + v * k, 0)
  const question = words ? `How much money is ${list(gs)}?` : 'How much money is shown?'
  const how = method === 'count' ? 'Count from the biggest bill to the smallest coin.' : 'Group the same bills and coins. Find what each group is worth, then add.'
  const work: FigureStep[] = []
  if (method === 'count') {
    let sum = 0
    gs.forEach(([v, k], i) => {
      const counts = Array.from({ length: k }, (_, j) => moneyText(sum + v * (j + 1)))
      if (i === 0) work.push(side(`Start with the biggest: ${named(v, k)}${each(v, k)}. ${k === 1 ? `That is ${counts[0]}.` : `Count them: ${counts.join(', ')}.`}`, row(moneyText(v * k))))
      else work.push(side(`Count on ${named(v, k)}${each(v, k)}: ${counts.join(', ')}.`, row(moneyText(sum), '+', moneyText(v * k), '=', moneyText(sum + v * k))))
      sum += v * k
    })
  } else {
    for (const [v, k] of gs) {
      work.push(side(v >= 100
        ? `${named(v, k)}: ${k} × ${moneyText(v)} = ${moneyText(v * k)}.`
        : `${named(v, k)}${each(v, k)}: ${k} × ${v} = ${v * k} ${v * k === 1 ? 'cent' : 'cents'}, which is ${moneyText(v * k)}.`, row(`${k}`, '×', moneyText(v), '=', moneyText(v * k))))
    }
    if (gs.length > 1) work.push(side(`Add the groups: ${gs.map(([v, k]) => moneyText(v * k)).join(' + ')} = ${moneyText(total)}.`, row(moneyText(total))))
  }
  const last = work[work.length - 1]
  work[work.length - 1] = { ...last, line: last.line!.map((p, i, a) => (i === a.length - 1 ? { ...p, fresh: true } : p)) }
  return {
    board: 'figure', skillId: 'money-count', title: question,
    steps: [{ say: `${question} ${how}`, figure: { kind: 'money', bills, coins } }, ...work, { say: `There is ${moneyText(total)} in all.` }],
  }
}
