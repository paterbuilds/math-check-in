import type { Rng } from '../rng'
import type { Answer, Choice, Frac, Item } from '../types'
import { parseFraction, parseMoney } from '../answers'
import { divF, fracText, mulF } from '../fractions'
import { speakMath } from '../speakMath'
import { buildChoices, choiceIdFor, formatNumber } from './distractors'
import { choiceWithValue, coprimeNum, fracChoiceMade } from './fractionCommon'
import type { ChoiceCount, ItemTemplate } from './generator'
import { changeOperands, changeWrongs, moneyText, PAID_WITH } from './money'
import { clockAt, clockText, dayTimeText, durationText, timeWords } from './time'
import { conversionOperands, CUSTOMARY, customaryWrongs, METRIC, metricWrongs } from './units'
import type { Made } from './wholeOpsCommon'

/**
 * Adult-context story problems for the nine measurement skills: shift and bus times, tips and groceries, change at a
 * store, the gas station and the pharmacy, recipes in cups and ounces, lumber in feet and inches, fabric in feet and
 * yards, shipping weights, medicine in milliliters, gas. Every template is format 'word' with id `${skillId}.story.<name>` and needs no picture.
 * Typed time, change and conversion items carry operands for the error classifier. Each solve() re-reads the prompt.
 */

const W = (n: number): Frac => ({ whole: n, num: 0, den: 1 })
const top = (f: Frac): number => f.whole * f.den + f.num
const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b))

function story(skillId: string, name: string, make: ItemTemplate['make'], solve: ItemTemplate['solve']): ItemTemplate {
  return { id: `${skillId}.story.${name}`, skillId, format: 'word', make, solve }
}

const word = (skillId: string, prompt: string, answer: Answer, extra: Partial<Made> = {}): Made =>
  ({ skillId, format: 'word', prompt, speak: speakMath(prompt), answer, ...extra })

// ---------- time-read ----------

const READ = 'time-read'

/** "quarter to 4", "20 minutes past 7", "5 o'clock" read back into hours and minutes. */
function readWords(text: string): { h: number; m: number } {
  const oc = /(\d+) o'clock/.exec(text)
  if (oc) return { h: Number(oc[1]), m: 0 }
  const m = /(quarter|half|(\d+) minutes) (past|to) (\d+)/.exec(text)
  if (!m) throw new Error(`no time in words in "${text}"`)
  const n = m[1] === 'quarter' ? 15 : m[1] === 'half' ? 30 : Number(m[2])
  const hour = Number(m[4])
  return m[3] === 'past' ? { h: hour, m: n } : { h: hour === 1 ? 12 : hour - 1, m: 60 - n }
}

const readStory = (name: string, text: (when: string) => string): ItemTemplate => story(READ, name, rng => {
  const c = { h: rng.int(1, 12), m: 5 * rng.int(0, 11) }
  return word(READ, text(timeWords(c)), { kind: 'time', hours: c.h, minutes: c.m, mode: 'clock' })
}, item => { const c = readWords(item.prompt); return `${c.h}:${String(c.m).padStart(2, '0')}` })

const readShift = readStory('shift', w => `Your shift starts at ${w}. What time does a digital clock show when your shift starts?`)
const readBus = readStory('bus', w => `The bus to work comes at ${w}. Type that time the way a digital clock shows it.`)
const readMedicine = readStory('medicine', w => `The pharmacist says to take your next pill at ${w}. What time is that on a digital clock?`)

// ---------- time-elapsed ----------

const ELAPSED = 'time-elapsed'
const LAST = 23 * 60 + 55

/** A minute of the day on a 5-minute mark, from..to (inclusive, in minutes). */
const minuteBetween = (rng: Rng, from: number, to: number): number => 5 * rng.int(Math.ceil(from / 5), Math.floor(to / 5))
const clockAnswer = (t: number): Answer => { const c = clockAt(t); return { kind: 'time', hours: c.h, minutes: c.m, mode: 'clock' } }

