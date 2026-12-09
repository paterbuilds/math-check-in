import type { Rng } from '../rng'
import type { Item } from '../types'
import { WHOLE_OPS_SKILLS } from '../skillmap/wholeOps'
import { choiceIdFor, formatNumber as fmt } from './distractors'
import type { Op, Wrong } from './distractors'
import { apply, factWrongs, key, pair } from './facts'
import { registerTemplates } from './generator'
import type { ItemTemplate } from './generator'
import { operands } from './multidigit'
import { choiceMade as nsChoiceMade, fromWords, lookAlikesIn, money, PNAME, roundCase, roundTo, roundWrongs, toWords, zeroyNumber } from './numberSense'
import { choiceMade, numbersIn, plural, speakText, typedMade } from './wholeOpsCommon'
import type { Made } from './wholeOpsCommon'

/**
 * Adult-context story problems (jobs, shopping, bills, cooking, driving, warehouses). Every template here is in format 'word'
 * and its id is `${skillId}.story.<name>` (plus `.${rungId}` for ladder skills). They sit beside the older `${skillId}.word`
 * templates, which stay registered. Each solve() re-reads the numbers from the prompt text.
 */

const usd = (n: number): string => `$${fmt(n)}`
const parseNum = (s: string): number => Number(s.replace(/,/g, '').replace(/^\$/, ''))

function story(skillId: string, name: string, make: ItemTemplate['make'], solve: ItemTemplate['solve'], rungId?: string): ItemTemplate {
  return { id: `${skillId}.story.${name}${rungId ? `.${rungId}` : ''}`, skillId, format: 'word', ...(rungId ? { rungId } : {}), make, solve }
}

/** A number in [lo, hi] with 3+ digits that tends to have inner zeros (so place-value slips are possible). */
function zeroyIn(rng: Rng, lo: number, hi: number): number {
  for (let i = 0; i < 200; i++) {
    const x = zeroyNumber(rng, rng.int(String(lo).length, String(hi).length))
    if (x >= lo && x <= hi) return x
  }
  return rng.int(lo, hi)
}

// ---------- whole-number operations with size ladders ----------

interface Tale { name: string; text: (a: number, b: number, rungId: string) => string }

const LADDER_TALES: Record<string, Tale[]> = {
  'add-multidigit': [
    { name: 'sales', text: (a, b) => `A shop took in ${usd(a)} in March and ${usd(b)} in April. How much did it take in all?` },
    { name: 'miles', text: (a, b) => `A delivery van drove ${fmt(a)} miles last year and ${fmt(b)} miles this year. How many miles is that in all?` },
    { name: 'stock', text: (a, b) => `A warehouse had ${fmt(a)} units on hand. A new shipment brought in ${fmt(b)} units. How many units does it have now?` },
  ],
  'sub-multidigit': [
    { name: 'balance', text: (a, b) => `Your checking account had ${usd(a)}. You paid ${usd(b)} in bills. How much is left?` },
    { name: 'stock', text: (a, b) => `A warehouse had ${fmt(a)} units. It filled orders for ${fmt(b)} units. How many units are left?` },
    { name: 'route', text: (a, b) => `A trucker must drive ${fmt(a)} miles this month and has driven ${fmt(b)} miles so far. How many miles are left?` },
  ],
  'sub-across-zeros': [
    { name: 'repairs', text: (a, b) => `Your account had ${usd(a)}. You paid ${usd(b)} for repairs. How much is left?` },
    { name: 'stock', text: (a, b) => `A warehouse had ${fmt(a)} boxes. It shipped out ${fmt(b)} boxes. How many boxes are left?` },
    { name: 'budget', text: (a, b) => `A department budgeted ${usd(a)} for the year and has spent ${usd(b)}. How much is left?` },
  ],
  'mul-multidigit': [
    { name: 'crates', text: (a, b, r) => r === '5x4' ? `Each container at a port weighs ${fmt(a)} pounds. How many pounds is that for ${fmt(b)} ${plural(b, 'container')}?`
      : r === '4x3' ? `Each pallet holds ${fmt(a)} pounds of cargo. How many pounds are on ${fmt(b)} pallets?`
      : `A warehouse packs ${fmt(a)} units in each crate. How many units are in ${fmt(b)} ${plural(b, 'crate')}?` },
    { name: 'payroll', text: (a, b, r) => `Pay is ${usd(a)} per worker per ${PERIOD[r]}. What is the total pay for ${fmt(b)} ${plural(b, 'worker')} for one ${PERIOD[r]}?` },
    { name: 'fleet', text: (a, b, r) => `Each truck drives ${fmt(a)} miles in one ${PERIOD[r]}. How many miles do ${fmt(b)} ${plural(b, 'truck')} drive in one ${PERIOD[r]}?` },
  ],
  'div-long': [
    { name: 'cases', text: (a, b) => `A company packs ${fmt(a)} bottles into cases of ${fmt(b)}. How many cases does it fill?` },
    { name: 'tips', text: (a, b) => `A restaurant shares ${usd(a)} in tips equally among ${fmt(b)} servers. How much does each server get?` },
    { name: 'boxes', text: (a, b) => `A shipper packs ${fmt(a)} items equally into ${fmt(b)} boxes. How many items go in each box?` },
  ],
}

