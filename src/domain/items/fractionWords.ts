import type { Rng } from '../rng'
import type { Answer, Frac, Item, Op } from '../types'
import { addF, divF, fracText, mulF, subF } from '../fractions'
import { speakMath } from '../speakMath'
import type { ItemTemplate } from './generator'
import { coprimeNum } from './fractionCommon'
import type { Made } from './wholeOpsCommon'

/**
 * Adult-context story problems for the 11 fraction skills (recipes, shift hours, lumber and fabric, paint, gas,
 * pay, roommates, medicine schedules). Every template is format 'word' with id `${skillId}.story.<name>`. Answers are
 * typed fractions or whole numbers, never decimals. Each solve() re-reads the numbers from the prompt text.
 * Wording rule: a whole count and a fraction are never adjacent in the text ("3 1/2" reads as a mixed number).
 */

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b))
const F = (num: number, den: number): Frac => ({ whole: 0, num, den })
const M = (whole: number, num: number, den: number): Frac => ({ whole, num, den })
const W = (n: number): Frac => ({ whole: n, num: 0, den: 1 })
const top = (f: Frac): number => f.whole * f.den + f.num
const DENS = [2, 3, 4, 5, 6, 8, 10, 12]
const SMALL_DENS = [2, 3, 4, 5, 6, 8]

function story(skillId: string, name: string, make: ItemTemplate['make'], solve: ItemTemplate['solve']): ItemTemplate {
  return { id: `${skillId}.story.${name}`, skillId, format: 'word', make, solve }
}

const word = (skillId: string, prompt: string, answer: Answer, extra: Partial<Made> = {}): Made =>
  ({ skillId, format: 'word', prompt, speak: speakMath(prompt), answer, ...extra })

// ---------- independent arithmetic for solve() ----------

type Ratio = [number, number]
const TOKEN = /\d+ \d+\/\d+|\d+\/\d+|\d+/g

function ratioOf(tok: string): Ratio {
  const m = /^(?:(\d+) )?(\d+)\/(\d+)$/.exec(tok)
  if (m) return [Number(m[1] ?? 0) * Number(m[3]) + Number(m[2]), Number(m[3])]
  return [Number(tok), 1]
}

/** Every number in the prompt, in order: "3 1/2" is one value (7/2), "3/4" one value, "240" one value. */
const valuesIn = (text: string): Ratio[] => (text.match(TOKEN) ?? []).map(ratioOf)

const add = ([an, ad]: Ratio, [bn, bd]: Ratio): Ratio => [an * bd + bn * ad, ad * bd]
const sub = ([an, ad]: Ratio, [bn, bd]: Ratio): Ratio => [an * bd - bn * ad, ad * bd]
const mul = ([an, ad]: Ratio, [bn, bd]: Ratio): Ratio => [an * bn, ad * bd]
const div = ([an, ad]: Ratio, [bn, bd]: Ratio): Ratio => [an * bd, ad * bn]
/** Sign of a - b. */
const cmpR = (a: Ratio, b: Ratio): number => Math.sign(a[0] * b[1] - b[0] * a[1])

/** Lowest terms as "3/4", "2 1/2" or "6". */
function ratioText([n0, d0]: Ratio): string {
  const g = gcd(n0, d0), n = n0 / g, d = d0 / g
  const w = Math.floor(n / d), r = n % d
  if (r === 0) return String(w)
  return w > 0 ? `${w} ${r}/${d}` : `${r}/${d}`
}

const solveWith = (f: (v: Ratio[]) => Ratio) => (item: Item): string => ratioText(f(valuesIn(item.prompt)))

const OPS: Record<Op, (a: Ratio, b: Ratio) => Ratio> = { '+': add, '-': sub, '×': mul, '÷': div }

/** Single-operation story: the first two numbers in the text are the operands, in order. */
const solveOp = (op: Op) => solveWith(v => OPS[op](v[0], v[1]))

