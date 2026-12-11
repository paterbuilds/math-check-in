import type { Rng } from '../rng'
import type { Dec, Frac, Item, Op } from '../types'
import { parseMoney } from '../answers'
import { gcd } from '../math'
import { centsOf, dec, decAdd, decCmp, decDiv, decEq, decLabel, decMul, decNorm, decSub, fracToDec, moneyLabel } from '../decimals'
import { fracText } from '../fractions'
import { speakMath } from '../speakMath'
import type { ChoiceCount, ItemTemplate } from './generator'
import {
  PLACE_NAMES, decAnswerFor, decChoiceId, decChoiceMade, decOpWrongs, decShown, decTypedMade, decWords, decimalsIn,
  ignorePoint, placesOf, randDec,
} from './decimalCommon'
import type { DecWrong } from './decimalCommon'
import { capital, namingWrongs, roundDec, roundWrongs, toDecWrongs, wordsToDec } from './decimalBasics'
import { coprimeNum } from './fractionCommon'
import type { Made } from './wholeOpsCommon'

/**
 * Adult-context story problems for the seven decimal skills: deli weights, a package, gas by the gallon, hourly pay,
 * time cards, receipts and a bank balance, fabric by the yard, a trip meter, a drill bit and a caliper. Every template
 * is format 'word' with id `${skillId}.story.<name>` and needs no picture. Money is always written $d.cc and answered
 * as money (cents); other answers are decimals with at most 3 places. Operation stories carry decOperands, and their
 * wrong choices come from decOpWrongs, so a typed wrong answer gets the same error tag as the matching choice.
 * Each solve() re-reads the numbers from the prompt.
 */

function story(skillId: string, name: string, make: ItemTemplate['make'], solve: ItemTemplate['solve']): ItemTemplate {
  return { id: `${skillId}.story.${name}`, skillId, format: 'word', make, solve }
}

const base = (skillId: string, prompt: string) => ({ skillId, format: 'word' as const, prompt })

