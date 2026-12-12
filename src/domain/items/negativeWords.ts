import type { Rng } from '../rng'
import type { Choice, Item, Op } from '../types'
import { sEq, sLabel, sMoneyLabel, sNeg } from '../signedDec'
import type { SDec } from '../signedDec'
import { speakMath } from '../speakMath'
import type { ItemTemplate } from './generator'
import { balancedOpMade, opDraw, readSigned, sAbs, sCalc, sChoiceId, sInt, signedAnswerFor, signedChoiceMade, signedTypedMade } from './negativeCommon'
import type { SKind } from './negativeCommon'
import { distanceMade, trickyFor } from './negatives'
import type { Made } from './wholeOpsCommon'

/**
 * Adult-context story problems for the seven Negatives skills (spec §4): temperatures, a bank balance or overdraft,
 * owing and paying back, elevation and sea level, parking-garage levels, profit and loss, yards gained and lost. Every
 * template is format 'word' with id `${skillId}.story.<name>` and needs no picture. Signs are the true minus ("−8°F",
 * "−$42.50"); speech comes from speakMath, which reads them "negative". Operation stories carry signedOperands and take
 * their wrong choices from signedOpWrongs (signedOpMade), so a typed wrong answer gets the matching choice's tag. Every
 * operation story shows a negative number in the question or has a negative answer. Each solve() re-reads the prompt.
 */

function story(skillId: string, name: string, make: ItemTemplate['make'], solve: ItemTemplate['solve']): ItemTemplate {
  return { id: `${skillId}.story.${name}`, skillId, format: 'word', make, solve }
}

const base = (skillId: string, prompt: string) => ({ skillId, format: 'word' as const, prompt })

const deg = (v: SDec, unit: 'F' | 'C' = 'F'): string => `${sLabel(v)}°${unit}`
const isNeg = (v: SDec): boolean => v.neg && v.d.units !== 0
/** Dollars and cents as a signed value with 2 places: cash(-4250) is −$42.50. */
const cash = (cents: number): SDec => ({ neg: cents < 0, d: { units: Math.abs(cents), places: 2 } })
/** Cents from lo to hi whole dollars; whole dollars ($60.00) about a third of the time. */
const centsIn = (rng: Rng, lo: number, hi: number): number => rng.int(lo, hi) * 100 + (rng.next() < 0.3 ? 0 : rng.int(1, 99))

/** A value as written in a prompt: "−8°F", "−$42.50", "−40 feet", "12". */
const read = (text: string): SDec => {
  const v = readSigned(text.replace(/°[FC]$|\s*feet$/, ''))
  if (!v) throw new Error(`cannot read "${text}"`)
  return v
}

function match(text: string, re: RegExp): RegExpExecArray {
  const m = re.exec(text)
  if (!m) throw new Error(`no ${re} in "${text}"`)
  return m
}

const solveOp = (item: Item, a: SDec, op: Op, b: SDec): string => signedAnswerFor(item, sCalc(a, op, b)!)