const CLOCK_RE = /(\d{1,2}):(\d{2})( in the morning| in the afternoon| in the evening| noon)?/g
/** Every clock time in a text, as minutes of the day when the part of the day is named, else minutes past 12. */
const clocksIn = (text: string): number[] => [...text.matchAll(CLOCK_RE)].map(m => {
  const face = (Number(m[1]) % 12) * 60 + Number(m[2])
  return m[3] === undefined || m[3] === ' in the morning' ? face : face + 720
})
function durationIn(text: string): number {
  const m = /(\d+) hours?(?: (\d+) minutes?)?|(\d+) minutes?/.exec(text)
  if (!m) throw new Error(`no duration in "${text}"`)
  return Number(m[1] ?? 0) * 60 + Number(m[2] ?? m[3] ?? 0)
}
const clockOut = (t: number): string => { const c = clockAt(t); return `${c.h}:${String(c.m).padStart(2, '0')}` }

/** Start + duration, or (when the prompt asks when to leave) the time named minus the duration. */
const solveClockStory = (item: Item): string => {
  const t = clocksIn(item.prompt)[0], d = durationIn(item.prompt)
  return clockOut(/need to leave/.test(item.prompt) ? t - d : t + d)
}

const elapsedShift = story(ELAPSED, 'shift', rng => {
  for (;;) {
    const start = minuteBetween(rng, 5 * 60, 15 * 60 + 55), d = 60 * rng.int(4, 10) + 15 * rng.int(0, 3)
    if (start + d > LAST) continue
    return word(ELAPSED, `Your shift starts at ${clockText(clockAt(start))} and lasts ${durationText(d)}. What time does your shift end?`, clockAnswer(start + d), { operands: { a: start, b: d, op: '+' } })
  }
}, solveClockStory)

const elapsedMedicine = story(ELAPSED, 'medicine', rng => {
  const start = minuteBetween(rng, 6 * 60, 14 * 60), d = 60 * rng.int(4, 8)
  return word(ELAPSED, `You took a pain pill at ${clockText(clockAt(start))}. The label says to wait ${durationText(d)} before the next one. What is the earliest time you can take it?`, clockAnswer(start + d), { operands: { a: start, b: d, op: '+' } })
}, solveClockStory)

const elapsedBus = story(ELAPSED, 'bus', rng => {
  const end = minuteBetween(rng, 6 * 60, 11 * 60 + 55), d = 5 * rng.int(4, 18)
  return word(ELAPSED, `You need to be at work at ${clockText(clockAt(end))}. The bus ride takes ${durationText(d)}. What time does the bus need to leave?`, clockAnswer(end - d), { operands: { a: end, b: d, op: '-' } })
}, solveClockStory)

const elapsedDelivery = story(ELAPSED, 'delivery', rng => {
  for (;;) {
    const start = minuteBetween(rng, 5 * 60, 11 * 60 + 55), d = 60 * rng.int(1, 8) + 5 * rng.int(0, 11)
    if (start + d > LAST) continue
    const prompt = `A delivery driver starts work at ${dayTimeText(start)} and finishes at ${dayTimeText(start + d)}. How long did the driver work?`
    return word(ELAPSED, prompt, { kind: 'time', hours: Math.floor(d / 60), minutes: d % 60, mode: 'duration' }, { operands: { a: start + d, b: start, op: '-' } })
  }
}, item => { const [s, e] = clocksIn(item.prompt); return `${Math.floor((e - s) / 60)}h ${(e - s) % 60}m` })

// ---------- money-count ----------

const COUNT = 'money-count'
/** Every "$12.35" in a text, in cents. */
const amountsIn = (text: string): number[] => (text.match(/\$\d[\d,]*\.\d{2}/g) ?? []).map(s => parseMoney(s)!)
const sumOf = (xs: number[]): number => xs.reduce((a, b) => a + b, 0)
const money = (cents: number): Answer => ({ kind: 'money', cents })

const TIP_NAMES: [number, string, string][] = [
  [1000, 'ten-dollar bill', 'ten-dollar bills'], [500, 'five-dollar bill', 'five-dollar bills'], [100, 'one-dollar bill', 'one-dollar bills'],
  [25, 'quarter', 'quarters'], [10, 'dime', 'dimes'], [5, 'nickel', 'nickels'],
]
const TIP_VALUE: Record<string, number> = Object.fromEntries(TIP_NAMES.flatMap(([v, one, many]) => [[one, v], [many, v]]))