/** Pay or driving period that keeps the amount plausible at each multiplication rung. */
const PERIOD: Record<string, string> = { '2x1': 'day', '2x2': 'day', '3x2': 'week', '3x3': 'week', '4x3': 'year', '5x4': 'year' }

const OPS: Record<string, Op> = { 'add-multidigit': '+', 'sub-multidigit': '-', 'sub-across-zeros': '-', 'mul-multidigit': '×', 'div-long': '÷' }

/** Independent: the first number in the text is the minuend/dividend/first addend, the second the other operand. */
function solveBySkill(item: Item): string {
  const [a, b] = numbersIn(item.prompt)
  const op = OPS[item.skillId]
  return String(op === '+' ? a + b : op === '-' ? a - b : op === '×' ? a * b : a / b)
}

const ladderStories: ItemTemplate[] = Object.entries(LADDER_TALES).flatMap(([skillId, tales]) => {
  const rungs = WHOLE_OPS_SKILLS.find(s => s.id === skillId)!.ladder
  return tales.flatMap(tale => (rungs ?? [undefined]).map(rung =>
    story(skillId, tale.name, rng => {
      const o = operands(rng, skillId, rung?.digitsA ?? 0, rung?.digitsB ?? 0, false)
      const prompt = tale.text(o.a, o.b, rung?.id ?? '')
      return typedMade(skillId, 'word', prompt, speakText(prompt), o.answer, { ...(rung ? { rungId: rung.id } : {}), operands: { a: o.a, b: o.b, op: OPS[skillId] } })
    }, solveBySkill, rung?.id)))
})

// ---------- fact fluency ----------

const FACT_TALES: Record<string, Op>  = { 'add-facts': '+', 'sub-facts': '-', 'mul-facts': '×', 'div-facts': '÷' }

const FACT_STORIES: Record<string, { name: string; text: (a: number, b: number) => string }[]> = {
  'add-facts': [
    { name: 'hours', text: (a, b) => `You worked ${a} ${plural(a, 'hour')} on Monday and ${b} ${plural(b, 'hour')} on Tuesday. How many hours is that in all?` },
    { name: 'bus', text: (a, b) => `A bus has ${a} ${plural(a, 'rider')}. At the next stop, ${b} more get on. How many riders are on the bus now?` },
    { name: 'groceries', text: (a, b) => `You put ${a} ${plural(a, 'item')} on the belt, then add ${b} more. How many items are there in all?` },
  ],
  'sub-facts': [
    { name: 'deliveries', text: (a, b) => `A driver has ${a} deliveries today and has finished ${b}. How many deliveries are left?` },
    { name: 'bus', text: (a, b) => `A bus has ${a} riders. The count drops by ${b} at the next stop. How many riders are on the bus now?` },
    { name: 'timesheet', text: (a, b) => `Your job needs ${a} hours this week and you have logged ${b}. How many hours are left?` },
  ],
  'mul-facts': [
    { name: 'cases', text: (a, b) => `A case holds ${b} cans. You buy ${a} ${plural(a, 'case')}. How many cans is that in all?` },
    { name: 'shifts', text: (a, b) => `You work ${a} ${plural(a, 'shift')} of ${b} hours each. How many hours is that in all?` },
    { name: 'trips', text: (a, b) => `A bus makes ${a} ${plural(a, 'trip')} and carries ${b} riders on each trip. How many riders is that in all?` },
  ],
  'div-facts': [
    { name: 'tips', text: (a, b) => `A manager splits ${a} dollars in tips equally among ${b} workers. How many dollars does each worker get?` },
    { name: 'boxes', text: (a, b) => `A shipper packs ${a} items equally into ${b} boxes. How many items go in each box?` },
    { name: 'bags', text: (a, b) => `A baker bags ${a} rolls, ${b} to a bag. How many bags is that?` },
  ],
}