/** "a and b", "a, b and c". */
const listText = (xs: string[]): string => (xs.length === 1 ? xs[0] : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`)

/** Not 1 or −1: "1 feet", "1 yards" and "one degrees" read wrong. */
const notOne = (t: number): boolean => Math.abs(t) !== 1

/** True when two whole numbers have different sizes and a + b is not 0 (Task 5's operand rules). */
const fair = (a: number, b: number): boolean => Math.abs(a) !== Math.abs(b) && a + b !== 0

// ---------- neg-meaning ----------

const MEANING = 'neg-meaning'

/**
 * "Write … as a number" (typed) or "Which number shows …?" (two choices: the value and the sign flipped, 'sign').
 * Ruling T7 sweep: callers draw a choice item below zero half the time, so neither the smaller nor the negative choice
 * finds the key more than half the time; 0 ("you can't go below zero") is no longer offered, since it sat above every
 * negative key.
 */
function meaningMade(rng: Rng, typed: boolean, head: string, what: string, value: SDec, kind: SKind = 'number'): Made {
  if (typed) return signedTypedMade(base(MEANING, `${head} Write ${what} as a number.`), value, kind)
  return signedChoiceMade(base(MEANING, `${head} Which number shows ${what}?`), rng, value, [{ value: sNeg(value), error: 'sign' }], 2, kind)
}

const meaningForecast = story(MEANING, 'forecast', rng => {
  const typed = rng.next() < 0.5
  const k = rng.int(2, 30), below = rng.next() < (typed ? 0.75 : 0.5)
  const head = below ? `The weather report says tonight's low will be ${k} degrees below zero.` : `The weather report says tomorrow's high will be ${k} degrees above zero.`
  return meaningMade(rng, typed, head, 'that temperature', sInt(below ? -k : k))
}, item => {
  const m = match(item.prompt, /be (\d+) degrees (below|above) zero/)
  return signedAnswerFor(item, sInt((m[2] === 'below' ? -1 : 1) * Number(m[1])))
})

const meaningSeaLevel = story(MEANING, 'sealevel', rng => {
  const typed = rng.next() < 0.5
  const k = rng.int(5, 95)
  // Choice items: below sea level half the time (a diver or the campground), above it half the time.
  const diver = typed ? rng.next() < 0.5 : false
  const below = diver || rng.next() < (typed ? 0.75 : 0.5)
  const head = diver
    ? `A diver is swimming ${k} feet below sea level. Sea level is 0 feet.`
    : `A sign at a desert campground says it sits ${k} feet ${below ? 'below' : 'above'} sea level. Sea level is 0 feet.`
  return meaningMade(rng, typed, head, diver ? "the diver's elevation in feet" : "the campground's elevation in feet", sInt(below ? -k : k))
}, item => {
  const m = match(item.prompt, /(\d+) feet (below|above) sea level/)
  return signedAnswerFor(item, sInt((m[2] === 'below' ? -1 : 1) * Number(m[1])))
})

/** Always typed (Ruling T7 sweep): an overdrawn balance is always negative, so two choices put the key lowest every time. */
const meaningOverdraft = story(MEANING, 'overdraft', rng => {
  const c = centsIn(rng, 5, 95)
  return meaningMade(rng, true, `Your bank account is overdrawn by ${sMoneyLabel(cash(c))}.`, 'your account balance', cash(-c), 'money')
}, item => signedAnswerFor(item, sNeg(read(match(item.prompt, /overdrawn by (\$[\d,]+\.\d{2})/)[1]))))

// ---------- neg-compare (multiple choice: which value is picked is the diagnosis) ----------

const COMPARE = 'neg-compare'

/**
 * Pick the highest or lowest of the values. The digits pick (the largest size for the highest, the smallest size for
 * the lowest; trickyFor makes it wrong for the question asked) is 'wholeNumberThinking'; the other wrong values 'unknown'.
 */
function pickStory(rng: Rng, intro: string, noun: string, words: { high: [string, string]; low: [string, string] }, draw: (high: boolean) => number[], label: (v: SDec) => string): Made {
  const high = rng.next() < 0.5
  const values = draw(high)
  const two = values.length === 2
  const word = (high ? words.high : words.low)[two ? 0 : 1]
  const vs = values.map(v => sInt(v))
  const right = vs.reduce((m, v) => ((v.neg ? -v.d.units : v.d.units) > (m.neg ? -m.d.units : m.d.units)) === high ? v : m)
  const bySize = [...vs].sort((p, q) => p.d.units - q.d.units)
  const digits = high ? bySize[bySize.length - 1] : bySize[0]
  const shown = rng.shuffle(vs)
  const prompt = `${intro} ${listText(shown.map(label))}. Which ${noun} is ${word}?`
  const cs: Choice[] = vs.map(v => (sEq(v, right) ? { id: sChoiceId(v), label: label(v) }
    : { id: sChoiceId(v), label: label(v), error: sEq(v, digits) ? 'wholeNumberThinking' as const : 'unknown' as const }))
  return { ...base(COMPARE, prompt), speak: speakMath(prompt), answer: { kind: 'choice', choiceId: sChoiceId(right) }, choices: rng.shuffle(cs) }
}

const HIGH = /is (?:the )?(warmer|warmest|higher|highest)\?$/
function solvePick(item: Item): string {
  const high = HIGH.test(item.prompt)
  const vals = item.choices!.map(c => ({ id: c.id, v: read(c.label) }))
  const key = (v: SDec): number => (isNeg(v) ? -1 : 1) * v.d.units / 10 ** v.d.places
  return vals.reduce((m, x) => ((key(x.v) > key(m.v)) === high ? x : m)).id
}

const compareTowns = story(COMPARE, 'towns', (rng, { choices }) =>
  pickStory(rng, 'At dawn, the temperatures in nearby towns were', 'temperature', { high: ['warmer', 'the warmest'], low: ['colder', 'the coldest'] },
    high => trickyFor(high, choices, () => { let t: number; do t = rng.int(-25, 20); while (!notOne(t)); return t }, rng), v => deg(v)), solvePick)

const compareAccounts = story(COMPARE, 'accounts', (rng, { choices }) =>
  pickStory(rng, 'Your bank accounts have balances of', 'balance', { high: ['higher', 'the highest'], low: ['lower', 'the lowest'] },
    high => trickyFor(high, choices, () => rng.int(-150, 120), rng, 2), v => sMoneyLabel(v)), solvePick)

const compareTrail = story(COMPARE, 'trail', (rng, { choices }) =>
  pickStory(rng, 'Compared with sea level, the stops on a desert hiking trail are at', 'stop', { high: ['higher', 'the highest'], low: ['lower', 'the lowest'] },
    high => trickyFor(high, choices, () => { let t: number; do t = rng.int(-90, 90); while (!notOne(t)); return t }, rng), v => `${sLabel(v)} feet`), solvePick)

// ---------- abs-value ----------

const ABS = 'abs-value'

/**
 * Owing: a negative balance and the amount that clears it (its absolute value). Always typed (Ruling T7 sweep): the
 * amount is never negative and its honest slips (the sign kept, nothing owed) are both below it, so choices put the key
 * at the top every time. A typed −$X still classifies sign.
 */
const absBill = story(ABS, 'bill', rng => {
  const c = rng.int(5, 95) * 100 + rng.int(1, 99)
  const prompt = `Your phone company account shows a balance of ${sMoneyLabel(cash(-c))}. How much money do you need to pay to clear what you owe?`
  return signedTypedMade(base(ABS, prompt), cash(c), 'money')
}, item => signedAnswerFor(item, sAbs(read(match(item.prompt, /balance of (−\$[\d,]+\.\d{2})/)[1]))))

/**
 * The drop from a high to a low temperature: the distance between them (signedOperands: high − low). Choice items have
 * both temperatures below zero half the time (T7 sweep; see distanceMade).
 */
const absTemperature = story(ABS, 'temperature', (rng, { choices }) => {
  const typed = rng.next() < 0.5
  const bothNeg = typed ? null : rng.next() < 0.5
  let hi: number, lo: number
  do { lo = rng.int(-30, -1); hi = rng.int(-20, 40) } while (hi <= lo || hi === 0 || !notOne(hi) || !notOne(lo) || !fair(hi, lo) || hi - lo < 3 || hi - lo > 45 || (bothNeg !== null && (hi < 0) !== bothNeg))
  const prompt = `At noon it was ${deg(sInt(hi))}. By midnight it was ${deg(sInt(lo))}. How many degrees did the temperature drop?`
  return distanceMade(rng, base(ABS, prompt), lo, hi, choices, typed)
}, item => {
  const m = match(item.prompt, /it was (\S+)\. By midnight it was (\S+)\./)
  return signedAnswerFor(item, sAbs(sCalc(read(m[1]), '-', read(m[2]))!))
})

/** Two elevations either side of sea level (or two divers; half the choice items, T7 sweep): how far apart they are. */
const absElevation = story(ABS, 'elevation', (rng, { choices }) => {
  let p: number, q: number
  const typed = rng.next() < 0.5
  const divers = rng.next() < (typed ? 0.3 : 0.5)
  do { q = -rng.int(5, 60); p = divers ? -rng.int(5, 60) : rng.int(5, 90) } while (p === q || !fair(p, q) || Math.abs(p - q) > 99)
  const [l, r] = p < q ? [p, q] : [q, p]
  const prompt = divers
    ? `Compared with sea level, one diver is at ${sLabel(sInt(p))} feet and another is at ${sLabel(sInt(q))} feet. How many feet apart are they?`
    : `Compared with sea level, a hiker is at ${sLabel(sInt(p))} feet and a diver is at ${sLabel(sInt(q))} feet. How many feet apart are they?`
  return distanceMade(rng, base(ABS, prompt), l, r, choices, typed)
}, item => {
  const m = match(item.prompt, /is at (\S+) feet and (?:a diver|another) is at (\S+) feet/)
  return signedAnswerFor(item, sAbs(sCalc(read(m[1]), '-', read(m[2]))!))
})

// ---------- neg-add ----------

const ADD = 'neg-add'

/** Rising from below zero, or falling from above zero to below it. */
const addTemperature = story(ADD, 'temperature', (rng, { choices }) => balancedOpMade(rng, choices, () => {
  for (;;) {
    if (rng.next() < 0.6) {
      const a = -rng.int(2, 30), k = rng.int(2, 40) // a rise of at most 40 degrees
      if (!fair(a, k)) continue
      return opDraw(base(ADD, `At dawn it was ${deg(sInt(a))}. By noon the temperature had gone up ${k} degrees. What was the temperature at noon?`), sInt(a), '+', sInt(k))
    }
    const a = rng.int(2, 25), k = rng.int(a + 1, Math.min(a + 25, 40)) // a fall of at most 40 degrees, ending at −25°F or above
    return opDraw(base(ADD, `At noon it was ${deg(sInt(a))}. By midnight the temperature had gone down ${k} degrees. What was the temperature at midnight?`), sInt(a), '+', sInt(-k))
  }
}), item => {
  const m = match(item.prompt, /it was (\S+)\. By \w+ the temperature had gone (up|down) (\d+) degrees/)
  return solveOp(item, read(m[1]), '+', sInt((m[2] === 'up' ? 1 : -1) * Number(m[3])))
})

/** Two plays. Written as signed yards on a stat sheet, or as "lost" and "gained" when the total is a loss. */
const addYards = story(ADD, 'yards', (rng, { choices }) => balancedOpMade(rng, choices, () => {
  for (;;) {
    // A loss on one play is at most 12 yards (a sack); a gain can be up to 25.
    const yards = (loss: boolean): number => (loss ? -rng.int(2, 12) : rng.int(2, 25))
    const a = yards(rng.next() < 0.7), b = yards(a > 0 || rng.next() < 0.6)
    if (!fair(a, b)) continue
    if (rng.next() < 0.5) {
      const prompt = `A team's stat sheet shows two plays: ${sLabel(sInt(a))} yards and ${sLabel(sInt(b))} yards. What was the team's total change in yards over the two plays?`
      return opDraw(base(ADD, prompt), sInt(a), '+', sInt(b))
    }
    if (a + b > 0) continue
    const play = (n: number): string => (n < 0 ? `lost ${-n} yards` : `gained ${n} yards`)
    const prompt = `On first down the team ${play(a)}. On second down it ${play(b)}. What was the total change in yards? Use a negative number for a loss.`
    return opDraw(base(ADD, prompt), sInt(a), '+', sInt(b))
  }
}), item => {
  const signed = /shows two plays: (\S+) yards and (\S+) yards/.exec(item.prompt)
  if (signed) return solveOp(item, read(signed[1]), '+', read(signed[2]))
  const m = match(item.prompt, /team (lost|gained) (\d+) yards\. On second down it (lost|gained) (\d+) yards/)
  return solveOp(item, sInt((m[1] === 'lost' ? -1 : 1) * Number(m[2])), '+', sInt((m[3] === 'lost' ? -1 : 1) * Number(m[4])))
})

/** Riding a parking-garage elevator up or down from a level. */
const addGarage = story(ADD, 'garage', (rng, { choices }) => balancedOpMade(rng, choices, () => {
  for (;;) {
    // A garage runs from level −5 to level 6.
    const a = rng.int(-5, 6), up = rng.next() < 0.55, k = rng.int(2, 9)
    const b = up ? k : -k
    if (a === 0 || !fair(a, b) || (a > 0 && a + b > 0) || a + b < -5 || a + b > 6) continue
    const prompt = `In a parking garage, the street is level 0 and the levels below it are negative. You park on level ${sLabel(sInt(a))} and ride the elevator ${up ? 'up' : 'down'} ${k} levels. What level are you on now?`
    return opDraw(base(ADD, prompt), sInt(a), '+', sInt(b))
  }
}), item => {
  const m = match(item.prompt, /park on level (\S+) and ride the elevator (up|down) (\d+) levels/)
  return solveOp(item, read(m[1]), '+', sInt((m[2] === 'up' ? 1 : -1) * Number(m[3])))
})

// ---------- neg-subtract ----------

const SUB = 'neg-subtract'

/** How much warmer the high was than the low (high − low), or a fall from below zero (a − k). */
const subTemperature = story(SUB, 'temperature', (rng, { choices }) => balancedOpMade(rng, choices, () => {
  for (;;) {
    if (rng.next() < 0.6) {
      const hi = rng.int(-10, 30), lo = rng.int(-30, -1)
      if (hi <= lo || hi === 0 || !notOne(hi) || !notOne(lo) || !fair(hi, lo) || hi - lo > 45) continue
      const prompt = `The high today was ${deg(sInt(hi))} and the low was ${deg(sInt(lo))}. How many degrees warmer was the high than the low?`
      return opDraw(base(SUB, prompt), sInt(hi), '-', sInt(lo))
    }
    const a = -rng.int(2, 20), k = rng.int(2, 15) // colder by at most 15, ending at −35°F or above
    if (!fair(a, -k)) continue
    const prompt = `It was ${deg(sInt(a))} at midnight. By dawn it was ${k} degrees colder. What was the temperature at dawn?`
    return opDraw(base(SUB, prompt), sInt(a), '-', sInt(k))
  }
}), item => {
  const hl = /high today was (\S+) and the low was (\S+)\./.exec(item.prompt)
  if (hl) return solveOp(item, read(hl[1]), '-', read(hl[2]))
  const m = match(item.prompt, /It was (\S+) at midnight\. By dawn it was (\d+) degrees colder/)
  return solveOp(item, read(m[1]), '-', sInt(Number(m[2])))
})

/** How much higher one place is than another, both measured from sea level. */
const subElevation = story(SUB, 'elevation', (rng, { choices }) => balancedOpMade(rng, choices, () => {
  for (;;) {
    const a = rng.int(-40, 95), b = -rng.int(5, 99)
    if (a === 0 || !notOne(a) || a <= b || !fair(a, b) || a - b > 99) continue
    const prompt = `Compared with sea level, a lake shore is at ${sLabel(sInt(a))} feet and the floor of a cave is at ${sLabel(sInt(b))} feet. How many feet higher is the lake shore than the cave floor?`
    return opDraw(base(SUB, prompt), sInt(a), '-', sInt(b))
  }
}, null), item => {
  const m = match(item.prompt, /lake shore is at (\S+) feet and the floor of a cave is at (\S+) feet/)
  return solveOp(item, read(m[1]), '-', read(m[2]))
})

/** How many levels a parking-garage elevator travels, from a higher level down to a lower one. */
const subGarage = story(SUB, 'garage', (rng, { choices }) => balancedOpMade(rng, choices, () => {
  for (;;) {
    const a = rng.int(-4, 6), b = -rng.int(1, 5) // levels −5 to 6, at least 2 levels down
    if (a === 0 || a - b < 2 || !fair(a, b)) continue
    const prompt = `In a parking garage, the street is level 0 and the levels below it are negative. How many levels does the elevator go down from level ${sLabel(sInt(a))} to level ${sLabel(sInt(b))}?`
    return opDraw(base(SUB, prompt), sInt(a), '-', sInt(b))
  }
}, null), item => {
  const m = match(item.prompt, /down from level (\S+) to level (\S+)\?/)
  return solveOp(item, read(m[1]), '-', read(m[2]))
})

// ---------- neg-dec-add-sub ----------

const DEC = 'neg-dec-add-sub'

/** A deposit into an overdrawn account, a bill paid from a small balance, or borrowing more from a friend. */
const decBank = story(DEC, 'bank', (rng, { choices }) => balancedOpMade(rng, choices, () => {
  for (;;) {
    const kind = rng.pick(['deposit', 'bill', 'owe'] as const)
    if (kind === 'deposit') {
      const a = cash(-centsIn(rng, 5, 150)), b = cash(centsIn(rng, 10, 200))
      if (sEq(sAbs(a), b)) continue
      return opDraw(base(DEC, `Your bank balance is ${sMoneyLabel(a)}. You deposit ${sMoneyLabel(b)}. What is your new balance?`), a, '+', b, 'money')
    }
    if (kind === 'bill') {
      const a = cash(centsIn(rng, 1, 60)), b = cash(centsIn(rng, 20, 150))
      if (!isNeg(sCalc(a, '-', b)!)) continue
      return opDraw(base(DEC, `Your bank balance is ${sMoneyLabel(a)}. You pay a bill of ${sMoneyLabel(b)} from it. What is your balance now?`), a, '-', b, 'money')
    }
    const a = cash(-centsIn(rng, 5, 100)), b = cash(-centsIn(rng, 5, 100))
    if (sEq(a, b)) continue
    const prompt = `You owe a friend money, so your balance with them is ${sMoneyLabel(a)}. You borrow ${sMoneyLabel(sAbs(b))} more. What is your balance with them now?`
    return opDraw(base(DEC, prompt), a, '+', b, 'money')
  }
}), item => {
  const MONEY = String.raw`(−?\$[\d,]+\.\d{2})`
  let m = new RegExp(`balance is ${MONEY}\\. You deposit ${MONEY}`).exec(item.prompt)
  if (m) return solveOp(item, read(m[1]), '+', read(m[2]))
  m = new RegExp(`balance is ${MONEY}\\. You pay a bill of ${MONEY} from`).exec(item.prompt)
  if (m) return solveOp(item, read(m[1]), '-', read(m[2]))
  m = match(item.prompt, new RegExp(`balance with them is ${MONEY}\\. You borrow ${MONEY} more`))
  return solveOp(item, read(m[1]), '+', sNeg(read(m[2])))
})

const MONTHS: [string, string][] = [['January', 'February'], ['March', 'April'], ['May', 'June'], ['July', 'August'], ['September', 'October'], ['November', 'December']]

/** Two months of profit, a loss written as a negative profit. */
const decProfit = story(DEC, 'profit', (rng, { choices }) => balancedOpMade(rng, choices, () => {
  for (;;) {
    const a = cash(centsIn(rng, 20, 400) * (rng.next() < 0.6 ? -1 : 1)), b = cash(centsIn(rng, 20, 400) * (isNeg(a) && rng.next() < 0.6 ? 1 : -1))
    if (sEq(sAbs(a), sAbs(b))) continue
    const [m1, m2] = rng.pick(MONTHS)
    const prompt = `A food truck's profit was ${sMoneyLabel(a)} in ${m1} and ${sMoneyLabel(b)} in ${m2}. What was its total profit for the two months?`
    return opDraw(base(DEC, prompt), a, '+', b, 'money')
  }
}), item => {
  const m = match(item.prompt, /profit was (\S+) in \w+ and (\S+) in \w+\./)
  return solveOp(item, read(m[1]), '+', read(m[2]))
})