const countTips = story(COUNT, 'tips', rng => {
  for (;;) {
    const parts = TIP_NAMES.filter(() => rng.next() < 0.5).map(([v, one, many]) => { const k = rng.int(1, 6); return { v, k, name: k === 1 ? one : many } })
    if (parts.length < 3 || parts.every(p => p.v >= 100) || parts.every(p => p.v < 100)) continue
    const list = parts.map(p => `${p.k} ${p.name}`)
    const prompt = `After a shift, your tips are ${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}. How much money is that in all?`
    return word(COUNT, prompt, money(sumOf(parts.map(p => p.v * p.k))))
  }
}, item => moneyText(sumOf([...item.prompt.matchAll(/(\d+) ((?:ten|five|one)-dollar bills?|quarters?|dimes?|nickels?)/g)].map(m => Number(m[1]) * TIP_VALUE[m[2]]))))

const GROCERIES: [string, number, number][] = [
  ['bread', 249, 449], ['milk', 289, 499], ['eggs', 299, 649], ['coffee', 699, 1299], ['chicken', 599, 1499], ['rice', 199, 599],
]
/** A shelf price from lo to hi cents that ends in 5 or 9 cents, as store prices do ($4.49, $12.95). */
function shelfPrice(rng: Rng, lo: number, hi: number): number {
  let price: number
  do price = 10 * rng.int(Math.floor(lo / 10), Math.floor(hi / 10)) + rng.pick([5, 9])
  while (price < lo || price > hi)
  return price
}

const countGroceries = story(COUNT, 'groceries', rng => {
  const picked = rng.shuffle(GROCERIES).slice(0, rng.int(2, 3)).map(([what, lo, hi]) => ({ what, cents: shelfPrice(rng, lo, hi) }))
  const list = picked.map(p => `${p.what} for ${moneyText(p.cents)}`)
  const prompt = `At the grocery store you buy ${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}. What is the total?`
  return word(COUNT, prompt, money(sumOf(picked.map(p => p.cents))))
}, item => moneyText(sumOf(amountsIn(item.prompt))))

const countBusCard = story(COUNT, 'busCard', rng => {
  const left = rng.int(5, 995), added = rng.pick([500, 1000, 1250, 2000, 2500, 4000])
  return word(COUNT, `Your bus card has ${moneyText(left)} left on it. You add ${moneyText(added)}. How much is on the card now?`, money(left + added))
}, item => moneyText(sumOf(amountsIn(item.prompt))))

// ---------- money-change ----------

const CHANGE = 'money-change'

/**
 * A price between lo and hi cents, never a whole dollar (a shelf price ending in 5 or 9 cents when `shelf`), and the
 * bill paid with: the smallest that covers it, sometimes the next. Gas and pharmacy totals keep any cents.
 */
function priceAndBill(rng: Rng, lo: number, hi: number, shelf = false): { price: number; paid: number } {
  let price: number
  if (shelf) price = shelfPrice(rng, lo, hi)
  else {
    do price = rng.int(lo, hi)
    while (price % 100 === 0)
  }
  const i = PAID_WITH.findIndex(b => b > price)
  const paid = PAID_WITH[Math.min(PAID_WITH.length - 1, i + (rng.next() < 0.3 ? 1 : 0))]
  return { price, paid }
}

/** Typed change 60% of the time, otherwise multiple choice. */
function changeItem(rng: Rng, prompt: string, price: number, paid: number, n: ChoiceCount): Made {
  const change = paid - price
  const extra: Partial<Made> = { operands: changeOperands(paid, price) }
  if (rng.next() < 0.6) return word(CHANGE, prompt, money(change), extra)
  const choices = buildChoices(rng, change, changeWrongs(paid, price, true), n, moneyText)
  return word(CHANGE, prompt, { kind: 'choice', choiceId: choiceIdFor(change) }, { ...extra, choices })
}