/** "a and b", "a, b and c". */
const listText = (xs: string[]): string => (xs.length === 1 ? xs[0] : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`)

// ---------- money ----------

/** Cents as dollars, written with 2 places as on a price tag: 1550 -> 15.50 (ignorePoint reads 1550). */
const cents = (c: number): Dec => dec(c, 2)
/** Every "$12.35" in a text, as a decimal number of dollars. */
const moneyIn = (text: string): Dec[] => (text.match(/\$\d[\d,]*\.\d{2}/g) ?? []).map(s => cents(parseMoney(s)!))
/** A shelf price in cents, lo to hi whole dollars plus cents that end the way store prices do ($4.49, $12.95, $3.00). */
const shelfPrice = (rng: Rng, lo: number, hi: number): number => rng.int(lo, hi) * 100 + rng.pick([0, 25, 49, 50, 75, 95, 99])

/** A number in the text after a pattern's first group. */
function numberAfter(text: string, re: RegExp): Dec {
  const m = re.exec(text)
  if (!m) throw new Error(`no ${re} in "${text}"`)
  return decimalsIn(m[1])[0]
}

/** solve() answer for value v: money typed as "12.35", a decimal as written, or the id of the choice worth v. */
function answerFor(item: Item, v: Dec): string {
  if (item.answer.kind === 'money') { const c = centsOf(v); return `${Math.floor(c / 100)}.${String(c % 100).padStart(2, '0')}` }
  return decAnswerFor(item, v)
}

/** Independent arithmetic for solve(). */
function calc(a: Dec, op: Op, b: Dec): Dec {
  switch (op) {
    case '+': return decAdd(a, b)
    case '-': return decSub(a, b)
    case '×': return decMul(a, b)
    case '÷': return decDiv(a, b, 6)!
  }
}

/**
 * A one-operation story: half typed, half multiple choice. decOperands are always set, as written (money with 2
 * places), so the classifier sees the slips a student makes on the numbers shown. Wrong choices come from decOpWrongs
 * (money: only whole cents; decimals: at most 3 places; never 0). On money items the point-ignored total ($71,750.00
 * for a Saturday shift) is not offered as a choice; typed, it still classifies as wholeNumberThinking. Nor, on a money
 * sum or difference, is the point lined up on the right ($181.26 − $92.00 as 18126 − 92): both amounts show 2 places.
 */
function opItem(rng: Rng, n: ChoiceCount, skillId: string, prompt: string, a: Dec, op: Op, b: Dec, money: boolean): Made {
  const value = calc(a, op, b)
  const b0 = { ...base(skillId, prompt), decOperands: { a, b, op } }
  if (rng.next() < 0.5) {
    return money ? { ...b0, speak: speakMath(prompt), answer: { kind: 'money', cents: centsOf(value) } } : decTypedMade(b0, value)
  }
  const pointIgnored = money ? ignorePoint(a, b, op) : null
  const misaligned = (w: DecWrong): boolean => money && (op === '+' || op === '-') && w.error === 'placeValue'
  const wrongs = decOpWrongs(a, b, op).filter(w => w.value.units > 0 && placesOf(w.value) <= (money ? 2 : 3) && !misaligned(w) &&
    !(pointIgnored && w.error === 'wholeNumberThinking' && decEq(w.value, pointIgnored.value)))
  return decChoiceMade(b0, rng, value, wrongs, n, money ? moneyLabel : decLabel, money ? 2 : 0)
}

// ---------- dec-meaning ----------

const MEANING = 'dec-meaning'

/** A deli weight with the given places, from 0.2 up to (not including) hi + 1 pounds. */
function deliWeight(rng: Rng, hi: number, places: number): Dec {
  for (;;) { const x = randDec(rng, 0, hi, places); if (decCmp(x, dec(2, 1)) >= 0) return x }
}

const meaningDeli = story(MEANING, 'deli', (rng, { choices }) => {
  const v = deliWeight(rng, 0, rng.int(1, 2))
  const prompt = `The deli scale shows ${decLabel(v)} pound of sliced turkey. Which words name the number on the scale?`
  return decChoiceMade(base(MEANING, prompt), rng, v, namingWrongs(v), choices, x => capital(decWords(x)))
}, item => decChoiceId(decimalsIn(item.prompt)[0]))

const meaningPackage = story(MEANING, 'package', (rng, { choices }) => {
  const v = randDec(rng, 1, 9, rng.int(1, 2))
  const prompt = `The shipping clerk says your package weighs ${decWords(v)} pounds. How is that weight written as a decimal?`
  return rng.next() < 0.5 ? decTypedMade(base(MEANING, prompt), v) : decChoiceMade(base(MEANING, prompt), rng, v, namingWrongs(v), choices)
}, item => decAnswerFor(item, wordsToDec(/weighs (.+) pounds\./.exec(item.prompt)![1])))

/** "What is the 8 worth?" on a pump reading such as 9.384 gallons: every choice is the same digit in another place. */
const meaningPump = story(MEANING, 'pump', (rng, { choices }) => {
  const ds = rng.shuffle([2, 3, 4, 5, 6, 7, 8, 9]).slice(0, 4)
  const p = rng.int(0, 3)
  const d = ds[p]
  const prompt = `The gas pump shows ${ds[0]}.${ds[1]}${ds[2]}${ds[3]} gallons. What is the ${d} worth?`
  const label = (q: number): string => (q === 0 ? `${d} whole gallons` : `${d} ${PLACE_NAMES[q]}s of a gallon`)
  const others = rng.shuffle([0, 1, 2, 3].filter(q => q !== p)).slice(0, choices - 1)
  const all = [{ id: `place${p}`, label: label(p) }, ...others.map(q => ({ id: `place${q}`, label: label(q), error: 'placeValue' as const }))]
  return { ...base(MEANING, prompt), speak: speakMath(prompt), answer: { kind: 'choice', choiceId: `place${p}` }, choices: rng.shuffle(all) }
}, item => {
  const m = /shows (\d)\.(\d)(\d)(\d) gallons\. What is the (\d) worth/.exec(item.prompt)!
  return `place${[m[1], m[2], m[3], m[4]].indexOf(m[5])}`
})

// ---------- dec-compare ----------

const COMPARE = 'dec-compare'

/**
 * n different decimals with whole part w. Largest: the answer has 1 place and a trap with 2 places sits just below it
 * (0.5 and 0.45); smallest: the answer has 2 places and a trap with 1 place sits just above it (12.45 and 12.5).
 */
function compareSet(rng: Rng, n: number, largest: boolean, w: number): Dec[] {
  let answer: Dec, trap: Dec
  if (largest) {
    const t = rng.int(4, 9)
    answer = dec(w * 10 + t, 1)
    trap = dec((w * 10 + t - 1) * 10 + rng.int(1, 9), 2)
  } else {
    const t = rng.int(1, 6)
    answer = dec((w * 10 + t) * 10 + rng.int(1, 9), 2)
    trap = dec(w * 10 + t + 1, 1)
  }
  const values = [answer, trap]
  while (values.length < n) {
    // At least w.2, so no 0.1-pound pack and no two values with the same digits after the point (0.1 and 0.01).
    const x = randDec(rng, w, w, rng.int(1, 2))
    if (decCmp(x, answer) === (largest ? -1 : 1) && decCmp(x, dec(w * 10 + 2, 1)) >= 0 && values.every(v => decCmp(v, x) !== 0)) values.push(x)
  }
  return rng.shuffle(values)
}

/** The digits after the point read as a whole number: 0.45 -> 45, 0.5 -> 5. */
const afterPoint = (x: Dec): number => x.units % 10 ** x.places

/**
 * "Which is the heaviest / shortest?" over n decimals. The pick of a reader who compares the digits after the point as
 * whole numbers (0.45 over 0.5: longer is larger) is whole-number thinking; any other wrong pick is concept.
 */
function compareStory(name: string, largest: boolean, unit: string, whole: [number, number], text: (list: string, n: number) => string): ItemTemplate {
  return story(COMPARE, name, (rng, { choices }) => {
    const values = compareSet(rng, choices, largest, rng.int(whole[0], whole[1]))
    const answer = values.reduce((m, x) => (decCmp(x, m) === (largest ? 1 : -1) ? x : m))
    const prompt = text(listText(values.map(decShown)), choices)
    const wholeNumberPick = values.reduce((m, x) => ((largest ? afterPoint(x) > afterPoint(m) : afterPoint(x) < afterPoint(m)) ? x : m))
    const all = values.map(x => {
      if (x === answer) return { id: decChoiceId(x), label: `${decShown(x)} ${unit}` }
      return { id: decChoiceId(x), label: `${decShown(x)} ${unit}`, error: x === wholeNumberPick ? 'wholeNumberThinking' as const : 'concept' as const }
    })
    return { ...base(COMPARE, prompt), speak: speakMath(prompt), answer: { kind: 'choice', choiceId: decChoiceId(answer) }, choices: all }
  }, item => {
    const xs = decimalsIn(item.prompt)
    const most = /(heavier|heaviest|longer|longest)\?$/.test(item.prompt)
    return decChoiceId(xs.reduce((m, x) => (decCmp(x, m) === (most ? 1 : -1) ? x : m)))
  })
}

const compareDeli = compareStory('deli', true, 'pound', [0, 0],
  (list, n) => `Packs of sliced ham at the deli weigh ${list} pound. Which pack is the ${n === 2 ? 'heavier' : 'heaviest'}?`)
const compareRoutes = compareStory('routes', false, 'miles', [6, 24],
  (list, n) => `Your delivery routes today are ${list} miles long. Which route is the ${n === 2 ? 'shorter' : 'shortest'}?`)
const compareFabric = compareStory('fabric', true, 'yards', [1, 3],
  (list, n) => `Remnants of the same fabric are ${list} yards long. Which remnant is the ${n === 2 ? 'longer' : 'longest'}?`)

// ---------- dec-round ----------

const ROUND = 'dec-round'

/** Independent half-up rounding on the digits of a written number: ("38.476", 2) -> 38.48. */
function halfUp(text: string, p: number): Dec {
  const [w, f = ''] = text.replace(/,/g, '').split('.')
  const kept = Number(w + f.slice(0, p).padEnd(p, '0'))
  return dec(kept + (Number(f[p] ?? '0') >= 5 ? 1 : 0), p)
}

const roundGas = story(ROUND, 'gas', (rng, { choices }) => {
  const x = randDec(rng, 15, 75, 3)
  const prompt = `Your gas comes to ${decLabel(x)} dollars before the pump rounds to the nearest cent. How much do you pay?`
  const r = roundDec(x, 2)
  if (rng.next() < 0.5) return { ...base(ROUND, prompt), speak: speakMath(prompt), answer: { kind: 'money', cents: centsOf(r) } }
  return decChoiceMade(base(ROUND, prompt), rng, r, roundWrongs(x, 2), choices, moneyLabel, 2)
}, item => answerFor(item, halfUp(/comes to ([\d,.]+) dollars/.exec(item.prompt)![1], 2)))

/** A typed-or-choice rounding story: x rounded to p places. */
function roundItem(rng: Rng, n: ChoiceCount, prompt: string, x: Dec, p: number): Made {
  const r = roundDec(x, p)
  return rng.next() < 0.5 ? decTypedMade(base(ROUND, prompt), r) : decChoiceMade(base(ROUND, prompt), rng, r, roundWrongs(x, p), n)
}

const roundTimeCard = story(ROUND, 'timecard', (rng, { choices }) => {
  let x = randDec(rng, 18, 45, 2)
  while (placesOf(roundDec(x, 1)) === 0) x = randDec(rng, 18, 45, 2) // 24.03 -> 24 leaves no real wrong choices
  return roundItem(rng, choices, `Your time card shows ${decLabel(x)} hours for the week. Payroll rounds to the nearest tenth of an hour. How many hours are you paid for?`, x, 1)
}, item => answerFor(item, halfUp(/shows ([\d,.]+) hours/.exec(item.prompt)![1], 1)))

const roundTrip = story(ROUND, 'trip', (rng, { choices }) => {
  // Two places, and the tenth-rounding differs from the answer (132.01 to a tenth is 132), so it is a real wrong choice.
  let x = randDec(rng, 12, 240, 2)
  while (placesOf(roundDec(x, 1)) === 0) x = randDec(rng, 12, 240, 2)
  return roundItem(rng, choices, `Your trip meter shows ${decLabel(x)} miles for a work errand. Your mileage log uses the nearest whole mile. What number do you write in the log?`, x, 0)
}, item => answerFor(item, halfUp(/shows ([\d,.]+) miles/.exec(item.prompt)![1], 0)))

// ---------- dec-add-sub ----------

const ADD_SUB = 'dec-add-sub'
const pounds = (x: Dec): string => (decCmp(x, dec(1, 0)) > 0 ? 'pounds' : 'pound')
const sumOfTwo = (item: Item): string => { const [a, b] = decimalsIn(item.prompt); return answerFor(item, decAdd(a, b)) }

/** Different lengths: 1.25 pounds of turkey and 0.8 pound of cheese. */
const addDeli = story(ADD_SUB, 'deli', (rng, { choices }) => {
  let a = deliWeight(rng, 1, 2), b = deliWeight(rng, 1, 1)
  if (rng.next() < 0.5) [a, b] = [b, a]
  const prompt = `At the deli you buy ${decLabel(a)} ${pounds(a)} of turkey and ${decLabel(b)} ${pounds(b)} of cheese. How many pounds is that in all?`
  return opItem(rng, choices, ADD_SUB, prompt, a, '+', b, false)
}, sumOfTwo)

/** Whole − decimal: 12 yards on the bolt, 3.75 yards cut. */
const subFabric = story(ADD_SUB, 'fabric', (rng, { choices }) => {
  const a = dec(rng.int(6, 20), 0)
  const b = decNorm(dec(rng.int(1, a.units - 2) * 100 + rng.pick([25, 50, 75]), 2))
  const prompt = `A bolt holds ${decLabel(a)} yards of fabric. You cut ${decLabel(b)} yards for a customer. How many yards are left on the bolt?`
  return opItem(rng, choices, ADD_SUB, prompt, a, '-', b, false)
}, item => { const [a, b] = decimalsIn(item.prompt); return answerFor(item, decSub(a, b)) })

/** Different lengths: 7.75 hours and 6.5 hours. */
const addHours = story(ADD_SUB, 'hours', (rng, { choices }) => {
  let a = dec(rng.int(3, 9) * 100 + rng.pick([25, 75]), 2), b = dec(rng.int(3, 9) * 10 + 5, 1)
  if (rng.next() < 0.5) [a, b] = [b, a]
  const prompt = `You worked ${decLabel(a)} hours on Monday and ${decLabel(b)} hours on Tuesday. How many hours did you work in all?`
  return opItem(rng, choices, ADD_SUB, prompt, a, '+', b, false)
}, sumOfTwo)

/** A running total: a bank balance after a bill is paid. */
const subBalance = story(ADD_SUB, 'balance', (rng, { choices }) => {
  const bill = shelfPrice(rng, 25, 95)
  const balance = rng.int(bill + 2000, 48000)
  const what = rng.pick(['phone', 'electric', 'internet'])
  const prompt = `Your bank balance is ${moneyLabel(cents(balance))}. You pay your ${moneyLabel(cents(bill))} ${what} bill. How much is left in your account?`
  return opItem(rng, choices, ADD_SUB, prompt, cents(balance), '-', cents(bill), true)
}, item => { const [a, b] = moneyIn(item.prompt); return answerFor(item, decSub(a, b)) })

// ---------- dec-multiply ----------

const MUL = 'dec-multiply'

/** A rate in half dollars times x.5 hours, so the pay is in whole cents: $15.50 × 6.5 = $100.75. */
const mulPay = story(MUL, 'pay', (rng, { choices }) => {
  const rate = cents(rng.int(28, 48) * 50), h = dec(rng.int(3, 9) * 10 + 5, 1)
  const prompt = `You earn ${moneyLabel(rate)} an hour. On Saturday you worked ${decLabel(h)} hours. How much did you earn that day?`
  return opItem(rng, choices, MUL, prompt, rate, '×', h, true)
}, item => answerFor(item, decMul(moneyIn(item.prompt)[0], numberAfter(item.prompt, /worked ([\d.]+) hours/))))

/** A price in 20-cent steps times quarter yards, so the cost is in whole cents: $6.40 × 1.75 = $11.20. */
const YARDS = ['1.25', '1.5', '1.75', '2.25', '2.5', '2.75', '3.5']
const mulFabric = story(MUL, 'fabric', (rng, { choices }) => {
  const price = cents(rng.int(15, 60) * 20), y = decimalsIn(rng.pick(YARDS))[0]
  const prompt = `Fabric costs ${moneyLabel(price)} a yard. You buy ${decLabel(y)} yards. How much do you pay?`
  return opItem(rng, choices, MUL, prompt, price, '×', y, true)
}, item => answerFor(item, decMul(moneyIn(item.prompt)[0], numberAfter(item.prompt, /buy ([\d.]+) yards/))))

/** Decimal × whole (never 10, which is the power-of-ten case). */
const GALLONS = [6, 7, 8, 9, 11, 12, 13, 14, 15]
const mulGas = story(MUL, 'gas', (rng, { choices }) => {
  const price = cents(rng.int(28, 47) * 10 + 9), g = dec(rng.pick(GALLONS), 0)
  const prompt = `Gas costs ${moneyLabel(price)} a gallon. You pump ${decLabel(g)} gallons. How much do you pay?`
  return opItem(rng, choices, MUL, prompt, price, '×', g, true)
}, item => answerFor(item, decMul(moneyIn(item.prompt)[0], numberAfter(item.prompt, /pump (\d+) gallons/))))

/** × 10 or × 100. */
const mulBulk = story(MUL, 'bulk', (rng, { choices }) => {
  const each = cents(rng.int(1, 4) * 100 + rng.pick([29, 49, 59, 79, 95, 99, 25, 75])), k = dec(rng.pick([10, 100]), 0)
  const prompt = `Work gloves cost ${moneyLabel(each)} a pair. Your company orders ${decLabel(k)} pairs. What is the total cost?`
  return opItem(rng, choices, MUL, prompt, each, '×', k, true)
}, item => answerFor(item, decMul(moneyIn(item.prompt)[0], numberAfter(item.prompt, /orders (\d+) pairs/))))

// ---------- dec-divide ----------

const DIV = 'dec-divide'

/** Item, one of it, and the most whole dollars one costs: a battery or a drink is $1.00–$1.99, a bulb up to $4.99. */
const PACKS = [['light bulbs', 'bulb', 4], ['batteries', 'battery', 1], ['sports drinks', 'drink', 1]] as const
/** Unit price: money ÷ whole, built from a store price for one. */
const divUnitPrice = story(DIV, 'unitprice', (rng, { choices }) => {
  const [many, one, top] = rng.pick([...PACKS])
  const each = shelfPrice(rng, 1, top), k = rng.pick([2, 3, 4, 6, 8, 12])
  const prompt = `A pack of ${k} ${many} costs ${moneyLabel(cents(each * k))}. What does each ${one} cost?`
  return opItem(rng, choices, DIV, prompt, cents(each * k), '÷', dec(k, 0), true)
}, item => answerFor(item, decDiv(moneyIn(item.prompt)[0], numberAfter(item.prompt, /pack of (\d+)/), 6)!))

/** Decimal ÷ decimal with a whole-number answer: 7.5 yards in 1.25-yard panels. */
const PANEL = ['0.75', '1.25', '1.5', '1.75', '2.25', '2.5']
const divPanels = story(DIV, 'panels', (rng, { choices }) => {
  const piece = decimalsIn(rng.pick(PANEL))[0], total = decMul(piece, dec(rng.int(2, 8), 0))
  const prompt = `You have ${decLabel(total)} yards of fabric. Each curtain panel takes ${decLabel(piece)} ${decCmp(piece, dec(1, 0)) < 0 ? 'yard' : 'yards'}. How many panels can you make?`
  return opItem(rng, choices, DIV, prompt, total, '÷', piece, false)
}, item => { const [a, b] = decimalsIn(item.prompt); return answerFor(item, decDiv(a, b, 6)!) })

/** Money ÷ money: what you paid ÷ the price a gallon. */
const divGas = story(DIV, 'gas', (rng, { choices }) => {
  const price = rng.int(28, 47) * 10 + 9, g = rng.pick(GALLONS)
  const prompt = `You paid ${moneyLabel(cents(price * g))} for gas at ${moneyLabel(cents(price))} a gallon. How many gallons did you buy?`
  return opItem(rng, choices, DIV, prompt, cents(price * g), '÷', cents(price), false)
}, item => { const [a, b] = moneyIn(item.prompt); return answerFor(item, decDiv(a, b, 6)!) })

// ---------- dec-frac-convert ----------

const CONVERT = 'dec-frac-convert'

const properFrac = (rng: Rng, dens: number[]): Frac => { const d = rng.pick(dens); return { whole: 0, num: coprimeNum(rng, d), den: d } }

/** Independent: n/d as a decimal by long division on whole numbers (3 places at most). */
function divideOut(text: string): Dec {
  const [n, d] = text.split('/').map(Number)
  for (let p = 0; p <= 3; p++) if ((n * 10 ** p) % d === 0) return dec((n * 10 ** p) / d, p)
  throw new Error(`${text} does not end within 3 places`)
}

/**
 * Fraction to decimal: typed, or multiple choice with the usual slips (toDecWrongs). `spoken`: the prompt as read aloud,
 * when it differs (a fraction of a unit is said "three fourths of a pound", not "three fourths pound").
 */
function toDecItem(rng: Rng, n: ChoiceCount, prompt: string, f: Frac, spoken = prompt): Made {
  const v = fracToDec(f, 3)!
  const wrongs: DecWrong[] = toDecWrongs(f)
  const b = { ...base(CONVERT, prompt), speak: speakMath(spoken) }
  return rng.next() < 0.5 ? decTypedMade(b, v) : decChoiceMade(b, rng, v, wrongs, n)
}
const solveToDec = (item: Item): string => answerFor(item, divideOut(/(\d+\/\d+)/.exec(item.prompt)![1]))

const convertDeli = story(CONVERT, 'deli', (rng, { choices }) => {
  const f = properFrac(rng, [2, 4, 8])
  const say = (unit: string) => `You ask the deli for ${fracText(f)} ${unit} of ham. The scale shows decimals. What should the scale read?`
  return toDecItem(rng, choices, say('pound'), f, say('of a pound'))
}, solveToDec)

const convertDrill = story(CONVERT, 'drill', (rng, { choices }) => {
  const f = properFrac(rng, [4, 8])
  const say = (unit: string) => `A drill bit is marked ${fracText(f)} ${unit}. Your digital caliper shows decimals. What should the caliper read, in inches?`
  return toDecItem(rng, choices, say('inch'), f, say('of an inch'))
}, solveToDec)

/** Decimal to fraction, typed: 0.75 hour of overtime -> 3/4. */
const convertTimeCard = story(CONVERT, 'timecard', rng => {
  const f = properFrac(rng, [2, 4, 5, 10])
  const prompt = `Your time card shows ${decLabel(fracToDec(f, 3)!)} hour of overtime. What fraction of an hour is that?`
  return { ...base(CONVERT, prompt), speak: speakMath(prompt), answer: { kind: 'fraction', value: f } }
}, item => {
  const x = decimalsIn(item.prompt)[0]
  const g = gcd(x.units, 10 ** x.places)
  return `${x.units / g}/${10 ** x.places / g}`
})

/** Every decimal word template, at least three stories per decimal skill. */
export const DECIMAL_WORD_TEMPLATES: ItemTemplate[] = [
  meaningDeli, meaningPackage, meaningPump,
  compareDeli, compareRoutes, compareFabric,
  roundGas, roundTimeCard, roundTrip,
  addDeli, subFabric, addHours, subBalance,
  mulPay, mulFabric, mulGas, mulBulk,
  divUnitPrice, divPanels, divGas,
  convertDeli, convertDrill, convertTimeCard,
]
