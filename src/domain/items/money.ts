import type { Rng } from '../rng'
import type { Item } from '../types'
import { parseMoney } from '../answers'
import { speakMath } from '../speakMath'
import { buildChoices, choiceIdFor, noCarry } from './distractors'
import type { Wrong } from './distractors'
import type { ItemTemplate } from './generator'
import { toWords } from './numberSense'

/**
 * Counting money and making change (non-word formats). Amounts are whole cents; on screen and in speech they are
 * written "$13.45" (speakMath reads "thirteen dollars and forty-five cents"). Each solve() re-reads the amounts from
 * the prompt text and the money picture.
 */

export const BILLS = [2000, 1000, 500, 100]
export const COINS = [25, 10, 5, 1]
/** What a customer pays with when making change. */
export const PAID_WITH = [500, 1000, 2000, 5000, 10000]

export const moneyText = (cents: number): string => `$${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, '0')}`

const COIN_NAME: Record<number, [string, string]> = { 25: ['quarter', 'quarters'], 10: ['dime', 'dimes'], 5: ['nickel', 'nickels'], 1: ['penny', 'pennies'] }
const BILL_NAME: Record<number, string> = { 2000: 'twenty-dollar', 1000: 'ten-dollar', 500: 'five-dollar', 100: 'one-dollar' }
const NAME_VALUE: Record<string, number> = {
  quarter: 25, quarters: 25, dime: 10, dimes: 10, nickel: 5, nickels: 5, penny: 1, pennies: 1,
  'twenty-dollar': 2000, 'ten-dollar': 1000, 'five-dollar': 500, 'one-dollar': 100,
}

const sum = (xs: number[]): number => xs.reduce((a, b) => a + b, 0)
/** Every "$12.35" in a text, in cents. */
const amountsIn = (text: string): number[] => (text.match(/\$\d[\d,]*\.\d{2}/g) ?? []).map(s => parseMoney(s)!)

const moneyAnswer = (cents: number) => ({ kind: 'money', cents }) as const

/** Typed answer text, or the id of the choice labelled with that amount. */
const typedOrChoice = (item: Item, cents: number): string =>
  item.answer.kind === 'choice' ? item.choices!.find(c => c.label === moneyText(cents))!.id : moneyText(cents)

/** k of each value, largest first. */
const many = (rng: Rng, values: number[], maxEach: number): number[] =>
  values.flatMap(v => Array.from({ length: rng.int(0, maxEach) }, () => v))

// ---------- money-count ----------

const COUNT = 'money-count'

const countVisual: ItemTemplate = {
  id: `${COUNT}.visual`, skillId: COUNT, format: 'visual',
  make(rng) {
    for (;;) {
      const bills = many(rng, BILLS, 2)
      const coins = many(rng, COINS, 3)
      if (bills.length + coins.length < 3 || coins.length === 0) continue
      const prompt = 'How much money is shown?'
      return { skillId: COUNT, format: 'visual', prompt, speak: speakMath(prompt), answer: moneyAnswer(sum(bills) + sum(coins)), visual: { kind: 'money', bills, coins } }
    }
  },
  solve: item => {
    if (item.visual?.kind !== 'money') throw new Error('no money picture')
    return moneyText(sum(item.visual.bills) + sum(item.visual.coins))
  },
}

/** "3 quarters, 1 dime and 2 pennies" for a list of [value, count] pairs. */
function moneyList(parts: [number, number][]): string {
  const names = parts.map(([v, k]) => (v >= 100 ? `${k} ${BILL_NAME[v]} ${k === 1 ? 'bill' : 'bills'}` : `${k} ${COIN_NAME[v][k === 1 ? 0 : 1]}`))
  return names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
}