/** The text names two amounts: what is paid (the larger) and the price. */
const solveChange = (item: Item): string => {
  const [x, y] = amountsIn(item.prompt)
  const change = Math.abs(x - y)
  return item.answer.kind === 'choice' ? item.choices!.find(c => c.label === moneyText(change))!.id : moneyText(change)
}

const STORE: [string, number, number][] = [['a pair of work boots', 3999, 8999], ['a work shirt', 1299, 2999], ['a phone charger', 899, 2499], ['a set of wrenches', 1899, 4499]]
const changeStore = story(CHANGE, 'store', (rng, { choices }) => {
  const [what, lo, hi] = rng.pick(STORE)
  const { price, paid } = priceAndBill(rng, lo, hi, true)
  return changeItem(rng, `You buy ${what} for ${moneyText(price)} and pay with ${moneyText(paid)}. How much change should you get?`, price, paid, choices)
}, solveChange)

const changeGas = story(CHANGE, 'gas', (rng, { choices }) => {
  const { price, paid } = priceAndBill(rng, 1500, 6500)
  return changeItem(rng, `You give the cashier ${moneyText(paid)} for ${moneyText(price)} of gas. How much change do you get back?`, price, paid, choices)
}, solveChange)

const changePharmacy = story(CHANGE, 'pharmacy', (rng, { choices }) => {
  const { price, paid } = priceAndBill(rng, 499, 4499)
  return changeItem(rng, `Your prescription costs ${moneyText(price)}. You pay with ${moneyText(paid)}. How much change should you get back?`, price, paid, choices)
}, solveChange)

// ---------- units-choose ----------

const CHOOSE = 'units-choose'
interface Sense { text: string; right: string; wrongs: string[] }
const unitId = (u: string): string => `u-${u.replace(/\s+/g, '-')}`

function chooseStory(name: string, senses: Sense[]): ItemTemplate {
  return story(CHOOSE, name, (rng, { choices }) => {
    const s = rng.pick(senses)
    const picked = rng.shuffle(s.wrongs).slice(0, choices - 1)
    const list: Choice[] = rng.shuffle([{ id: unitId(s.right), label: s.right }, ...picked.map(u => ({ id: unitId(u), label: u, error: 'concept' as const }))])
    return word(CHOOSE, s.text, { kind: 'choice', choiceId: unitId(s.right) }, { choices: list })
  }, item => unitId(senses.find(s => s.text === item.prompt)!.right))
}

const chooseLumber = chooseStory('lumber', [
  { text: 'You are buying boards to build a deck. Which unit makes the most sense for the length of each board?', right: 'feet', wrongs: ['miles', 'ounces', 'gallons'] },
  { text: 'You are cutting trim to fit around a window. Which unit makes the most sense for the width of the trim?', right: 'inches', wrongs: ['miles', 'pounds', 'gallons'] },
])
const chooseShipping = chooseStory('shipping', [
  { text: 'You are shipping a box of dishes. Which unit makes the most sense for the weight of the box?', right: 'pounds', wrongs: ['tons', 'inches', 'cups'] },
  { text: 'A trucking company hauls steel beams. Which unit makes the most sense for the weight of a full truckload?', right: 'tons', wrongs: ['ounces', 'inches', 'cups'] },
])
const chooseMedicine = chooseStory('medicine', [
  { text: 'A nurse measures one dose of cough syrup. Which unit makes the most sense for the dose?', right: 'milliliters', wrongs: ['liters', 'kilograms', 'meters'] },
  { text: 'A pharmacist checks the weight of one pill. Which unit makes the most sense for the weight?', right: 'milligrams', wrongs: ['kilograms', 'liters', 'meters'] },
])
const chooseGas = chooseStory('gas', [
  { text: 'You fill up your car at the gas station. Which unit does the pump most likely use for the gas?', right: 'gallons', wrongs: ['cups', 'pounds', 'miles'] },
])

// ---------- unit conversions (customary and metric) ----------

const CUST = 'units-customary'
const MET = 'units-metric'
type Names = [string, string]
type Conv = (typeof CUSTOMARY)[number]
/** A conversion a story may use, the range of its amount in the big unit, and the thing measured. */
interface ConvPick { c: Conv; lo: number; hi: number; what?: string }

