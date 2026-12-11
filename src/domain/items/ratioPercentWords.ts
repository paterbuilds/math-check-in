import type { Rng } from '../rng'
import type { Dec, Frac, Item, RatioPctOperands } from '../types'
import type { DecWrong } from './decimalCommon'
import { gcd } from '../math'
import { centsOf, dec, decAdd, decCmp, decDiv, decEq, decLabel, decMul, decShift, decSub, moneyLabel } from '../decimals'
import { speakMath } from '../speakMath'
import type { ChoiceCount, ItemTemplate } from './generator'
import { buildChoices, choiceIdFor } from './distractors'
import { decChoiceMade, decOpWrongs, decTypedMade, decimalsIn, placesOf } from './decimalCommon'
import { capital } from './decimalBasics'
import { choiceWithValue, fracChoiceMade } from './fractionCommon'
import { keep, partWholeWrongs, proportionWrongs, rateWrongs } from './ratios'
import {
  aOrAn, answerFor, appCase, appOperands, appWrongs, benchmarkWrongs, changeNewWrongs, changePctWrongs, decToPctWrongs,
  findPctWrongs, findWholeWrongs, moneyItem, outOf100Wrongs, pctItem, pctLabel, pctOf, pctOfWrongs, pctToDecWrongs,
  pctToFracWrongs, yearsText,
} from './percent'
import type { AppCase, Base } from './percent'
import { typedMade } from './wholeOpsCommon'
import type { Made } from './wholeOpsCommon'

/**
 * Adult-context story problems for the nine ratio and percent skills (Stage 3 design §4, §7.2): paint, concrete and
 * cleaner mixes, a work crew, pay rates, gas mileage, price per ounce, recipe scaling, map and blueprint scale, surveys,
 * savings, loans, sales tax, tips, discounts, rent and a raise. Every template is format 'word' with id
 * `${skillId}.story.<name>` and needs no picture. Money is always written $d.cc; ratios are written "2 to 3" in words.
 * Wrong choices come from the same tagged builders as the non-word templates (ratios.ts, percent.ts), and every item
 * with a number answer carries ratioPctOperands, so a typed wrong answer gets the tag of the matching choice (spec §10).
 * pct-applications and pct-change have the calculator on, so their numbers are realistic rather than mental-math
 * friendly; every amount is still exact (whole cents), never rounded. Each solve() re-reads the numbers from the prompt.
 */

function story(skillId: string, name: string, make: ItemTemplate['make'], solve: ItemTemplate['solve']): ItemTemplate {
  return { id: `${skillId}.story.${name}`, skillId, format: 'word', make, solve }
}

const base = (skillId: string, prompt: string, ratioPctOperands?: RatioPctOperands): Base & { format: 'word' } =>
  ({ skillId, format: 'word', prompt, ...(ratioPctOperands ? { ratioPctOperands } : {}) })