/** A tenth of a degree: 0.1 to 30.9 with a last digit that is not 0. */
const tenths = (rng: Rng, lo: number, hi: number): SDec => ({ neg: false, d: { units: rng.int(lo, hi) * 10 + rng.int(1, 9), places: 1 } })

/** Warming up from below zero, or cooling down past zero, in tenths of a degree Celsius. */
const decTemperature = story(DEC, 'temperature', (rng, { choices }) => balancedOpMade(rng, choices, () => {
  for (;;) {
    if (rng.next() < 0.55) {
      const a = sNeg(tenths(rng, 0, 15)), k = tenths(rng, 1, 20)
      if (sEq(sAbs(a), k)) continue
      const prompt = `At dawn it was ${deg(a, 'C')}. By noon it had warmed up ${sLabel(k)} degrees. What was the temperature at noon?`
      return opDraw(base(DEC, prompt), a, '+', k, 'decimal')
    }
    const a = tenths(rng, 0, 15), k = tenths(rng, 1, 25)
    if (!isNeg(sCalc(a, '-', k)!)) continue
    const prompt = `At noon it was ${deg(a, 'C')}. By midnight it had cooled down ${sLabel(k)} degrees. What was the temperature at midnight?`
    return opDraw(base(DEC, prompt), a, '-', k, 'decimal')
  }
}), item => {
  const m = match(item.prompt, /it was (\S+)\. By \w+ it had (warmed up|cooled down) ([\d.]+) degrees/)
  return solveOp(item, read(m[1]), m[2] === 'warmed up' ? '+' : '-', read(m[3]))
})