/** "1 foot", "3/4 pound", "1 1/2 pints", "2,000 milliliters": plural above one. */
const qty = (amount: Frac, [one, many]: Names): string =>
  `${amount.num === 0 ? formatNumber(amount.whole) : fracText(amount)} ${top(amount) > amount.den ? many : one}`

const convFor = (table: Conv[], small: string, big: string): Conv => table.find(c => c.small[0] === small && c.big[0] === big)!

/** An amount in the big unit (whole lo..hi, or a mixed number / fraction whose small-unit amount is whole), both ways. */
function customaryPair(rng: Rng, c: Conv, lo: number, hi: number): { big: Frac; small: Frac } {
  let big: Frac
  if (rng.next() < 0.4) big = W(rng.int(lo, hi))
  else { const den = rng.pick(c.dens); big = { whole: rng.int(lo - 1, hi - 1), num: coprimeNum(rng, den), den } }
  return { big, small: W(top(big) * c.factor / big.den) }
}

/** A conversion question: typed (whole number or fraction) 60% of the time, otherwise multiple choice. */
function conversionItem(rng: Rng, skillId: string, prompt: string, amount: Frac, answer: Frac, factor: number, toSmall: boolean, n: ChoiceCount): Made {
  const base = { skillId, format: 'word' as const, prompt, fracOperands: conversionOperands(amount, factor, toSmall) }
  if (rng.next() < 0.6) return { ...base, speak: speakMath(prompt), answer: answer.num === 0 ? { kind: 'number', value: answer.whole } : { kind: 'fraction', value: answer } }
  if (skillId === MET) return { ...base, speak: speakMath(prompt), answer: { kind: 'choice', choiceId: choiceIdFor(answer.whole) }, choices: buildChoices(rng, answer.whole, metricWrongs(amount.whole, factor, toSmall), n) }
  return fracChoiceMade(base, rng, answer, customaryWrongs(amount, factor, toSmall), n)
}

/** A customary story: picks a conversion and a direction, words the prompt, builds the item. */
function customaryStory(name: string, convs: ConvPick[], text: (from: string, to: string, what: string) => string): ItemTemplate {
  return story(CUST, name, (rng, { choices }) => {
    const { c, lo, hi, what = '' } = rng.pick(convs)
    const toSmall = rng.next() < 0.5
    const { big, small } = customaryPair(rng, c, lo, hi)
    const [amount, answer, from, to] = toSmall ? [big, small, c.big, c.small] : [small, big, c.small, c.big]
    return conversionItem(rng, CUST, text(qty(amount, from), to[1], what), amount, answer, c.factor, toSmall, choices)
  }, item => solveConversion(CUSTOMARY, item))
}

function metricStory(name: string, convs: ConvPick[], text: (from: string, to: string, what: string) => string): ItemTemplate {
  return story(MET, name, (rng, { choices }) => {
    const { c, lo, hi, what = '' } = rng.pick(convs)
    const toSmall = rng.next() < 0.5
    const q = rng.int(lo, hi)
    const [amount, answer, from, to] = toSmall ? [q, q * c.factor, c.big, c.small] : [q * c.factor, q, c.small, c.big]
    return conversionItem(rng, MET, text(qty(W(amount), from), to[1], what), W(amount), W(answer), c.factor, toSmall, choices)
  }, item => solveConversion(METRIC, item))
}

/** The first amount-and-unit in the text is converted to the last unit named. */
function solveConversion(table: Conv[], item: Item): string {
  const unitNames = new Set(table.flatMap(c => [...c.small, ...c.big]))
  const amountRe = /(\d+ \d+\/\d+|\d+\/\d+|\d[\d,]*) ([a-z]+)/g
  const first = [...item.prompt.matchAll(amountRe)].find(m => unitNames.has(m[2]))!
  const to = item.prompt.match(/[a-z]+/g)!.filter(w => unitNames.has(w)).pop()!
  const amount = parseFraction(first[1].replace(/,/g, ''))!
  const c = table.find(x => (x.big.includes(first[2]) && x.small.includes(to)) || (x.small.includes(first[2]) && x.big.includes(to)))!
  const v = c.big.includes(first[2]) ? mulF(amount, W(c.factor)) : divF(amount, W(c.factor))
  if (item.answer.kind === 'choice') return v.num === 0 && table === METRIC ? choiceIdFor(v.whole) : choiceWithValue(item, v)
  return fracText(v)
}