function applyOp(a: Frac, b: Frac, op: Op): Frac {
  switch (op) {
    case '+': return addF(a, b)
    case '-': return subF(a, b)
    case '×': return mulF(a, b)
    case '÷': return divF(a, b)
  }
}

/** A typed single-operation item whose operands are shown in the text in the order a, b. */
const opWord = (skillId: string, prompt: string, a: Frac, op: Op, b: Frac): Made =>
  word(skillId, prompt, { kind: 'fraction', value: applyOp(a, b, op) }, { fracOperands: { a, b, op } })

const properFrac = (rng: Rng, dens: number[]): Frac => { const d = rng.pick(dens); return F(coprimeNum(rng, d), d) }

/** A mixed number with a proper, lowest-terms fraction part. */
function mixedNum(rng: Rng, dens: number[], lo = 1, hi = 6): Frac {
  const d = rng.pick(dens)
  return M(rng.int(lo, hi), coprimeNum(rng, d), d)
}

/** Two proper fractions with different denominators and different values, bigger first when bigFirst. */
function unlikePair(rng: Rng, bigFirst: boolean): [Frac, Frac] {
  for (;;) {
    const a = properFrac(rng, DENS), b = properFrac(rng, DENS)
    if (a.den === b.den) continue
    const c = cmpR([a.num, a.den], [b.num, b.den])
    if (c === 0) continue
    return bigFirst && c < 0 ? [b, a] : [a, b]
  }
}

// ---------- frac-meaning ----------

const MEANING = 'frac-meaning'
const meaningPart = (rng: Rng): { n: number; d: number } => { const d = rng.pick([4, 5, 6, 8, 10, 12]); return { n: coprimeNum(rng, d), d } }
const partOfWhole = (v: Ratio[], dFirst: boolean): Ratio => (dFirst ? [v[1][0], v[0][0]] : [v[0][0], v[1][0]])
const meaningAnswer = (n: number, d: number) => ({ kind: 'fraction', value: F(n, d) }) as const

const meaningBoard = story(MEANING, 'board', rng => {
  const { n, d } = meaningPart(rng)
  return word(MEANING, `A board is cut into ${d} equal pieces. You use ${n} of the pieces. What fraction of the board did you use?`, meaningAnswer(n, d))
}, solveWith(v => partOfWhole(v, true)))

const meaningCrew = story(MEANING, 'crew', rng => {
  const { n, d } = meaningPart(rng)
  return word(MEANING, `A crew of ${d} workers has ${n} on the night shift. What fraction of the crew is on nights?`, meaningAnswer(n, d))
}, solveWith(v => partOfWhole(v, true)))

const meaningPaint = story(MEANING, 'paint', rng => {
  const { n, d } = meaningPart(rng)
  return word(MEANING, `White paint makes up ${n} of the ${d} cans in a case. What fraction of the cans is white paint?`, meaningAnswer(n, d))
}, solveWith(v => partOfWhole(v, false)))

// ---------- frac-of-amount ----------

const AMOUNT = 'frac-of-amount'
const amountFrac = (rng: Rng): Frac => { const d = rng.pick(SMALL_DENS); return F(coprimeNum(rng, d), d) }
const multipleOf = (rng: Rng, d: number, lo: number, hi: number): number => d * rng.int(Math.ceil(lo / d), Math.floor(hi / d))
const amountSolve = solveWith(v => mul(v[0], v[1]))

const amountPay = story(AMOUNT, 'pay', rng => {
  const f = amountFrac(rng)
  const pay = multipleOf(rng, f.den, 120, 600)
  return word(AMOUNT, `Rent takes ${fracText(f)} of a $${pay} paycheck. How many dollars is that?`, { kind: 'number', value: (pay * f.num) / f.den })
}, amountSolve)