// ---------- neg-mul-div ----------

const MD = 'neg-mul-div'

/**
 * The neg-mul-div stories state each change as a signed number ("changes by −4 degrees every hour", "late fees of
 * −$8.00") and never say which sign the answer has, so the story tests the sign rule: a negative times a positive, a
 * negative shared out (negative ÷ positive), how many times a negative change fits into a negative total (negative ÷
 * negative, a positive answer) and cancelled fees (negative × negative, a positive answer). Factors 2–12.
 */
type MdShape = 'times' | 'share' | 'howMany'

/** "−4 degrees", "−12 feet". */
const signed = (n: number, unit: string): string => `${sLabel(sInt(n))} ${unit}`

/** Temperatures changing at a steady rate: at most 5 degrees an hour for at most 8 hours. */
const mdTemperature = story(MD, 'temperature', (rng, { choices }) => balancedOpMade(rng, choices, () => {
  const shape = rng.pick<MdShape>(['times', 'share', 'howMany'])
  // A "how many hours" answer is at least 3, so it is not a one-step guess.
  const k = rng.int(2, 5), n = rng.int(shape === 'howMany' ? 3 : 2, 8)
  if (shape === 'times') {
    const prompt = `The temperature changed by ${signed(-k, 'degrees')} every hour for ${n} hours. What was the total change in temperature, in degrees?`
    return opDraw(base(MD, prompt), sInt(-k), '×', sInt(n))
  }
  if (shape === 'share') {
    const prompt = `Over ${n} hours, the temperature changed by ${signed(-k * n, 'degrees')}, the same amount each hour. What was the change each hour, in degrees?`
    return opDraw(base(MD, prompt), sInt(-k * n), '÷', sInt(n))
  }
  const prompt = `The temperature is changing by ${signed(-k, 'degrees')} every hour. How many hours will it take for the temperature to change by ${signed(-k * n, 'degrees')}?`
  return opDraw(base(MD, prompt), sInt(-k * n), '÷', sInt(-k))
}, null), item => {
  let m = /changed by (\S+) degrees every hour for (\d+) hours/.exec(item.prompt)
  if (m) return solveOp(item, read(m[1]), '×', sInt(Number(m[2])))
  m = /Over (\d+) hours, the temperature changed by (\S+) degrees/.exec(item.prompt)
  if (m) return solveOp(item, read(m[2]), '÷', sInt(Number(m[1])))
  m = match(item.prompt, /changing by (\S+) degrees every hour\. How many hours will it take for the temperature to change by (\S+) degrees/)
  return solveOp(item, read(m[2]), '÷', read(m[1]))
})