const custRecipe = customaryStory('recipe', [
  { c: convFor(CUSTOMARY, 'cup', 'pint'), lo: 1, hi: 4, what: 'milk' },
  { c: convFor(CUSTOMARY, 'ounce', 'pound'), lo: 1, hi: 3, what: 'cheese' },
], (from, to, what) => `A recipe calls for ${from} of ${what}. How many ${to} is that?`)

const custLumber = customaryStory('lumber', [
  { c: convFor(CUSTOMARY, 'inch', 'foot'), lo: 2, hi: 12 },
], (from, to) => `A piece of lumber is ${from} long. How long is it in ${to}?`)

// Fabric is sold by the yard (lumber is not), so feet and yards live here.
const custFabric = customaryStory('fabric', [
  { c: convFor(CUSTOMARY, 'foot', 'yard'), lo: 2, hi: 9 },
], (from, to) => `At the fabric store, you have ${from} of cloth cut for curtains. How many ${to} is that?`)

const custShipping = customaryStory('shipping', [
  { c: convFor(CUSTOMARY, 'ounce', 'pound'), lo: 1, hi: 9 },
], (from, to) => `A package weighs ${from}. The shipping chart lists weights in ${to}. What is its weight in ${to}?`)

const custGas = customaryStory('gas', [
  { c: convFor(CUSTOMARY, 'quart', 'gallon'), lo: 1, hi: 5 },
], (from, to) => `A gas can for a lawn mower holds ${from}. How many ${to} is that?`)

// A jug rather than an IV bag: IV bags hold at most 1 liter, while clinic jugs of 1 to 3 liters are common.
const metMedicine = metricStory('medicine', [{ c: convFor(METRIC, 'milliliter', 'liter'), lo: 1, hi: 3 }],
  (from, to) => `A clinic buys rubbing alcohol in a jug that holds ${from}. How many ${to} is that?`)

const metShipping = metricStory('shipping', [{ c: convFor(METRIC, 'gram', 'kilogram'), lo: 2, hi: 20 }],
  (from, to) => `A box of tools weighs ${from}. What is its weight in ${to}?`)

const metLumber = metricStory('lumber', [
  { c: convFor(METRIC, 'centimeter', 'meter'), lo: 1, hi: 4, what: 'wooden board' },
  { c: convFor(METRIC, 'millimeter', 'centimeter'), lo: 2, hi: 9, what: 'wood screw' },
], (from, to, what) => `A ${what} is ${from} long. How long is it in ${to}?`)

const metRoute = metricStory('route', [{ c: convFor(METRIC, 'meter', 'kilometer'), lo: 2, hi: 15 }],
  (from, to) => `A delivery route is ${from} long. How many ${to} is that?`)

// ---------- read-ruler ----------

const RULER = 'read-ruler'
/** n/d as a lowest-terms mixed number. */
function mixed(n: number, d: number): Frac {
  const g = gcd(n, d)
  return { whole: Math.floor(n / d), num: (n % d) / g, den: d / g }
}
const fracAnswer = (f: Frac): Answer => (f.num === 0 ? { kind: 'number', value: f.whole } : { kind: 'fraction', value: f })
const PART_RE = /each inch in (\d+) equal parts\. .* (\d+) marks? (past|before) the (\d+)-inch line/
const marks = (n: number): string => (n === 1 ? 'mark' : 'marks')

const rulerPipe = story(RULER, 'pipe', rng => {
  const tpu = rng.pick([4, 8, 16]), k = rng.int(1, tpu - 1), w = rng.int(1, 30)
  const prompt = `A tape measure marks each inch in ${tpu} equal parts. A pipe ends ${k} ${marks(k)} past the ${w}-inch line. How long is the pipe, in inches?`
  return word(RULER, prompt, fracAnswer(mixed(w * tpu + k, tpu)))
}, solveInches)