const countSymbolic: ItemTemplate = {
  id: `${COUNT}.symbolic`, skillId: COUNT, format: 'symbolic',
  make(rng) {
    if (rng.next() < 0.5) {
      // Add two or three amounts; the cents often carry into the dollars.
      const amounts = Array.from({ length: rng.int(2, 3) }, () => rng.int(1, 40) * 100 + rng.int(1, 99))
      const prompt = `Add: ${amounts.map(moneyText).join(' + ')}`
      return { skillId: COUNT, format: 'symbolic', prompt, speak: speakMath(prompt), answer: moneyAnswer(sum(amounts)) }
    }
    for (;;) {
      const parts = [...BILLS, ...COINS].filter(() => rng.next() < 0.45).map(v => [v, rng.int(1, 4)] as [number, number])
      if (parts.length < 2 || parts.every(([v]) => v >= 100)) continue
      const prompt = `How much money is ${moneyList(parts)}?`
      return { skillId: COUNT, format: 'symbolic', prompt, speak: speakMath(prompt), answer: moneyAnswer(sum(parts.map(([v, k]) => v * k))) }
    }
  },
  solve: item => {
    if (item.prompt.startsWith('Add:')) return moneyText(sum(amountsIn(item.prompt)))
    const counted = [...item.prompt.matchAll(/(\d+) ([a-z-]+)/g)].map(m => Number(m[1]) * NAME_VALUE[m[2]])
    return moneyText(sum(counted))
  },
}

// ---------- money-change ----------

const CHANGE = 'money-change'

/** Operands of a change question, in cents, for classifying typed slips: paid − price. */
export const changeOperands = (paid: number, price: number) => ({ a: paid, b: price, op: '-' }) as const

/**
 * Wrong change: the decimal point moved (×10, placeValue), the price given back (concept), a dollar not taken when
 * borrowing for the cents and each column taken smaller from larger (regrouping). Listed in the order the classifier
 * checks them; a value already listed is dropped, so each choice's tag is the one its typed text classifies to.
 */
export function changeWrongs(paid: number, price: number, withPlaceValue = false): Wrong[] {
  const change = paid - price
  const all: Wrong[] = [
    ...(withPlaceValue ? [{ value: change * 10, error: 'placeValue' as const }] : []),
    { value: price, error: 'concept' },
    { value: change + 100, error: 'regrouping' },
    { value: noCarry(paid, price, '-'), error: 'regrouping' },
  ]
  return all.filter((w, i) => all.findIndex(x => x.value === w.value) === i)
}

/** A price below what was paid, with cents (so the change needs regrouping), at least a quarter of the payment. */
const priceBelow = (rng: Rng, paid: number): number => {
  for (;;) {
    const p = rng.int(Math.ceil(paid / 4), paid - 1)
    if (p % 100 !== 0) return p
  }
}

/** Bills that make up a payment of $5, $10, $20, $50 or $100 (twenties, then a ten or a five). */
function paymentBills(paid: number): number[] {
  const out: number[] = []
  let left = paid
  for (const b of [2000, 1000, 500]) while (left >= b) { out.push(b); left -= b }
  return out
}

const changeVisual: ItemTemplate = {
  id: `${CHANGE}.visual`, skillId: CHANGE, format: 'visual',
  make(rng, { choices }) {
    const paid = rng.pick(PAID_WITH)
    const price = priceBelow(rng, paid)
    const what = rng.pick(['A lunch', 'A tank of gas', 'A bag of groceries', 'A work shirt', 'A phone charger'])
    const prompt = `${what} costs ${moneyText(price)}. You pay with the money shown. How much change should you get?`
    const base = {
      skillId: CHANGE, format: 'visual' as const, prompt, speak: speakMath(prompt),
      visual: { kind: 'money' as const, bills: paymentBills(paid), coins: [] }, operands: changeOperands(paid, price),
    }
    const change = paid - price
    if (rng.next() < 0.6) return { ...base, answer: moneyAnswer(change) }
    return { ...base, answer: { kind: 'choice', choiceId: choiceIdFor(change) }, choices: buildChoices(rng, change, changeWrongs(paid, price), choices, moneyText) }
  },
  solve: item => {
    if (item.visual?.kind !== 'money') throw new Error('no money picture')
    return typedOrChoice(item, sum(item.visual.bills) + sum(item.visual.coins) - amountsIn(item.prompt)[0])
  },
}