const amountBoard = story(AMOUNT, 'board', rng => {
  const f = amountFrac(rng)
  const len = multipleOf(rng, f.den, 4, 16)
  return word(AMOUNT, `A board is ${len} feet long. ${fracText(f)} of it is used for a shelf. How many feet of the board are used?`, { kind: 'number', value: (len * f.num) / f.den })
}, amountSolve)

const amountRecipe = story(AMOUNT, 'recipe', rng => {
  const f = amountFrac(rng)
  const servings = multipleOf(rng, f.den, 12, 72)
  return word(AMOUNT, `A recipe makes ${servings} servings. You make only ${fracText(f)} of the recipe. How many servings do you get?`, { kind: 'number', value: (servings * f.num) / f.den })
}, amountSolve)

// ---------- frac-equivalent ----------

const EQUIV = 'frac-equivalent'
function equivalentParts(rng: Rng, rulerMarks = false): { f: Frac; parts: number } {
  if (rulerMarks) {
    const d = rng.pick([2, 4, 8])
    return { f: F(coprimeNum(rng, d), d), parts: rng.pick([4, 8, 16].filter(p => p % d === 0 && p > d)) }
  }
  const d = rng.pick([2, 3, 4, 6])
  return { f: F(coprimeNum(rng, d), d), parts: d * rng.int(2, 4) }
}
const equivalentSolve = solveWith(v => mul(v[0], v[1]))
const equivalentAnswer = ({ f, parts }: { f: Frac; parts: number }) => ({ kind: 'number', value: (f.num * parts) / f.den }) as const

const equivalentRuler = story(EQUIV, 'ruler', rng => {
  const e = equivalentParts(rng, true)
  return word(EQUIV, `A ruler marks each inch into ${e.parts} equal parts. A bolt is ${fracText(e.f)} inch long. How many of those parts long is the bolt?`, equivalentAnswer(e))
}, equivalentSolve)

const equivalentFabric = story(EQUIV, 'fabric', rng => {
  const e = equivalentParts(rng)
  return word(EQUIV, `A yard of fabric is marked into ${e.parts} equal sections. You need ${fracText(e.f)} of a yard. How many sections is that?`, equivalentAnswer(e))
}, equivalentSolve)

const equivalentCup = story(EQUIV, 'cup', rng => {
  const e = equivalentParts(rng)
  return word(EQUIV, `A measuring cup has ${e.parts} equal marks from bottom to top. Fill it ${fracText(e.f)} of the way. How many marks up is that?`, equivalentAnswer(e))
}, equivalentSolve)

// ---------- frac-simplify ----------

const SIMPLIFY = 'frac-simplify'
/** n of d where n and d share a factor, so the fraction can be reduced. */
function reducible(rng: Rng, maxD = 28): { n: number; d: number } {
  for (;;) {
    const q = rng.pick([3, 4, 5, 6, 7]), p = coprimeNum(rng, q), g = rng.int(2, 4)
    if (q * g <= maxD) return { n: p * g, d: q * g }
  }
}
const simplifyAnswer = ({ n, d }: { n: number; d: number }): Answer => ({ kind: 'fraction', value: F(n, d), mustSimplify: true })
const simplifySolve = solveWith(v => [v[1][0], v[0][0]])

const simplifyCrew = story(SIMPLIFY, 'crew', rng => {
  const r = reducible(rng)
  return word(SIMPLIFY, `Of ${r.d} workers on a site, ${r.n} are carpenters. What fraction are carpenters? Write it in simplest form.`, simplifyAnswer(r))
}, simplifySolve)

const simplifyShift = story(SIMPLIFY, 'shift', rng => {
  const r = reducible(rng, 12)
  return word(SIMPLIFY, `A shift is ${r.d} hours long. You spent ${r.n} of those hours on the loading dock. What fraction of the shift is that? Use simplest form.`, simplifyAnswer(r))
}, simplifySolve)