const rulerTrim = story(RULER, 'trim', rng => {
  const tpu = rng.pick([4, 8, 16]), k = rng.int(1, tpu - 1), w = rng.int(2, 30)
  const prompt = `A tape measure marks each inch in ${tpu} equal parts. A strip of trim ends ${k} ${marks(k)} before the ${w}-inch line. How long is the trim, in inches?`
  return word(RULER, prompt, fracAnswer(mixed(w * tpu - k, tpu)))
}, solveInches)

function solveInches(item: Item): string {
  const [, tpu, k, dir, w] = PART_RE.exec(item.prompt)!
  const n = Number(w) * Number(tpu) + (dir === 'past' ? 1 : -1) * Number(k)
  return fracText(mixed(n, Number(tpu)))
}

const rulerScrew = story(RULER, 'screw', rng => {
  const k = rng.int(1, 9), w = rng.int(1, 6)
  const prompt = `A ruler is marked in millimeters. A screw ends ${k} ${marks(k)} past the ${w}-centimeter line. How long is the screw, in millimeters?`
  return word(RULER, prompt, { kind: 'number', value: 10 * w + k })
}, item => { const [, k, w] = /(\d+) marks? past the (\d+)-centimeter/.exec(item.prompt)!; return String(10 * Number(w) + Number(k)) })

// ---------- read-scale-gauge ----------

const GAUGE = 'read-scale-gauge'

const gaugeGas = story(GAUGE, 'gas', rng => {
  const parts = rng.pick([4, 8]), k = rng.int(1, parts - 1)
  const prompt = `A truck's gas gauge has ${parts} equal parts from E, for empty, to F, for full. The needle is ${k} ${marks(k)} below F. What fraction of a tank is left?`
  return word(GAUGE, prompt, fracAnswer(mixed(parts - k, parts)))
}, item => { const [, p, k] = /has (\d+) equal parts.* (\d+) marks? below F/.exec(item.prompt)!; return fracText(mixed(Number(p) - Number(k), Number(p))) })

/** "marked every 2 …, with a number every 10 … The … is 3 marks past/above the 40-…" -> 46. */
const solveDial = (item: Item): string => {
  const [, step, j, base] = /marked every (\d+) [a-z]+.* (\d+) marks? (?:past|above) the (\d+)-/.exec(item.prompt)!
  return String(Number(base) + Number(step) * Number(j))
}

const gaugeMedicine = story(GAUGE, 'medicine', rng => {
  const step = rng.pick([1, 2]), j = rng.int(1, 10 / step - 1), base = 10 * rng.int(1, 2) // at most 29 mL: medicine cups hold 30
  const prompt = `A medicine cup is marked every ${step} ${step === 1 ? 'milliliter' : 'milliliters'}, with a number every 10. The syrup is ${j} ${marks(j)} above the ${base}-milliliter line. How many milliliters is that?`
  return word(GAUGE, prompt, { kind: 'number', value: base + step * j })
}, solveDial)

const gaugeShipping = story(GAUGE, 'shipping', rng => {
  const step = rng.pick([1, 2, 5]), j = rng.int(1, 10 / step - 1), base = 10 * rng.int(1, 6)
  const prompt = `A shipping scale is marked every ${step} ${step === 1 ? 'pound' : 'pounds'}, with a number every 10 pounds. The needle is ${j} ${marks(j)} past the ${base}-pound number. How much does the box weigh, in pounds?`
  return word(GAUGE, prompt, { kind: 'number', value: base + step * j })
}, solveDial)

export const MEASUREMENT_WORD_TEMPLATES: ItemTemplate[] = [
  readShift, readBus, readMedicine,
  elapsedShift, elapsedMedicine, elapsedBus, elapsedDelivery,
  countTips, countGroceries, countBusCard,
  changeStore, changeGas, changePharmacy,
  chooseLumber, chooseShipping, chooseMedicine, chooseGas,
  custRecipe, custLumber, custFabric, custShipping, custGas,
  metMedicine, metShipping, metLumber, metRoute,
  rulerPipe, rulerTrim, rulerScrew,
  gaugeGas, gaugeMedicine, gaugeShipping,
]