const W = (n: number): Dec => dec(n, 0)
const $c = (cents: number): Dec => dec(cents, 2)
/** "1 can", "3 cans". */
const count = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`
/** Every "$12.35" in a text, as dollars with 2 places. */
const moneyIn = (text: string): Dec[] => (text.match(/\$\d[\d,]*\.\d{2}/g) ?? []).map(s => decimalsIn(s)[0])
/** Every number in a text that is not money. */
const plainIn = (text: string): Dec[] => decimalsIn(text.replace(/\$\d[\d,]*\.\d{2}/g, ''))
/** The number just before a "%". */
const percentIn = (text: string): Dec => decimalsIn(/([\d.]+)%/.exec(text)![1])[0]
/** x ÷ y exactly (solve() only). */
const div = (x: Dec, y: Dec): Dec => decDiv(x, y, 6)!

/**
 * A story's wrong choices without the ones a reader rules out at a glance: ten times the answer or more (4,500 miles
 * apart, $13,000.00 of a $650.00 rent). Typed, they still classify by their tag (the classifier keeps the full list).
 */
const plausible = (right: Dec, ws: DecWrong[]): DecWrong[] => ws.filter(w => decCmp(w.value, decShift(right, 1)) < 0 || w.error === 'concept')

/** solve() answer for a fraction item: the fraction typed, or the id of the choice worth it. */
function fracAnswer(item: Item, num: number, den: number): string {
  const g = gcd(num, den)
  const v: Frac = { whole: 0, num: num / g, den: den / g }
  return item.answer.kind === 'choice' ? choiceWithValue(item, v) : `${v.num}/${v.den}`
}

// ---------- ratio-meaning ----------

const MEANING = 'ratio-meaning'

/** Simplest-form ratios, both terms 1–5 and different. */
const MIX_RATIOS: [number, number][] = [[1, 2], [1, 3], [2, 3], [3, 4], [1, 4], [2, 5], [3, 5]]

/** Paint mixed a : b; what fraction of the mix is one colour (part to whole; part to part is the trap). */
const meaningPaint = story(MEANING, 'paint', (rng, { choices }) => {
  let [a, b] = rng.pick(MIX_RATIOS)
  if (rng.next() < 0.5) [a, b] = [b, a]
  const [c1, c2] = rng.shuffle(['blue', 'white', 'gray', 'green']).slice(0, 2)
  const firstAsked = rng.next() < 0.5
  const [part, other] = firstAsked ? [a, b] : [b, a]
  const prompt = `A painter mixes ${count(a, 'can', 'cans')} of ${c1} paint for every ${count(b, 'can', 'cans')} of ${c2} paint. What fraction of the mixed paint is ${firstAsked ? c1 : c2}?`
  const b0 = base(MEANING, prompt, { kind: 'partWhole', part, other })
  const right: Frac = { whole: 0, num: part, den: a + b }
  if (rng.next() < 0.5) return { ...b0, speak: speakMath(prompt), answer: { kind: 'fraction', value: right } }
  return fracChoiceMade(b0, rng, right, partWholeWrongs(part, other), choices)
}, item => {
  const m = /mixes (\d+) cans? of (\w+) paint for every (\d+) cans? of (\w+) paint\. What fraction of the mixed paint is (\w+)\?/.exec(item.prompt)!
  const [a, b] = [Number(m[1]), Number(m[3])]
  return fracAnswer(item, m[5] === m[2] ? a : b, a + b)
})

const CREWS: { lead: string; one: string; two: string }[] = [
  { lead: 'A moving crew has', one: 'drivers', two: 'packers' },
  { lead: 'A restaurant shift has', one: 'cooks', two: 'servers' },
  { lead: 'A warehouse team has', one: 'forklift drivers', two: 'pickers' },
]

/**
 * "A moving crew has 4 drivers and 6 packers. Which ratio compares drivers to packers?" Multiple choice only: which
 * ratio is picked is the diagnosis. Upside down, and either part to the whole crew, are concept. Any ratio equal to the
 * right one is never a wrong choice.
 */
const meaningCrew = story(MEANING, 'crew', (rng, { choices }) => {
  const c = rng.pick(CREWS)
  const [a, b] = rng.pick(MIX_RATIOS.filter(([p, q]) => p + q <= 7))
  const g = rng.int(1, 3)
  let [x, y] = [a * g, b * g]
  if (rng.next() < 0.5) [x, y] = [y, x]
  const right: [number, number] = g > 1 && rng.next() < 0.5 ? [x / g, y / g] : [x, y]
  const id = ([p, q]: [number, number]): string => `r${p}-${q}`
  const label = ([p, q]: [number, number]): string => `${p} to ${q}`
  const wrongs: [number, number][] = [[right[1], right[0]], [x, x + y], [y, x + y]]
  const picked = rng.shuffle(wrongs.filter(([p, q]) => p * y !== q * x)).slice(0, choices - 1)
  const prompt = `${c.lead} ${x} ${c.one} and ${y} ${c.two}. Which ratio compares ${c.one} to ${c.two}?`
  const all = [{ id: id(right), label: label(right) }, ...picked.map(w => ({ id: id(w), label: label(w), error: 'concept' as const }))]
  return { ...base(MEANING, prompt), speak: speakMath(prompt), answer: { kind: 'choice', choiceId: id(right) }, choices: rng.shuffle(all) }
}, item => {
  const [x, y] = plainIn(item.prompt).map(d => d.units)
  return item.choices!.find(c => { const m = /^(\d+) to (\d+)$/.exec(c.label)!; return Number(m[1]) * y === Number(m[2]) * x })!.id
})

const MIXES: { lead: string; one: [string, string]; two: [string, string]; ratios: [number, number][] }[] = [
  { lead: 'A concrete mix uses', one: ['bag of cement', 'bags of cement'], two: ['bag of sand', 'bags of sand'], ratios: [[1, 2], [1, 3], [2, 5]] },
  { lead: 'A diner makes coffee with', one: ['scoop of grounds', 'scoops of grounds'], two: ['cup of water', 'cups of water'], ratios: [[1, 2], [2, 3], [1, 3]] },
  { lead: 'The label says to mix', one: ['cap of cleaner', 'caps of cleaner'], two: ['gallon of water', 'gallons of water'], ratios: [[1, 2], [1, 4], [2, 3]] },
]

/** A whole-number multiple of a mix: "How many bags of sand go with 8 bags of cement?" Typed (a whole number) or choices. */
const meaningMix = story(MEANING, 'mix', (rng, { choices }) => {
  const mix = rng.pick(MIXES)
  const [a, b] = rng.pick(mix.ratios)
  const k = rng.int(2, 8)
  const askTwo = rng.next() < 0.6
  const [own, other] = askTwo ? [a, b] : [b, a]
  const known = own * k, answer = other * k
  const noun = (pair: [string, string], n: number): string => count(n, pair[0], pair[1])
  const prompt = `${mix.lead} ${noun(mix.one, a)} for every ${noun(mix.two, b)}. How many ${askTwo ? mix.two[1] : mix.one[1]} go with ${noun(askTwo ? mix.one : mix.two, known)}?`
  const ratioPctOperands: RatioPctOperands = { kind: 'proportion', a: W(own), b: W(other), c: W(known) }
  if (rng.next() < 0.5) return typedMade(MEANING, 'word', prompt, speakMath(prompt), answer, { ratioPctOperands })
  // As in the ratio table: the concept wrongs only, whole numbers only.
  const wrongs = keep(proportionWrongs(W(own), W(other), W(known)).filter(w => w.error === 'concept'), 0).map(w => ({ value: w.value.units, error: w.error }))
  return { ...base(MEANING, prompt, ratioPctOperands), speak: speakMath(prompt), answer: { kind: 'choice', choiceId: choiceIdFor(answer) }, choices: buildChoices(rng, answer, wrongs, choices) }
}, item => {
  const [a, b, c] = plainIn(item.prompt).map(d => d.units)
  const mix = MIXES.find(x => item.prompt.startsWith(x.lead))!
  const askTwo = item.prompt.includes(`How many ${mix.two[1]}`)
  const v = askTwo ? (c * b) / a : (c * a) / b
  return item.answer.kind === 'choice' ? choiceIdFor(v) : String(v)
})

// ---------- unit-rate ----------

const RATE = 'unit-rate'

/**
 * total ÷ amount, half typed, half choices: the wrong-way division (rateWrongs) and decOpWrongs, as in the symbolic
 * rate items. decOperands and ratioPctOperands hold the numbers as written (money with 2 places). Not offered, though
 * typed they still classify (wholeNumberThinking, concept): on money the point-ignored quotient ($3.84 ÷ 24 as 384 ÷ 24 =
 * $16.00 an ounce), the two numbers multiplied ($17,152.00 an hour) and ten times the rate ($150.00 an hour), which
 * no one would pick in a story.
 */
function rateMade(rng: Rng, n: ChoiceCount, prompt: string, total: Dec, amount: Dec, money: boolean): Made {
  const rate = div(total, amount)
  const b0 = { ...base(RATE, prompt, { kind: 'rate', total, amount }), decOperands: { a: total, b: amount, op: '÷' as const } }
  if (rng.next() < 0.5) return money ? { ...b0, speak: speakMath(prompt), answer: { kind: 'money', cents: centsOf(rate) } } : decTypedMade(b0, rate)
  const wrongs = keep(plausible(rate, [...rateWrongs(total, amount), ...decOpWrongs(total, amount, '÷').filter(w => w.error !== 'concept' && !(money && w.error === 'wholeNumberThinking'))]), money ? 2 : 3)
  return decChoiceMade(b0, rng, rate, wrongs, n, money ? moneyLabel : decLabel, money ? 2 : 0)
}

/** Friendly divisors for the unit-rate stories (no calculator): hours worked, gallons used, ounces in a package. */
export const RATE_DIVISORS = { hours: [10, 20, 25, 30, 40], gallons: [5, 10, 12, 15], ounces: [10, 12, 16, 20] }

/** "Your paycheck shows $600.00 for 40 hours of work. What is your pay per hour?" */
const ratePay = story(RATE, 'paycheck', (rng, { choices }) => {
  const hours = rng.pick(RATE_DIVISORS.hours), cents = rng.int(14, 22) * 100 + rng.pick([0, 0, 50]) // $14.00 to $22.50 an hour
  const prompt = `Your paycheck shows ${moneyLabel($c(cents * hours))} for ${hours} hours of work. What is your pay per hour?`
  return rateMade(rng, choices, prompt, $c(cents * hours), W(hours), true)
}, item => answerFor(item, div(moneyIn(item.prompt)[0], plainIn(item.prompt)[0])))

/** "On a road trip you drive 420 miles and use 15 gallons of gas. How many miles per gallon is that?" */
const rateMileage = story(RATE, 'mileage', (rng, { choices }) => {
  // Whole miles and a friendly number of gallons: 300 ÷ 12 = 25.
  const gallons = rng.pick(RATE_DIVISORS.gallons)
  const mpg = W(rng.pick([20, 22, 24, 25, 28, 30, 32, 35]))
  const miles = decMul(mpg, W(gallons))
  const prompt = `On a road trip you drive ${decLabel(miles)} miles and use ${gallons} gallons of gas. How many miles per gallon is that?`
  return rateMade(rng, choices, prompt, miles, W(gallons), false)
}, item => { const [miles, gallons] = plainIn(item.prompt); return answerFor(item, div(miles, gallons)) })

/** Sizes from RATE_DIVISORS.ounces; prices per ounce in 5-cent steps, so the total divides out simply. */
const JARS: { what: string; sizes: number[]; cents: [number, number] }[] = [
  { what: 'jar of salsa', sizes: [12, 16], cents: [10, 25] },
  { what: 'box of cereal', sizes: [10, 12, 16, 20], cents: [15, 30] },
  { what: 'bottle of olive oil', sizes: [12, 16, 20], cents: [20, 40] },
  { what: 'bag of coffee', sizes: [10, 12, 16], cents: [40, 70] },
]

/** "A 16-ounce jar of salsa costs $3.20. What is the price per ounce?" The answer is whole cents. */
const rateOunce = story(RATE, 'ounce', (rng, { choices }) => {
  const j = rng.pick(JARS)
  const size = rng.pick(j.sizes), each = 5 * rng.int(Math.ceil(j.cents[0] / 5), Math.floor(j.cents[1] / 5))
  const prompt = `${capital(aOrAn(W(size)))} ${size}-ounce ${j.what} costs ${moneyLabel($c(each * size))}. What is the price per ounce?`
  return rateMade(rng, choices, prompt, $c(each * size), W(size), true)
}, item => answerFor(item, div(moneyIn(item.prompt)[0], plainIn(item.prompt)[0])))

// ---------- proportion ----------

const PROPORTION = 'proportion'

/** a : b = c : x, typed or choices (proportionWrongs); x has at most 2 places. */
function proportionMade(rng: Rng, n: ChoiceCount, prompt: string, a: number, b: number, c: number): Made {
  const x = div(decMul(W(b), W(c)), W(a))
  const b0 = base(PROPORTION, prompt, { kind: 'proportion', a: W(a), b: W(b), c: W(c) })
  if (rng.next() < 0.5) return decTypedMade(b0, x)
  return decChoiceMade(b0, rng, x, keep(plausible(x, proportionWrongs(W(a), W(b), W(c))), 2), n)
}

/**
 * a from as, b from bs, c from cs (lo to hi), with c ≠ a, a ≠ b and ok(a, b), whose answer b × c ÷ a is a whole number
 * of 1/perUnit (perUnit 4: quarter cups; 2: halves).
 */
function terms(rng: Rng, as: number[], bs: number[], cs: [number, number], perUnit: number, ok = (_a: number, _b: number): boolean => true): [number, number, number] {
  for (;;) {
    const a = rng.pick(as), b = rng.pick(bs), c = rng.int(cs[0], cs[1])
    if (c === a || a === b || !ok(a, b) || (b * c * perUnit) % a !== 0) continue
    return [a, b, c]
  }
}

const RECIPES: [string, string, string][] = [
  ['chili', 'cups of beans', 'cup of beans'], ['soup', 'cups of broth', 'cup of broth'], ['pancake', 'cups of flour', 'cup of flour'],
  ['rice', 'cups of rice', 'cup of rice'],
]

/** "A chili recipe makes 4 servings with 3 cups of beans. How many cups of beans do you need for 10 servings?" */
const proportionRecipe = story(PROPORTION, 'recipe', (rng, { choices }) => {
  const [dish, cups, cup] = rng.pick(RECIPES)
  // Quarter cups, and less than a cup a serving.
  const [a, b, c] = terms(rng, [2, 4, 6, 8], [1, 2, 3, 4, 5, 6], [3, 16], 4, (x, y) => y < x)
  const prompt = `A ${dish} recipe makes ${a} servings with ${b} ${b === 1 ? cup : cups}. How many ${cups} do you need for ${c} servings?`
  return proportionMade(rng, choices, prompt, a, b, c)
}, item => { const [a, b, c] = plainIn(item.prompt); return answerFor(item, div(decMul(b, c), a)) })

/**
 * Map scale (2 inches stand for 15 miles) or blueprint scale (1 inch stands for 4 feet); the answer has at most 1 place.
 */
const proportionScale = story(PROPORTION, 'scale', (rng, { choices }) => {
  const map = rng.next() < 0.6
  const [a, b, c] = map ? terms(rng, [1, 2, 2, 4], [5, 10, 15, 20, 25, 30, 40, 50], [3, 12], 2) : terms(rng, [1, 2], [3, 4, 5, 6, 8], [3, 15], 2)
  const inches = (n: number): string => count(n, 'inch', 'inches')
  const verb = a === 1 ? 'stands' : 'stand'
  const prompt = map
    ? `On a map, ${inches(a)} ${verb} for ${b} miles. Two towns are ${c} inches apart on the map. How many miles apart are the towns?`
    : `On a blueprint, ${inches(a)} ${verb} for ${b} feet. A wall is ${c} inches long on the blueprint. How many feet long is the real wall?`
  return proportionMade(rng, choices, prompt, a, b, c)
}, item => { const [a, b, c] = plainIn(item.prompt); return answerFor(item, div(decMul(b, c), a)) })

/** "A crew paints 3 rooms in 8 hours. At the same rate, how many hours will 6 rooms take?" Half hours at most. */
const proportionCrew = story(PROPORTION, 'crew', (rng, { choices }) => {
  const [a, b, c] = terms(rng, [2, 3, 4, 5], [3, 4, 5, 6, 7, 8, 9, 10, 11, 12], [2, 12], 2)
  const prompt = `A crew paints ${a} rooms in ${b} hours. At the same rate, how many hours will ${c} rooms take?`
  return proportionMade(rng, choices, prompt, a, b, c)
}, item => { const [a, b, c] = plainIn(item.prompt); return answerFor(item, div(decMul(b, c), a)) })

// ---------- pct-meaning ----------

const PCT_MEANING = 'pct-meaning'

const SURVEYS: [string, string][] = [
  ['customers', 'paid with cash'], ['workers', 'drive to work'], ['shoppers', 'used a coupon'], ['renters', 'have a pet'],
]

/** "In a survey of 100 customers, 35 paid with cash. What percent of the customers paid with cash?" */
const pctSurvey = story(PCT_MEANING, 'survey', (rng, { choices }) => {
  const [who, did] = rng.pick(SURVEYS)
  const k = rng.int(2, 98)
  const prompt = `In a survey of 100 ${who}, ${k} ${did}. What percent of the ${who} ${did}?`
  return pctItem(rng, base(PCT_MEANING, prompt, { kind: 'outOf100', k }), W(k), outOf100Wrongs(k), choices)
}, item => answerFor(item, plainIn(item.prompt)[1]))

/** The everyday amounts a story can use (not "all"), with their percents. */
const AMOUNTS: [string, number][] = [['half', 50], ['a quarter', 25], ['three quarters', 75], ['a tenth', 10], ['a fifth', 20]]

/** "You put a quarter of your paycheck into savings. What percent of your paycheck is that?" */
const pctBenchmark = story(PCT_MEANING, 'benchmark', (rng, { choices }) => {
  const [words, pct] = rng.pick(AMOUNTS)
  const prompt = rng.next() < 0.5
    ? `You put ${words} of your paycheck into savings. What percent of your paycheck is that?`
    : `You have paid off ${words} of your car loan. What percent of the loan have you paid off?`
  // Not 34% for three quarters: the digits run together only when the amount is written as 3/4.
  return pctItem(rng, base(PCT_MEANING, prompt, { kind: 'benchmark', pct }), W(pct), benchmarkWrongs(pct).filter(w => w.error !== 'wholeNumberThinking'), choices)
}, item => answerFor(item, W(AMOUNTS.find(([w]) => new RegExp(`(put|off) ${w} of`).test(item.prompt))![1])))

/**
 * "Sales tax here is 7%. What does that mean?" Multiple choice only (as the symbolic "What does 35% mean?"): $7.00 on
 * every $100.00 is right; on every $1,000.00 (and on every $10.00 under 10%) is placeValue; $1.00 on every $7.00 and
 * $100.00 on every $7.00 (upside down) are concept. A wrong choice worth p/100 is never offered.
 */
const pctMeans = story(PCT_MEANING, 'means', (rng, { choices }) => {
  const tax = rng.next() < 0.5
  const p = tax ? rng.int(5, 9) : rng.pick([15, 20, 25, 30, 40, 50]) // not 10%: $1.00 on every $10.00 would be right too
  const $ = (n: number): string => moneyLabel(W(n))
  const label = (x: number, y: number): string => (tax ? `Pay ${$(x)} in tax on every ${$(y)} you spend` : `Save ${$(x)} on every ${$(y)} of the price`)
  const prompt = tax ? `Sales tax here is ${p}%. What does that mean?` : `A store sign says ${p}% off. What does that mean?`
  const cands: { a: number; b: number; error: 'placeValue' | 'concept' }[] = [
    ...(p < 10 ? [{ a: p, b: 10, error: 'placeValue' as const }] : []),
    { a: p, b: 1000, error: 'placeValue' }, { a: 1, b: p, error: 'concept' }, { a: 100, b: p, error: 'concept' },
  ]
  const wrongs = cands.filter(x => x.a * 100 !== p * x.b).map(x => ({ id: `per${x.a}-${x.b}`, label: label(x.a, x.b), error: x.error }))
  const right = { id: `per${p}-100`, label: label(p, 100) }
  return { ...base(PCT_MEANING, prompt), speak: speakMath(prompt), answer: { kind: 'choice', choiceId: right.id }, choices: rng.shuffle([right, ...rng.shuffle(wrongs).slice(0, choices - 1)]) }
}, item => {
  const p = percentIn(item.prompt).units
  return item.choices!.find(c => { const [x, y] = moneyIn(c.label); return x.units * 100 === p * y.units })!.id
})

// ---------- pct-convert ----------

const CONVERT = 'pct-convert'

/** "Your savings account pays 2.5% interest a year. A bank form asks for the rate as a decimal. What do you write?" */
const convertRate = story(CONVERT, 'rate', (rng, { choices }) => {
  const savings = rng.next() < 0.5
  const p = savings ? decimalsIn(rng.pick(['1.5', '2', '2.5', '3', '3.5', '4', '4.5', '5']))[0] : decimalsIn(rng.pick(['5', '5.5', '6', '6.5', '7', '7.5', '8', '8.5', '9']))[0]
  const prompt = savings
    ? `Your savings account pays ${pctLabel(p)} interest a year. A bank form asks for the rate as a decimal. What do you write?`
    : `Sales tax is ${pctLabel(p)}. A spreadsheet at work needs the tax rate as a decimal. What decimal do you type?`
  const b0 = base(CONVERT, prompt, { kind: 'toDec', p })
  const x = decShift(p, -2)
  if (rng.next() < 0.5) return decTypedMade(b0, x)
  return decChoiceMade(b0, rng, x, keep(pctToDecWrongs(p), 3), choices)
}, item => answerFor(item, div(percentIn(item.prompt), W(100))))

/** "A spreadsheet shows a discount rate of 0.15. What percent off is that?" */
const convertSheet = story(CONVERT, 'sheet', (rng, { choices }) => {
  const loan = rng.next() < 0.5
  const q = loan ? decimalsIn(rng.pick(['4.5', '5', '5.5', '6', '6.5', '7', '7.5', '8']))[0] : decimalsIn(rng.pick(['10', '15', '20', '25', '30', '40', '12.5', '35']))[0]
  const x = decLabel(decShift(q, -2))
  const prompt = loan
    ? `A loan form lists the yearly interest rate as ${x}. What percent is that?`
    : `A store spreadsheet lists a discount rate of ${x}. What percent off is that?`
  return pctItem(rng, base(CONVERT, prompt, { kind: 'toPct', p: q }), q, decToPctWrongs(q), choices)
}, item => answerFor(item, decMul(plainIn(item.prompt)[0], W(100))))

/** "A sign says 25% off. What fraction of the price comes off?" A fraction in lowest terms. */
const convertSign = story(CONVERT, 'fraction', (rng, { choices }) => {
  const sale = rng.next() < 0.5
  // Not 50%: half has too few honest wrong fractions under 1.
  const p = W(sale ? rng.pick([10, 20, 25, 30, 40, 75]) : rng.pick([20, 25, 30, 40]))
  const prompt = sale
    ? `A store sign says ${pctLabel(p)} off. What fraction of the price comes off?`
    : `Rent takes ${pctLabel(p)} of your take-home pay. What fraction of your take-home pay is that?`
  const b0 = base(CONVERT, prompt, { kind: 'toFrac', p })
  const g = gcd(p.units, 100)
  const right: Frac = { whole: 0, num: p.units / g, den: 100 / g }
  if (rng.next() < 0.5) return { ...b0, speak: speakMath(prompt), answer: { kind: 'fraction', value: right } }
  // A fraction of the price is less than 1: no "1" for 10% off or "2 1/2" for 25%.
  return fracChoiceMade(b0, rng, right, pctToFracWrongs(p).filter(w => w.value.whole === 0 && w.value.num < w.value.den), choices)
}, item => fracAnswer(item, percentIn(item.prompt).units, 100))

// ---------- pct-of-number (no calculator) ----------

const OF = 'pct-of-number'

/** p% of a money amount: typed money or money choices (pctOfWrongs). */
const moneyOf = (rng: Rng, n: ChoiceCount, prompt: string, p: Dec, whole: Dec): Made =>
  moneyItem(rng, base(OF, prompt, { kind: 'pctOf', p, whole }), pctOf(p, whole), plausible(pctOf(p, whole), pctOfWrongs(p, whole)), n)

/** A percent and a whole number of dollars (whole in `steps` of `step` dollars) whose part ends in .00 or .50. */
function easyMoney(rng: Rng, ps: number[], lo: number, hi: number, step: number): { p: Dec; whole: Dec } {
  for (;;) {
    const p = W(rng.pick(ps)), whole = $c(rng.int(lo / step, hi / step) * step * 100)
    if (centsOf(pctOf(p, whole)) % 50 === 0) return { p, whole }
  }
}

/** "Your paycheck is $850.00. You put 10% of it into savings. How much do you save?" */
const ofSavings = story(OF, 'savings', (rng, { choices }) => {
  const { p, whole } = easyMoney(rng, [5, 10, 15, 20, 25], 400, 1500, 50)
  return moneyOf(rng, choices, `Your paycheck is ${moneyLabel(whole)}. You put ${pctLabel(p)} of it into savings. How much do you save?`, p, whole)
}, item => answerFor(item, pctOf(percentIn(item.prompt), moneyIn(item.prompt)[0])))

/** "Your rent is $1,200.00 a month. Your roommate pays 40% of it. How much does your roommate pay?" */
const ofRent = story(OF, 'rent', (rng, { choices }) => {
  const { p, whole } = easyMoney(rng, [20, 25, 30, 40, 50, 60], 600, 2000, 50)
  return moneyOf(rng, choices, `Your rent is ${moneyLabel(whole)} a month. Your roommate pays ${pctLabel(p)} of it. How much does your roommate pay?`, p, whole)
}, item => answerFor(item, pctOf(percentIn(item.prompt), moneyIn(item.prompt)[0])))

/** "A truck brings 240 boxes, and 15% of them are for your store. How many boxes are for your store?" A whole number. */
const ofBoxes = story(OF, 'boxes', (rng, { choices }) => {
  for (;;) {
    const p = W(rng.pick([5, 10, 15, 20, 25, 30, 40, 50, 75])), whole = W(rng.int(2, 20) * 20)
    const right = pctOf(p, whole)
    if (placesOf(right) > 0) continue
    const prompt = `A truck brings ${whole.units} boxes, and ${pctLabel(p)} of them are for your store. How many boxes are for your store?`
    const b0 = base(OF, prompt, { kind: 'pctOf', p, whole })
    // Whole boxes only among the choices.
    return rng.next() < 0.5 ? decTypedMade(b0, right) : decChoiceMade(b0, rng, right, keep(plausible(right, pctOfWrongs(p, whole)), 0), choices)
  }
}, item => answerFor(item, pctOf(percentIn(item.prompt), plainIn(item.prompt.replace(/[\d.]+%/, ''))[0])))

// ---------- pct-find ----------

const FIND = 'pct-find'

/** "Your grocery budget is $240.00. You spent $60.00 of it on meat. What percent of the budget did you spend?" No calculator: whole dollars. */
const findBudget = story(FIND, 'budget', (rng, { choices }) => {
  for (;;) {
    const q = W(rng.pick([10, 20, 25, 40, 50, 75]))
    const whole = $c(rng.int(4, 30) * 1000) // $40.00 to $300.00
    const part = pctOf(q, whole)
    if (centsOf(part) % 100 !== 0) continue
    const [what, on] = rng.pick([['grocery', 'meat'], ['monthly fun', 'movies'], ['gas', 'one trip'], ['clothing', 'work shoes']])
    const prompt = `Your ${what} budget is ${moneyLabel(whole)}. You spent ${moneyLabel(part)} of it on ${on}. What percent of the budget did you spend?`
    return pctItem(rng, base(FIND, prompt, { kind: 'findPct', part: $c(centsOf(part)), whole }), q, findPctWrongs(part, whole), choices)
  }
}, item => { const [whole, part] = moneyIn(item.prompt); return answerFor(item, div(decShift(part, 2), whole)) })

/** "You pay a 25% deposit of $60.00 to hold a couch. What is the full price of the couch?" */
const findDeposit = story(FIND, 'deposit', (rng, { choices }) => {
  for (;;) {
    const q = W(rng.pick([10, 20, 25, 40, 50]))
    const whole = $c(rng.int(4, 24) * 5000) // $200.00 to $1,200.00, in $50.00 steps
    const part = pctOf(q, whole)
    if (centsOf(part) % 100 !== 0) continue // no calculator: a whole-dollar deposit
    const thing = rng.pick(['couch', 'refrigerator', 'washing machine', 'bed frame'])
    const prompt = `You pay ${aOrAn(q)} ${pctLabel(q)} deposit of ${moneyLabel(part)} to hold a ${thing}. What is the full price of the ${thing}?`
    // Never the deposit itself as a choice (at 10%, the point moved in the price gives the deposit back).
    return moneyItem(rng, base(FIND, prompt, { kind: 'findWhole', p: q, part: $c(centsOf(part)) }), whole, plausible(whole, findWholeWrongs(q, part)).filter(w => !decEq(w.value, part)), choices)
  }
}, item => answerFor(item, div(decShift(moneyIn(item.prompt)[0], 2), percentIn(item.prompt))))

/** "Of the 40 orders your team shipped today, 10 were late. What percent of the orders were late?" */
const findOrders = story(FIND, 'orders', (rng, { choices }) => {
  for (;;) {
    const q = W(rng.pick([5, 10, 20, 25, 40, 50, 75, 80, 60]))
    const whole = W(rng.int(2, 12) * rng.pick([10, 20, 25]))
    const part = pctOf(q, whole)
    if (placesOf(part) > 0) continue
    const [things, did] = rng.pick([['orders your team shipped today', 'arrived late'], ['calls you took this week', 'were about billing'], ['packages your crew delivered today', 'were left at the door']])
    const prompt = `Of the ${whole.units} ${things}, ${part.units} ${did}. What percent ${did}?`
    return pctItem(rng, base(FIND, prompt, { kind: 'findPct', part, whole }), q, findPctWrongs(part, whole), choices)
  }
}, item => { const [whole, part] = plainIn(item.prompt); return answerFor(item, div(decShift(part, 2), whole)) })

// ---------- pct-applications (calculator on) ----------

const APPS = 'pct-applications'

/** A pct-applications story: the amount or the total, money typed or money choices (appWrongs). */
const appMade = (rng: Rng, n: ChoiceCount, c: AppCase, askTotal: boolean, prompt: string): Made =>
  moneyItem(rng, base(APPS, prompt, appOperands(c, askTotal)), askTotal ? c.total : c.amount, appWrongs(c, askTotal), n)

/** solve(): the rate, the price, the years (interest) from the prompt; the amount, or the total when asked. */
function solveApp(item: Item, down: boolean, askTotal: RegExp): string {
  const rate = percentIn(item.prompt), price = moneyIn(item.prompt)[0]
  const yearsM = /(\d+) years/.exec(item.prompt)
  const amount = div(decMul(decMul(rate, price), W(yearsM ? Number(yearsM[1]) : 1)), W(100))
  if (!askTotal.test(item.prompt)) return answerFor(item, amount)
  return answerFor(item, down ? decSub(price, amount) : decAdd(price, amount))
}

/** "Work boots cost $84.95. This week they are 20% off. What is the sale price?" */
const appsSale = story(APPS, 'sale', (rng, { choices }) => {
  let c = appCase(rng, 'discount')
  while (centsOf(c.price) < 3000) c = appCase(rng, 'discount') // at least $30.00
  const thing = rng.pick([['Work boots cost', 'they are'], ['A winter coat costs', 'it is'], ['A cordless drill costs', 'it is'], ['A microwave costs', 'it is']])
  const askTotal = rng.next() < 0.5
  const prompt = `${thing[0]} ${moneyLabel(c.price)}. This week ${thing[1]} ${pctLabel(c.rate)} off. ${askTotal ? 'What is the sale price?' : 'How much do you save?'}`
  return appMade(rng, choices, c, askTotal, prompt)
}, item => solveApp(item, true, /sale price/))

/** "You buy a vacuum for $129.50. Sales tax is 7%. What is the total you pay?" */
const appsTax = story(APPS, 'tax', (rng, { choices }) => {
  const c = appCase(rng, 'tax')
  const thing = centsOf(c.price) < 6000 ? rng.pick(['a phone charger', 'a lamp', 'a pair of jeans']) : rng.pick(['a vacuum', 'a printer', 'a small table'])
  const askTotal = rng.next() < 0.5
  const prompt = `You buy ${thing} for ${moneyLabel(c.price)}. Sales tax is ${pctLabel(c.rate)}. ${askTotal ? 'What is the total you pay?' : 'How much is the sales tax?'}`
  return appMade(rng, choices, c, askTotal, prompt)
}, item => solveApp(item, false, /total you pay/))

/** "Your dinner bill is $46.00. You leave an 18% tip. How much is the tip?" */
const appsTip = story(APPS, 'tip', (rng, { choices }) => {
  const c = appCase(rng, 'tip')
  const meal = centsOf(c.price) < 4500 ? rng.pick(['lunch', 'breakfast']) : 'dinner'
  const askTotal = rng.next() < 0.5
  const prompt = `Your ${meal} bill is ${moneyLabel(c.price)}. You leave ${aOrAn(c.rate)} ${pctLabel(c.rate)} tip. ${askTotal ? 'What do you pay in all, with the tip?' : 'How much is the tip?'}`
  return appMade(rng, choices, c, askTotal, prompt)
}, item => solveApp(item, false, /in all/))

/** Savings ("How much interest do you earn in 4 years?") or a loan ("How much do you pay back after 3 years?"). */
const appsInterest = story(APPS, 'interest', (rng, { choices }) => {
  const c = appCase(rng, 'interest')
  const loan = rng.next() < 0.5
  const prompt = loan
    ? `You borrow ${moneyLabel(c.price)} at ${pctLabel(c.rate)} simple interest a year. How much do you pay back in all after ${yearsText(c.years)}?`
    : `You put ${moneyLabel(c.price)} in a savings account that pays ${pctLabel(c.rate)} simple interest a year. How much interest do you earn in ${yearsText(c.years)}?`
  return appMade(rng, choices, c, loan, prompt)
}, item => solveApp(item, false, /pay back/))

// ---------- pct-change (calculator on) ----------

const CHANGE = 'pct-change'

/** An amount and a whole percent change whose dollar change is whole cents. */
function changeOf(rng: Rng, from: () => Dec, ps: number[]): { from: Dec; q: Dec; change: Dec } {
  for (;;) {
    const f = from(), q = W(rng.pick(ps))
    const change = pctOf(q, f)
    if (placesOf(change) <= 2) return { from: f, q, change }
  }
}

const changePctMade = (rng: Rng, n: ChoiceCount, prompt: string, from: Dec, to: Dec, q: Dec): Made =>
  pctItem(rng, base(CHANGE, prompt, { kind: 'changePct', from, to }), q, changePctWrongs(from, to), n)
const changeNewMade = (rng: Rng, n: ChoiceCount, prompt: string, from: Dec, q: Dec, up: boolean, to: Dec): Made =>
  moneyItem(rng, base(CHANGE, prompt, { kind: 'changeNew', from, p: q, up }), to, changeNewWrongs(from, q, up), n)

/** solve(): the percent change from the first amount to the second, or the new amount after "up" or "down" p%. */
function solveChange(item: Item): string {
  const [a, b] = moneyIn(item.prompt)
  const down = /decrease|goes down/.test(item.prompt)
  if (b) return answerFor(item, div(decShift(down ? decSub(a, b) : decSub(b, a), 2), a))
  const change = div(decMul(a, percentIn(item.prompt)), W(100))
  return answerFor(item, down ? decSub(a, change) : decAdd(a, change))
}

/** A raise of 2–8%: "Your pay goes from $15.00 to $15.60 an hour. What percent raise is that?" or the new pay. */
const changeRaise = story(CHANGE, 'raise', (rng, { choices }) => {
  const { from, q, change } = changeOf(rng, () => $c(rng.int(56, 100) * 25), [2, 3, 4, 5, 6, 7, 8])
  const to = decAdd(from, change)
  if (rng.next() < 0.6) {
    return changePctMade(rng, choices, `Your pay goes from ${moneyLabel(from)} to ${moneyLabel(to)} an hour. What percent raise is that?`, from, to, q)
  }
  return changeNewMade(rng, choices, `You earn ${moneyLabel(from)} an hour. You get ${aOrAn(q)} ${pctLabel(q)} raise. What is your new pay per hour?`, from, q, true, to)
}, solveChange)

/** Rent up 2–10%: "Your rent goes from $1,200.00 to $1,260.00 a month. What is the percent increase?" or the new rent. */
const changeRent = story(CHANGE, 'rent', (rng, { choices }) => {
  const { from, q, change } = changeOf(rng, () => $c(rng.int(32, 80) * 2500), [2, 3, 4, 5, 6, 8, 10])
  const to = decAdd(from, change)
  if (rng.next() < 0.6) {
    return changePctMade(rng, choices, `Your rent goes from ${moneyLabel(from)} to ${moneyLabel(to)} a month. What is the percent increase?`, from, to, q)
  }
  return changeNewMade(rng, choices, `Your rent is ${moneyLabel(from)} a month. Next year it goes up ${pctLabel(q)}. What will your new rent be?`, from, q, true, to)
}, solveChange)

/** A price cut: "A TV's price drops from $400.00 to $340.00. What is the percent decrease?" or the new price. */
const changePriceCut = story(CHANGE, 'pricecut', (rng, { choices }) => {
  const thing = rng.pick(['TV', 'couch', 'washing machine', 'laptop'])
  const { from, q, change } = changeOf(rng, () => $c(rng.int(15, 90) * 1000), [10, 15, 20, 25, 30, 40])
  const to = decSub(from, change)
  if (rng.next() < 0.6) {
    return changePctMade(rng, choices, `The price of a ${thing} drops from ${moneyLabel(from)} to ${moneyLabel(to)}. What is the percent decrease?`, from, to, q)
  }
  return changeNewMade(rng, choices, `A ${thing} costs ${moneyLabel(from)}. Its price goes down ${pctLabel(q)}. What is the new price?`, from, q, false, to)
}, solveChange)

/** Every ratio and percent word template, at least three stories per skill. */
export const RATIO_PERCENT_WORD_TEMPLATES: ItemTemplate[] = [
  meaningPaint, meaningCrew, meaningMix,
  ratePay, rateMileage, rateOunce,
  proportionRecipe, proportionScale, proportionCrew,
  pctSurvey, pctBenchmark, pctMeans,
  convertRate, convertSheet, convertSign,
  ofSavings, ofRent, ofBoxes,
  findBudget, findDeposit, findOrders,
  appsSale, appsTax, appsTip, appsInterest,
  changeRaise, changeRent, changePriceCut,
]