const simplifyPaint = story(SIMPLIFY, 'paint', rng => {
  const r = reducible(rng)
  return word(SIMPLIFY, `A job uses ${r.d} cans of paint, and ${r.n} of the cans are primer. What fraction of the cans is primer? Write it in simplest form.`, simplifyAnswer(r))
}, simplifySolve)

// ---------- frac-compare ----------

const COMPARE = 'frac-compare'
const compareSolve = solveWith(v => (cmpR(v[0], v[1]) > 0 ? v[0] : v[1]))
function comparePair(rng: Rng): [Frac, Frac] { return unlikePair(rng, false) }
const larger = (a: Frac, b: Frac): Answer => ({ kind: 'fraction', value: cmpR([a.num, a.den], [b.num, b.den]) > 0 ? a : b })

const compareBits = story(COMPARE, 'bits', rng => {
  const [a, b] = comparePair(rng)
  return word(COMPARE, `One drill bit is ${fracText(a)} inch wide. Another is ${fracText(b)} inch wide. Type the width of the wider bit.`, larger(a, b))
}, compareSolve)

const compareTanks = story(COMPARE, 'tanks', rng => {
  const [a, b] = comparePair(rng)
  return word(COMPARE, `The first van's gas tank is ${fracText(a)} full. The second van's tank is ${fracText(b)} full. Type the fraction for the fuller tank.`, larger(a, b))
}, compareSolve)

const compareOil = story(COMPARE, 'oil', rng => {
  const [a, b] = comparePair(rng)
  return word(COMPARE, `One bread recipe needs ${fracText(a)} cup of oil. Another needs ${fracText(b)} cup. Type the amount for the recipe that needs more oil.`, larger(a, b))
}, compareSolve)

// ---------- frac-add-sub-like ----------

const LIKE = 'frac-add-sub-like'
function likePair(rng: Rng, op: '+' | '-'): [Frac, Frac] {
  const d = rng.pick(DENS.filter(x => x >= 3))
  if (op === '+') return [F(rng.int(1, d - 1), d), F(rng.int(1, d - 1), d)]
  const n1 = rng.int(2, d - 1)
  return [F(n1, d), F(rng.int(1, n1 - 1), d)]
}

const likeStory = (name: string, op: '+' | '-', text: (a: string, b: string) => string): ItemTemplate =>
  story(LIKE, name, rng => { const [a, b] = likePair(rng, op); return opWord(LIKE, text(fracText(a), fracText(b)), a, op, b) }, solveOp(op))

const likePaint = likeStory('paint', '+', (a, b) => `You used ${a} gallon of paint on the first coat and ${b} gallon on the second. How many gallons did you use in all?`)
const likeFabric = likeStory('fabric', '+', (a, b) => `One strip of fabric is ${a} yard long and another is ${b} yard long. How many yards long are they together?`)
const likeTank = likeStory('tank', '-', (a, b) => `A truck's tank was ${a} full at the start of a route and ${b} full at the end. What fraction of a tank was used?`)
const likePipe = likeStory('pipe', '-', (a, b) => `A pipe is ${a} foot long. You cut off ${b} foot. How many feet are left?`)

// ---------- frac-mixed-improper ----------

const MIXED_IMPROPER = 'frac-mixed-improper'
function mixedValue(rng: Rng): Frac { return mixedNum(rng, SMALL_DENS, 1, 5) }
const improperOf = (m: Frac): Frac => F(top(m), m.den)

/** Improper fraction shown in the text; the answer is the mixed number. */
const toMixedStory = (name: string, text: (imp: string) => string): ItemTemplate =>
  story(MIXED_IMPROPER, name, rng => {
    const m = mixedValue(rng)
    const imp = improperOf(m)
    return word(MIXED_IMPROPER, text(fracText(imp)), { kind: 'fraction', value: m, form: 'mixed' })
  }, solveWith(v => v[0]))