/** A diver's elevation changing at a steady rate: 2–10 feet a minute for 2–12 minutes. */
const mdDiver = story(MD, 'diver', (rng, { choices }) => balancedOpMade(rng, choices, () => {
  const shape = rng.pick<MdShape>(['times', 'share', 'howMany'])
  // A "how many minutes" answer is at least 3.
  const k = rng.int(2, 10), n = rng.int(shape === 'howMany' ? 3 : 2, 12)
  if (shape === 'times') {
    const prompt = `A diver's elevation changes by ${signed(-k, 'feet')} every minute. What is the total change in her elevation after ${n} minutes, in feet?`
    return opDraw(base(MD, prompt), sInt(-k), '×', sInt(n))
  }
  if (shape === 'share') {
    const prompt = `A diver's elevation changed by ${signed(-k * n, 'feet')} in ${n} minutes, the same amount each minute. What was the change in her elevation each minute, in feet?`
    return opDraw(base(MD, prompt), sInt(-k * n), '÷', sInt(n))
  }
  const prompt = `A diver's elevation changes by ${signed(-k, 'feet')} every minute. How many minutes will it take for her elevation to change by ${signed(-k * n, 'feet')}?`
  return opDraw(base(MD, prompt), sInt(-k * n), '÷', sInt(-k))
}, null), item => {
  let m = /changes by (\S+) feet every minute\. What is the total change in her elevation after (\d+) minutes/.exec(item.prompt)
  if (m) return solveOp(item, read(m[1]), '×', sInt(Number(m[2])))
  m = /changed by (\S+) feet in (\d+) minutes/.exec(item.prompt)
  if (m) return solveOp(item, read(m[1]), '÷', sInt(Number(m[2])))
  m = match(item.prompt, /changes by (\S+) feet every minute\. How many minutes will it take for her elevation to change by (\S+) feet/)
  return solveOp(item, read(m[2]), '÷', read(m[1]))
})