/** Counting up from the price to the payment: to the next dollar, the next $5, the next $10, then the rest. */
function countUpSteps(price: number, paid: number): number[] {
  const steps: number[] = []
  let at = price
  for (const unit of [100, 500, 1000]) {
    if (at % unit === 0 || at >= paid) continue
    const next = Math.min(paid, Math.ceil(at / unit) * unit)
    steps.push(next - at)
    at = next
  }
  if (at < paid) steps.push(paid - at)
  return steps
}

const changeSpot: ItemTemplate = {
  id: `${CHANGE}.spotMistake`, skillId: CHANGE, format: 'spotMistake',
  make(rng) {
    for (;;) {
      const paid = rng.pick(PAID_WITH)
      const price = priceBelow(rng, paid)
      const steps = countUpSteps(price, paid)
      if (steps.length < 2) continue
      const total = steps.length + 2
      const bad = rng.int(2, total)
      const shown = [...steps]
      let change = sum(steps)
      if (bad < total) {
        // One count-up step off by a dime or a dollar; the total below adds up what the lines say.
        const i = bad - 2
        const wrong = shown[i] + rng.pick(shown[i] < 100 ? [10, -10] : [100, -100])
        if (wrong <= 0) continue
        shown[i] = wrong
        change = sum(shown)
      } else {
        // The amounts are right but are added up wrong (a dollar or a dime out, or one amount left out).
        const off = rng.pick(['dollar', 'dime', 'dropped'] as const)
        change = off === 'dollar' ? change + rng.pick([100, -100]) : off === 'dime' ? change + rng.pick([10, -10]) : change - shown[rng.int(0, shown.length - 1)]
        if (change <= 0) continue
      }
      const lines = [`1. Price: ${moneyText(price)}`]
      let at = price
      steps.forEach((s, i) => { at += s; lines.push(`${i + 2}. Add ${moneyText(shown[i])} to make ${moneyText(at)}`) })
      lines.push(`${total}. Change: ${shown.map(moneyText).join(' + ')} = ${moneyText(change)}`)
      const prompt = `A cashier counts up from the price to the ${moneyText(paid)} paid. Which line has a mistake?`
      const spoken = lines.map(l => { const m = /^(\d+)\. (.*)$/.exec(l)!; return `Line ${toWords(Number(m[1]))}. ${speakMath(m[2])}.` })
      return {
        skillId: CHANGE, format: 'spotMistake', prompt,
        speak: `${speakMath(prompt)} ${spoken.join(' ')}`,
        answer: { kind: 'choice', choiceId: `line${bad}` },
        // User decision 2026-12-09 (supersedes R6 for spot-the-mistake): every worked line is a choice, whatever the choice count.
        choices: lines.map((_, i) => ({ id: `line${i + 1}`, label: `Line ${i + 1}`, ...(i + 1 === bad ? {} : { error: 'unknown' as const }) })),
        visual: { kind: 'worked', lines },
      }
    }
  },
  solve: item => {
    if (item.visual?.kind !== 'worked') throw new Error('no worked lines')
    return `line${countUpMistakes(item.visual.lines)[0]}`
  },
}

/** Line numbers of a count-up whose sums do not hold (each step is checked from the total the line before states). */
export function countUpMistakes(lines: string[]): number[] {
  const out: number[] = []
  let at = 0
  for (const line of lines) {
    const n = Number(/^(\d+)\./.exec(line)![1])
    const [first, ...rest] = amountsIn(line)
    if (/Price:/.test(line)) at = first
    else if (/Add /.test(line)) { if (at + first !== rest[0]) out.push(n); at = rest[0] }
    else if (sum([first, ...rest.slice(0, -1)]) !== rest[rest.length - 1]) out.push(n)
  }
  return out
}

export const MONEY_TEMPLATES: ItemTemplate[] = [countVisual, countSymbolic, changeVisual, changeSpot]