const factStories: ItemTemplate[] = Object.entries(FACT_STORIES).flatMap(([skillId, tales]) => {
  const op = FACT_TALES[skillId]
  return tales.map(tale => story(skillId, tale.name, (rng, { choices }) => {
    const [a, b] = pair(rng, op, 'natural')
    return choiceMade({ skillId, format: 'word', prompt: tale.text(a, b), factKey: key(a, b, op) }, rng, apply(a, b, op), factWrongs(a, b, op), choices)
  }, item => {
    const [a, b] = numbersIn(item.prompt)
    return choiceIdFor(apply(a, b, op))
  }))
})

// ---------- number sense ----------

const TSN = 'type-spoken-numbers'
const digitsAnswer = (skillId: string, prompt: string, n: number): Made => ({ skillId, format: 'word', prompt, speak: prompt, answer: { kind: 'digits', value: String(n) } })
const wordsBefore = (re: RegExp) => (item: Item): string => String(fromWords(item.prompt.match(re)![1]))

const typeSpoken: ItemTemplate[] = [
  story(TSN, 'check', rng => { const n = zeroyIn(rng, 100, 9999); return digitsAnswer(TSN, `You write a check for ${toWords(n)} dollars. Type the amount in numbers.`, n) }, wordsBefore(/check for ([a-z -]+?) dollars/)),
  story(TSN, 'invoice', rng => { const n = zeroyIn(rng, 100, 9999); return digitsAnswer(TSN, `An invoice lists the balance due as ${toWords(n)} dollars. Type the amount in numbers.`, n) }, wordsBefore(/due as ([a-z -]+?) dollars/)),
  story(TSN, 'lease', rng => { const n = zeroyIn(rng, 600, 2500); return digitsAnswer(TSN, `Your lease says the monthly rent is ${toWords(n)} dollars. Type that amount in numbers.`, n) }, wordsBefore(/rent is ([a-z -]+?) dollars/)),
]

const PV = 'place-value'
const valueOf = (item: Item, re: RegExp, f: (m: RegExpMatchArray) => number): string => choiceIdFor(f(item.prompt.match(re)!))

const placeValue: ItemTemplate[] = [
  story(PV, 'deposit', (rng, { choices }) => {
    const h = rng.int(1, 9), t = rng.next() < 0.4 ? 0 : rng.int(1, 9), o = rng.next() < 0.3 ? 0 : rng.int(1, 9)
    const total = h * 100 + t * 10 + o
    const group = (c: number, name: string): string => `${c} ${name}-dollar ${plural(c, 'bill')}`
    const groups = [group(h, 'hundred'), ...(t ? [group(t, 'ten')] : []), ...(o ? [group(o, 'one')] : [])]
    const list = groups.length === 1 ? groups[0] : `${groups.slice(0, -1).join(', ')} and ${groups[groups.length - 1]}`
    const wrongs: Wrong[] = [{ value: h + t + o, error: 'concept' }, { value: h * 100 + t + o, error: 'placeValue' }, { value: h * 10 + t * 10 + o, error: 'placeValue' }, { value: total * 10, error: 'placeValue' }]
    return nsChoiceMade({ skillId: PV, format: 'word', prompt: `A deposit slip lists ${list}. How much money is that in all?` }, rng, total, wrongs, choices, money)
  }, item => {
    const unit: Record<string, number> = { hundred: 100, ten: 10, one: 1 }
    let sum = 0
    for (const m of item.prompt.matchAll(/(\d) (hundred|ten|one)-dollar bills?/g)) sum += Number(m[1]) * unit[m[2]]
    return choiceIdFor(sum)
  }),
  story(PV, 'paystub', (rng, { choices }) => {
    const digits = rng.shuffle([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]).slice(0, 4)
    if (digits[0] === 0) { const j = digits.findIndex(d => d !== 0); [digits[0], digits[j]] = [digits[j], digits[0]] }
    const pos = rng.pick(digits.map((d, i) => (d !== 0 ? i : -1)).filter(i => i >= 0))
    const d = digits[pos], k = 3 - pos
    const wrongs: Wrong[] = [0, 1, 2, 3].filter(j => j !== k).map(j => ({ value: d * 10 ** j, error: 'placeValue' as const }))
    return nsChoiceMade({ skillId: PV, format: 'word', prompt: `Your paycheck is ${money(Number(digits.join('')))}. In that amount, what is the value of the ${d}?` }, rng, d * 10 ** k, wrongs, choices, money)
  }, item => valueOf(item, /\$([\d,]+)\. .* the (\d)\?/, m => { const s = m[1].replace(/,/g, ''); return Number(m[2]) * 10 ** (s.length - 1 - s.indexOf(m[2])) })),
  story(PV, 'teller', (rng, { choices }) => {
    let n = zeroyIn(rng, 1000, 9999)
    if (n % 100 === 0) n += rng.int(1, 99)
    const correct = Math.floor(n / 100)
    const wrongs: Wrong[] = [
      { value: correct % 10, error: 'placeValue' }, { value: Math.floor(n / 10), error: 'placeValue' }, { value: Math.floor(n / 1000), error: 'placeValue' }, { value: n, error: 'concept' },
    ]
    return nsChoiceMade({ skillId: PV, format: 'word', prompt: `You exchange ${money(n)} for hundred-dollar bills, with any change in smaller bills. How many hundred-dollar bills do you get?` }, rng, correct, wrongs, choices)
  }, item => valueOf(item, /exchange \$([\d,]+) for/, m => Math.floor(parseNum(m[1]) / 100))),
]