/** Mixed number shown in the text; the answer is the improper fraction (never reduced, since its part is in lowest terms). */
const toImproperStory = (name: string, text: (mixed: string) => string): ItemTemplate =>
  story(MIXED_IMPROPER, name, rng => {
    const m = mixedValue(rng)
    return word(MIXED_IMPROPER, text(fracText(m)), { kind: 'fraction', value: improperOf(m), form: 'improper' })
  }, item => { const [n, d] = valuesIn(item.prompt)[0]; return `${n}/${d}` })

const mixedBoard = toMixedStory('board', imp => `A board is ${imp} feet long. Write that length as a mixed number.`)
const mixedBroth = toMixedStory('broth', imp => `A soup recipe calls for ${imp} cups of broth. Write that amount as a mixed number.`)
const improperGas = toImproperStory('gas', m => `A delivery truck used ${m} tanks of gas this week. Write that amount as an improper fraction.`)
const improperHours = toImproperStory('hours', m => `You worked ${m} hours on a job. Write that time as an improper fraction.`)

// ---------- frac-add-sub-unlike ----------

const UNLIKE = 'frac-add-sub-unlike'
const unlikeStory = (name: string, op: '+' | '-', text: (a: string, b: string) => string): ItemTemplate =>
  story(UNLIKE, name, rng => { const [a, b] = unlikePair(rng, op === '-'); return opWord(UNLIKE, text(fracText(a), fracText(b)), a, op, b) }, solveOp(op))

const unlikeFlour = unlikeStory('flour', '+', (a, b) => `A bread recipe takes ${a} cup of flour. A second recipe takes ${b} cup. How many cups of flour do you need for both?`)
const unlikeHours = unlikeStory('hours', '+', (a, b) => `You spent ${a} of an hour on paperwork and ${b} of an hour restocking. How many hours was that in all?`)
const unlikeTank = unlikeStory('tank', '-', (a, b) => `A tank was ${a} full. After a long drive it was ${b} full. What fraction of a tank was used?`)
const unlikeLumber = unlikeStory('lumber', '-', (a, b) => `A trim piece is ${a} foot long. You cut off ${b} foot. How many feet are left?`)

// ---------- frac-add-sub-mixed ----------

const MIXED_OPS = 'frac-add-sub-mixed'
const mixedPair = (rng: Rng, op: '+' | '-'): [Frac, Frac] => {
  for (;;) {
    const a = mixedNum(rng, SMALL_DENS, 2, 7), b = mixedNum(rng, SMALL_DENS, 1, 5)
    if (op === '+') return [a, b]
    if (cmpR([top(a), a.den], [top(b), b.den]) > 0) return [a, b]
  }
}
const mixedStory = (name: string, op: '+' | '-', text: (a: string, b: string) => string): ItemTemplate =>
  story(MIXED_OPS, name, rng => { const [a, b] = mixedPair(rng, op); return opWord(MIXED_OPS, text(fracText(a), fracText(b)), a, op, b) }, solveOp(op))

const mixedHours = mixedStory('hours', '+', (a, b) => `You worked ${a} hours on Monday and ${b} hours on Tuesday. How many hours did you work in all?`)
const mixedLumber = mixedStory('lumber', '+', (a, b) => `Two boards laid end to end are ${a} feet and ${b} feet long. How many feet long are they together?`)
const mixedPaint = mixedStory('paint', '-', (a, b) => `You had ${a} gallons of paint and used ${b} gallons. How many gallons are left?`)
const mixedFabric = mixedStory('fabric', '-', (a, b) => `A roll holds ${a} yards of fabric. You sell ${b} yards. How many yards are left on the roll?`)

// ---------- frac-multiply ----------

