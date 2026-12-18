import { money, show } from './amounts'
import { row } from './lines'
import type { LinesLesson } from './types'

const SKILL = 'unit-rate'

interface RateKind {
  money: boolean
  title: (total: string, n: number) => string
  intro: (total: string, n: number) => string
  /** What the rate is and how to find it, after "The ... is". */
  how: string
  answer: (rate: string) => string
}

const KINDS = {
  beef: {
    money: true, title: (t, n) => `${t} for ${n} pounds`, intro: (t, n) => `Ground beef costs ${t} for ${n} pounds.`,
    how: 'The price per pound is the cost of 1 pound, so divide the cost by the number of pounds.', answer: r => `Ground beef costs ${r} per pound.`,
  },
  pay: {
    money: true, title: (t, n) => `${t} for ${n} hours`, intro: (t, n) => `You earn ${t} for ${n} hours of work.`,
    how: 'The pay per hour is what you earn for 1 hour, so divide the pay by the number of hours.', answer: r => `You earn ${r} per hour.`,
  },
  miles: {
    money: false, title: (t, n) => `${t} miles on ${n} gallons`, intro: (t, n) => `A car goes ${t} miles on ${n} gallons of gas.`,
    how: 'Miles per gallon is how far it goes on 1 gallon, so divide the miles by the gallons.', answer: r => `The car goes ${r} miles per gallon.`,
  },
} satisfies Record<string, RateKind>

/** A rate for 1 unit: divide the total (in hundredths) by the number of units, then check by multiplying back. */
export function unitRateLesson(total: number, n: number, kind: keyof typeof KINDS): LinesLesson {
  if (!Number.isInteger(n) || n < 2 || !Number.isInteger(total) || total < 1 || total % n !== 0) throw new Error('the rate must come out in whole cents or hundredths')
  const k: RateKind = KINDS[kind]
  const [t, r] = [show(total, k.money), show(total / n, k.money)]
  return {
    board: 'lines', skillId: SKILL, title: k.title(t, n),
    steps: [
      { say: `${k.intro(t, n)} ${k.how}`, line: row(t, '÷', String(n)) },
      { say: `${t} ÷ ${n} = ${r}.`, line: [{ text: r, fresh: true }] },
      { say: `Check: ${n} × ${r} = ${t}.`, line: row(String(n), '×', r, '=', t), note: true },
      { say: k.answer(r) },
    ],
  }
}

/** Which of two sizes costs less per unit: each price (in cents) divided by its size, then the two compared. */
export function betterBuyLesson(item: string, unit: string, a: [number, number], b: [number, number]): LinesLesson {
  const each = [a, b].map(([size, cents]) => {
    if (cents % size !== 0) throw new Error('each price per unit must come out in whole cents')
    return cents / size
  })
  if (each[0] === each[1]) throw new Error('the two prices per unit must differ')
  const win = each[0] < each[1] ? 0 : 1
  const [lo, hi] = [money(Math.min(...each)), money(Math.max(...each))]
  const size = (i: number): string => `${[a, b][i][0]}-${unit}`
  const bigger = a[0] > b[0] ? 0 : 1
  const work = (i: number): LinesLesson['steps'][number] => {
    const [n, cents] = [a, b][i]
    return { say: `The ${size(i)} bottle: ${money(cents)} ÷ ${n} = ${money(each[i])} ${/^[aeiou]/.test(unit) ? 'an' : 'a'} ${unit}.`, line: row(money(cents), '÷', String(n), '=', { text: money(each[i]), fresh: true }), note: true }
  }
  return {
    board: 'lines', skillId: SKILL, title: `Better buy: ${a[0]} or ${b[0]} ${unit}s`,
    steps: [
      { say: `Two bottles of ${item}: ${a[0]} ${unit}s for ${money(a[1])} and ${b[0]} ${unit}s for ${money(b[1])}. The better buy costs less per ${unit}, so find each price per ${unit}.` },
      work(0),
      work(1),
      { say: `${lo} is less than ${hi}, so the ${size(win)} bottle costs less per ${unit}.`, line: row(lo, 'is less than', hi), note: true },
      { say: `The ${size(win)} bottle is the better buy.${win === bigger ? '' : ` A bigger size is not always cheaper per ${unit}.`}` },
    ],
  }
}