const CO = 'compare-order'
const labelValue = (item: Item, id: string): number => parseNum(item.choices!.find(c => c.id === id)!.label)

function compareStory(name: string, ask: string, lo: number, hi: number, fallback: number[]): ItemTemplate {
  return story(CO, name, (rng, { choices }) => {
    const values = lookAlikesIn(rng, lo, hi, fallback)
    const high = rng.next() < 0.5
    const correct = high ? Math.max(...values) : Math.min(...values)
    const wrongs: Wrong[] = values.filter(v => v !== correct).map(value => ({ value, error: 'placeValue' as const }))
    const w = choices === 2 ? (high ? 'higher' : 'lower') : (high ? 'highest' : 'lowest')
    return nsChoiceMade({ skillId: CO, format: 'word', prompt: ask.replace('{w}', w) }, rng, correct, wrongs, choices, money)
  }, item => {
    const vals = item.choices!.map(c => labelValue(item, c.id))
    const wantHigh = /highest|higher/.test(item.prompt)
    return choiceIdFor(wantHigh ? Math.max(...vals) : Math.min(...vals))
  })
}

const compareOrder: ItemTemplate[] = [
  compareStory('offers', 'You are comparing job offers. Which yearly pay is the {w}?', 20000, 90000, [30500, 30050, 35000, 53000]),
  compareStory('apartments', 'You are touring apartments. Which monthly rent is the {w}?', 550, 2400, [1050, 1005, 1500, 1150]),
  compareStory('savings', 'You checked several savings accounts. Which balance is the {w}?', 300, 9000, [1050, 1005, 1500, 5010]),
]

const RD = 'rounding'

function roundStory(name: string, ask: (x: number, p: string) => string, lo: number, hi: number, dollars: boolean): ItemTemplate {
  return story(RD, name, (rng, { choices }) => {
    const { x, p } = roundCase(rng, { lo, hi })
    return nsChoiceMade({ skillId: RD, format: 'word', prompt: ask(x, PNAME[p]) }, rng, roundTo(x, p), roundWrongs(x, p), choices, dollars ? money : fmt)
  }, item => {
    const x = parseNum(item.prompt.match(/\$?(\d[\d,]*)/)![1])
    const p = { ten: 10, hundred: 100, thousand: 1000 }[item.prompt.match(/nearest (ten|hundred|thousand)/)![1] as 'ten']
    return choiceIdFor(roundTo(x, p))
  })
}

const rounding: ItemTemplate[] = [
  roundStory('rent', (x, p) => `To budget quickly, you round your rent of ${money(x)} to the nearest ${p} dollars. What do you get?`, 550, 2400, true),
  roundStory('insurance', (x, p) => `Your yearly car insurance is ${money(x)}. Round it to the nearest ${p} dollars.`, 900, 3500, true),
  roundStory('odometer', (x, p) => `Your truck's odometer reads ${fmt(x)} miles. Round it to the nearest ${p} miles.`, 2000, 90000, false),
]

const NL = 'number-line'
const nlSolve = (re: RegExp, f: (m: RegExpMatchArray) => number) => (item: Item): string => choiceIdFor(f(item.prompt.replace(/,/g, '').match(re)!))