/**
 * Owing: late fees of −$k on a bank statement. Charged (n × −k, a negative change), already charged and then cancelled by
 * the bank, which gives the money back (−n × −k, a positive change: taking away a debt), or a total of fees shared over
 * m months (−T ÷ m, a fee of at least $5 a month). Whole dollars; money answers. The cancelled story says the fees were
 * charged and the money comes back, so only the positive change is defensible (not −$16 for "taken away", not $0 net).
 */
const mdFees = story(MD, 'fees', (rng, { choices }) => balancedOpMade(rng, choices, () => {
  const shape = rng.pick(['charged', 'cancelled', 'share'] as const)
  const k = rng.int(shape === 'share' ? 5 : 2, 12), n = rng.int(2, 6)
  const fee = sMoneyLabel(cash(-k * 100))
  if (shape === 'charged') {
    const prompt = `Your bank statement shows ${n} late fees of ${fee} each. What is the total change in your balance from these fees?`
    return opDraw(base(MD, prompt), sInt(n), '×', sInt(-k), 'money')
  }
  if (shape === 'cancelled') {
    const prompt = `Your bank charged you ${n} late fees of ${fee} each. Then the bank cancelled ${n === 2 ? 'both' : `all ${n}`} fees and gave the money back. How does cancelling the fees change your balance?`
    return opDraw(base(MD, prompt), sInt(-n), '×', sInt(-k), 'money')
  }
  const m = rng.int(2, 12)
  const prompt = `Over ${m} months, fees changed your bank balance by ${sMoneyLabel(cash(-k * m * 100))}, the same amount each month. What was the change from fees each month?`
  return opDraw(base(MD, prompt), sInt(-k * m), '÷', sInt(m), 'money')
}, null), item => {
  const MONEY = String.raw`(−\$[\d,]+\.\d{2})`
  // "−$8.00" as the whole number −8, as the operands are written.
  const whole = (text: string): SDec => sInt(-Number(text.replace(/[−$,]/g, '')))
  let m = new RegExp(`charged you (\\d+) late fees of ${MONEY} each\\. Then the bank cancelled`).exec(item.prompt)
  if (m) return solveOp(item, sInt(-Number(m[1])), '×', whole(m[2]))
  m = new RegExp(`shows (\\d+) late fees of ${MONEY} each\\.`).exec(item.prompt)
  if (m) return solveOp(item, sInt(Number(m[1])), '×', whole(m[2]))
  m = match(item.prompt, new RegExp(`Over (\\d+) months, fees changed your bank balance by ${MONEY}`))
  return solveOp(item, whole(m[2]), '÷', sInt(Number(m[1])))
})

/** Three or more stories for each Negatives skill (format 'word'). */
export const NEGATIVE_WORD_TEMPLATES: ItemTemplate[] = [
  meaningForecast, meaningSeaLevel, meaningOverdraft,
  compareTowns, compareAccounts, compareTrail,
  absBill, absTemperature, absElevation,
  addTemperature, addYards, addGarage,
  subTemperature, subElevation, subGarage,
  decBank, decProfit, decTemperature,
  mdTemperature, mdDiver, mdFees,
]