const MULTIPLY = 'frac-multiply'
const multiplyRecipe = story(MULTIPLY, 'recipe', rng => {
  const a = rng.next() < 0.5 ? mixedNum(rng, [2, 3, 4], 1, 3) : properFrac(rng, [2, 3, 4, 5, 6, 8])
  const b = properFrac(rng, [2, 3, 4, 5, 6])
  return opWord(MULTIPLY, `A recipe uses ${fracText(a)} ${a.whole === 0 ? 'cup' : 'cups'} of sugar. You make ${fracText(b)} of the recipe. How many cups of sugar do you need?`, a, '×', b)
}, solveOp('×'))

const multiplyPaint = story(MULTIPLY, 'paint', rng => {
  const f = properFrac(rng, [2, 3, 4, 5, 6, 8])
  const coats = rng.int(2, 6)
  return opWord(MULTIPLY, `Each coat of primer takes ${fracText(f)} gallon. How many gallons does it take to put on ${coats} coats?`, f, '×', W(coats))
}, solveOp('×'))

const multiplyGas = story(MULTIPLY, 'gas', rng => {
  const a = properFrac(rng, [3, 4, 5, 6, 8])
  const b = properFrac(rng, [2, 3, 4, 5])
  return opWord(MULTIPLY, `A tank is ${fracText(a)} full. A trip uses ${fracText(b)} of the gas in the tank. What fraction of a full tank was used?`, a, '×', b)
}, solveOp('×'))

// ---------- frac-divide ----------

const DIVIDE = 'frac-divide'
const divideCheese = story(DIVIDE, 'cheese', rng => {
  let a = properFrac(rng, [4, 8]), k = rng.pick([2, 3, 4, 5, 6])
  while (8 * a.num < a.den * k) { a = properFrac(rng, [4, 8]); k = rng.pick([2, 3, 4, 5, 6]) }
  return opWord(DIVIDE, `A block of cheese weighs ${fracText(a)} pound. It is split equally among ${k} roommates. How many pounds does each roommate get?`, a, '÷', W(k))
}, solveOp('÷'))

const divideBoard = story(DIVIDE, 'board', rng => {
  const f = properFrac(rng, [2, 3, 4, 5, 6, 8])
  const len = rng.pick([4, 5, 6, 7, 8, 9, 10, 12, 14, 15, 16].filter(x => x % f.num === 0))
  return opWord(DIVIDE, `A board is ${len} feet long. It is cut into pieces that are ${fracText(f)} foot long. How many pieces can you cut?`, W(len), '÷', f)
}, solveOp('÷'))

/** a is a whole number or half number of scoops (1 to 4) of b, never more than 2 cups. */
const divideScoop = story(DIVIDE, 'scoop', rng => {
  for (;;) {
    const b = properFrac(rng, [2, 3, 4, 5, 6])
    const a = mulF(b, F(rng.pick([2, 3, 4, 5, 6, 8]), 2))
    if (top(a) > 2 * a.den) continue
    return opWord(DIVIDE, `A recipe needs ${fracText(a)} ${a.whole <= 1 && a.num === 0 || a.whole === 0 ? 'cup' : 'cups'} of oats. Your scoop holds ${fracText(b)} cup. How many of your scoops fill that amount?`, a, '÷', b)
  }
}, solveOp('÷'))

/** Adult-context word problems for the 11 fraction skills; at least three stories each. */
export const FRACTION_WORD_TEMPLATES: ItemTemplate[] = [
  meaningBoard, meaningCrew, meaningPaint,
  amountPay, amountBoard, amountRecipe,
  equivalentRuler, equivalentFabric, equivalentCup,
  simplifyCrew, simplifyShift, simplifyPaint,
  compareBits, compareTanks, compareOil,
  likePaint, likeFabric, likeTank, likePipe,
  mixedBoard, mixedBroth, improperGas, improperHours,
  unlikeFlour, unlikeHours, unlikeTank, unlikeLumber,
  mixedHours, mixedLumber, mixedPaint, mixedFabric,
  multiplyRecipe, multiplyPaint, multiplyGas,
  divideCheese, divideBoard, divideScoop,
]