const numberLine: ItemTemplate[] = [
  story(NL, 'markers', (rng, { choices }) => {
    const s = rng.pick([5, 10, 20, 25]), start = s * rng.int(2, 12), k = rng.int(2, 5)
    const wrongs: Wrong[] = [{ value: start + k, error: 'concept' }, { value: start + (k - 1) * s, error: 'lostTrack' }, { value: start + (k + 1) * s, error: 'lostTrack' }]
    return nsChoiceMade({ skillId: NL, format: 'word', prompt: `Mile markers on a highway are posted every ${s} miles. You just passed marker ${fmt(start)}. What is the number of the marker ${k} markers ahead?` }, rng, start + k * s, wrongs, choices)
  }, nlSolve(/every (\d+) miles\. You just passed marker (\d+)\. .* the marker (\d+) markers/, m => Number(m[2]) + Number(m[1]) * Number(m[3]))),
  story(NL, 'houses', (rng, { choices }) => {
    const s = rng.pick([2, 4, 10]), start = rng.int(10, 400), k = rng.int(2, 6)
    const wrongs: Wrong[] = [{ value: start + k, error: 'concept' }, { value: start + (k - 1) * s, error: 'lostTrack' }, { value: start + (k + 1) * s, error: 'lostTrack' }]
    return nsChoiceMade({ skillId: NL, format: 'word', prompt: `House numbers on your street go up by ${s}. The first house is number ${fmt(start)}. What is the number of the house ${k} houses after it?` }, rng, start + k * s, wrongs, choices)
  }, nlSolve(/go up by (\d+)\. The first house is number (\d+)\. .* the house (\d+) houses/, m => Number(m[2]) + Number(m[1]) * Number(m[3]))),
  story(NL, 'restStop', (rng, { choices }) => {
    const h = rng.pick([10, 25, 50, 100]), a = h * rng.int(2, 20), b = a + 2 * h
    const wrongs: Wrong[] = [{ value: h, error: 'concept' }, { value: a, error: 'concept' }, { value: b, error: 'concept' }, { value: a + b, error: 'concept' }]
    return nsChoiceMade({ skillId: NL, format: 'word', prompt: `A rest stop is halfway between mile ${fmt(a)} and mile ${fmt(b)} on a highway. What mile is the rest stop at?` }, rng, a + h, wrongs, choices)
  }, nlSolve(/between mile (\d+) and mile (\d+) on/, m => (Number(m[1]) + Number(m[2])) / 2)),
]

// ---------- order of operations ----------

const OO = 'order-of-ops'
const r = (rng: Rng, lo: number, hi: number): number => rng.int(lo, hi)

function ooStory(name: string, re: RegExp, make: (rng: Rng) => { prompt: string; answer: number }, solve: (m: RegExpMatchArray) => number): ItemTemplate {
  return story(OO, name, rng => { const { prompt, answer } = make(rng); return typedMade(OO, 'word', prompt, speakText(prompt), answer) },
    item => String(solve(item.prompt.replace(/,/g, '').match(re)!)))
}

const orderOfOps: ItemTemplate[] = [
  ooStory('bonus', /^You work (\d+) hours at \$(\d+) an hour and get a \$(\d+) bonus\. What is your total pay\?$/,
    rng => { const h = r(rng, 6, 40), w = r(rng, 12, 22), b = r(rng, 25, 200); return { prompt: `You work ${h} hours at $${w} an hour and get a $${b} bonus. What is your total pay?`, answer: h * w + b } },
    m => Number(m[1]) * Number(m[2]) + Number(m[3])),
  ooStory('deposit', /^You pay a \$(\d+) deposit then \$(\d+) a month for (\d+) months\. What is the total you pay\?$/,
    rng => { const d = r(rng, 100, 600), mo = r(rng, 40, 150), n = r(rng, 3, 12); return { prompt: `You pay a $${d} deposit, then $${mo} a month for ${n} months. What is the total you pay?`, answer: d + mo * n } },
    m => Number(m[1]) + Number(m[2]) * Number(m[3])),
  ooStory('coupon', /^A \$(\d+) bill is split equally among (\d+) coworkers after a \$(\d+) coupon is taken off\. How much does each coworker pay\?$/,
    rng => { const n = r(rng, 2, 6), q = r(rng, 5, 40), c = r(rng, 5, 30); return { prompt: `A $${n * q + c} bill is split equally among ${n} coworkers after a $${c} coupon is taken off. How much does each coworker pay?`, answer: q } },
    m => (Number(m[1]) - Number(m[3])) / Number(m[2])),
]

export const WORD_TEMPLATES: ItemTemplate[] = [
  ...typeSpoken, ...placeValue, ...compareOrder, ...rounding, ...numberLine,
  ...factStories, ...ladderStories, ...orderOfOps,
]

/** Idempotent: re-registering replaces templates with the same id. */
export function registerWordProblems(): void {
  registerTemplates(WORD_TEMPLATES)
}
