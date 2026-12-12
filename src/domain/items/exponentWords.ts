import type { Rng } from '../rng'
import type { Choice, Item } from '../types'
import { decEq, decText } from '../decimals'
import { parseDecimal } from '../answers'
import { choiceIdFor, formatNumber as fmt } from './distractors'
import type { Wrong } from './distractors'
import type { ChoiceCount, ItemTemplate } from './generator'
import { exprWrongs, speakPrompt, storyExprWrongs, sumFirstWrongs } from './exponentCommon'
import { answerFor, firstPower } from './exponents'
import { render, reduce } from './orderOfOps'
import type { Tok } from './orderOfOps'
import { isNormalised, sciChoices, sciId, sciSpeak, sciText, sciValue, scisIn, standardAnswer, standardText } from './sciNotation'
import type { Sci } from './sciNotation'
import type { Made } from './wholeOpsCommon'

/**
 * Adult-context story problems for the four Exponents skills with a word format (spec §4, §7.2): room and floor areas,
 * square tiles, a square garden or lot, storage crates, keypad codes and switch panels, computer storage, distances to
 * the sun, the size of a cell or a virus, population figures. Every template is format 'word' with id
 * `${skillId}.story.<name>` and needs no picture. Wrong choices come from the Task 8–9 tagged builders, so a typed wrong
 * answer gets the matching choice's tag (classify.ts). The read-aloud is speakMath (sciSpeak for powers of ten) and never
 * says the answer. Each solve() re-reads the prompt.
 */

function story(skillId: string, name: string, make: ItemTemplate['make'], solve: ItemTemplate['solve']): ItemTemplate {
  return { id: `${skillId}.story.${name}`, skillId, format: 'word', make, solve }
}

function match(text: string, re: RegExp): RegExpExecArray {
  const m = re.exec(text)
  if (!m) throw new Error(`no ${re} in "${text}"`)
  return m
}
const numIn = (text: string, re: RegExp): number => Number(match(text, re)[1].replace(/,/g, ''))

/**
 * n choices over numbers above 0, all of them the story's own slips (no made-up near misses), or null when its slips
 * cannot hide the key; the story is then typed. Ruling T7: no single fixed rule may find the key more often than chance
 * + 15 points (n = 2: 65%, n = 3: 48%, n = 4: 40%). So:
 * - Every set of n − 1 slips is considered (deduplicated in order: a value listed twice keeps its first tag, so a tag
 *   never depends on the seed). A set is kept when it holds a tagged slip, and when the key is not the one choice that
 *   is a perfect square, has the most trailing zeros, stands alone (singlesOut) or is the only one in a group.
 * - The key's rank (how many choices are smaller) is drawn evenly from the ranks the kept sets allow, then a set with
 *   that rank. Every rank must be open (the key can sit anywhere), so each rank rule finds the key 1 time in n; when
 *   one is closed (a root has almost no slip below it): null.
 * The key is never the middle of x − 1, x, x + 1 (R13): the pool never holds both neighbours.
 */
export function rankedChoices(rng: Rng, value: number, wrongs: (Wrong | null)[], n: ChoiceCount): Choice[] | null {
  const pool: Wrong[] = []
  for (const w of wrongs) {
    if (w === null || w.value === value || w.value <= 0 || !Number.isFinite(w.value) || pool.some(o => o.value === w.value)) continue
    // Never both neighbours: the key flanked by x − 1 and x + 1 is a giveaway.
    if (Math.abs(w.value - value) === 1 && pool.some(o => o.value === 2 * value - w.value)) continue
    pool.push(w)
  }
  const byRank = new Map<number, Wrong[][]>()
  for (const set of subsets(pool, n - 1)) {
    if (!set.some(w => w.error !== 'unknown') || singlesOut(value, set.map(w => w.value), Math.floor(n / 2))) continue
    const r = set.filter(w => w.value < value).length
    byRank.set(r, [...(byRank.get(r) ?? []), set])
  }
  const ranks = [...byRank.keys()].sort((a, b) => a - b)
  if (ranks.length < n) return null
  // Within the rank, the sets with the most tagged slips.
  const sets = byRank.get(rng.pick(ranks))!
  const tags = (set: Wrong[]): number => set.filter(w => w.error !== 'unknown').length
  const most = Math.max(...sets.map(tags))
  const picked = rng.pick(sets.filter(set => tags(set) === most))
  return rng.shuffle([{ id: choiceIdFor(value), label: fmt(value) }, ...picked.map(w => ({ id: choiceIdFor(w.value), label: fmt(w.value), error: w.error }))])
}

/** Every k-element subset of xs, in order. */
function subsets<T>(xs: T[], k: number): T[][] {
  if (k === 0) return [[]]
  return xs.flatMap((x, i) => subsets(xs.slice(i + 1), k - 1).map(rest => [x, ...rest]))
}

/**
 * True when one simple rule picks out the key in a group of at most `most` choices (1: alone): the perfect squares or cubes,
 * the most trailing zeros, the choices with no other within 2–100 (or a tenth of the larger, for big numbers), the
 * choices with such a neighbour, or the choice farthest from its nearest neighbour (final review M1); with 4 choices, also the middle choice (middleOf). With 4 choices a group of 2 holding
 * the key is already a 50% guess, so most = n ÷ 2.
 */
export function singlesOut(key: number, others: number[], most = 1): boolean {
  const all = [key, ...others]
  const alone = (pred: (v: number) => boolean): boolean => pred(key) && others.filter(pred).length < most
  const square = (v: number): boolean => Number.isInteger(v) && Number.isInteger(Math.sqrt(v))
  const cube = (v: number): boolean => Number.isInteger(v) && v > 0 && Math.round(Math.cbrt(v)) ** 3 === v
  const zeros = (v: number): number => { let k = 0; while (Number.isInteger(v) && v !== 0 && v % 10 === 0) { v /= 10; k++ } return k }
  const near = (a: number, b: number): boolean => { const d = Math.abs(a - b); return d >= 2 && d <= Math.max(100, Math.max(a, b) / 10) }
  const isolated = (v: number): boolean => !all.some(o => o !== v && near(v, o))
  // The farthest from its nearest neighbour, on the choices' own scale (final review M1: "near" is any gap up to 100, so
  // {11, 91, 14} looked clustered while 91 stood out).
  const gap = (v: number): number => Math.min(...all.filter(o => o !== v).map(o => Math.abs(o - v)))
  const farthest = (v: number): boolean => all.length >= 3 && gap(v) === Math.max(...all.map(gap))
  return alone(square) || alone(cube) || (zeros(key) > 0 && alone(v => zeros(v) >= zeros(key))) || alone(isolated) || alone(v => !isolated(v)) || alone(farthest) || middleOf(key, others)
}

/**
 * Four or more choices: the key is the inner choice nearest the midpoint of the smallest and largest (the "middle"
 * guess). With three, the middle is a rank, which rankedChoices already spreads.
 */
function middleOf(key: number, others: number[]): boolean {
  if (others.length < 3) return false
  const all = [key, ...others].sort((a, b) => a - b)
  const mid = (all[0] + all[all.length - 1]) / 2
  const inner = all.slice(1, -1)
  if (!inner.includes(key)) return false
  return inner.every(v => v === key || Math.abs(v - mid) > Math.abs(key - mid))
}

/** Typed half the time, else n choices (rankedChoices); typed when the story's slips cannot hide the key. */
function numberStory(rng: Rng, n: ChoiceCount, skillId: string, prompt: string, value: number, wrongs: (Wrong | null)[], extra: Partial<Made>, typedOnly = false): Made {
  const base = { skillId, format: 'word' as const, prompt, speak: speakPrompt(prompt), ...extra }
  const choices = typedOnly || rng.next() < 0.5 ? null : rankedChoices(rng, value, wrongs, n)
  if (!choices) return { ...base, answer: { kind: 'number', value } }
  return { ...base, answer: { kind: 'choice', choiceId: choiceIdFor(value) }, choices }
}

// ---------- exp-evaluate ----------

const EVAL = 'exp-evaluate'

/**
 * The area of a square room, sides 8, 9, 11 and 12 feet (a square in the times table, not 10). Always typed: the key is
 * a perfect square and its honest slips are not (the side doubled, s(s + 1), the distance around 4s), so "pick the
 * square" found it 79–94% of the time (Ruling T7); squares made up to hide it left a tagged slip or less per item. A
 * typed slip still gets its tag: 2s concept, s(s + 1) fact, 4s concept (classify.ts, storyPowerWrongs).
 */
const evalRoom = story(EVAL, 'room', (rng, { choices }) => {
  const s = rng.pick([8, 9, 11, 12])
  // A living room or meeting room 8 or 9 feet across is not a real one (sample review).
  const room = rng.pick(s >= 11 ? ['bedroom', 'home office', 'living room', 'storage room', 'meeting room'] : ['bedroom', 'home office', 'storage room', 'laundry room'])
  const floor = rng.pick(['carpet', 'vinyl flooring', 'wood flooring', 'floor tile'])
  const prompt = `A square ${room} measures ${s} feet on each side. How many square feet of ${floor} will cover the whole floor?`
  return numberStory(rng, choices, EVAL, prompt, s * s, [], { expOperands: { base: s, exp: 2 } }, true)
}, item => { const s = numIn(item.prompt, /measures (\d+) feet/); return answerFor(item, s * s) })

/**
 * The space inside a cube: crates 2, 4 or 5 feet, a storage unit 10 feet. Always typed, as the room is (Ruling T7,
 * amended): the key is a perfect cube and none of its honest slips is (b × 3, 3ᵇ, one face b², b⁴, 100 or 10,000 for
 * the storage unit), so "pick the cube" found it every time. A typed slip still gets its tag (classify.ts: 3b and 3ᵇ
 * concept, a zero off placeValue, b² concept from storyPowerWrongs).
 */
const evalCrate = story(EVAL, 'crate', (rng, { choices }) => {
  const b = rng.pick([2, 4, 5, 10])
  const thing = b === 10 ? 'storage unit' : rng.pick(['shipping crate', 'packing crate', 'storage bin'])
  const prompt = `A ${thing} is a cube that measures ${b} feet on each side. How many cubic feet of space are inside it?`
  return numberStory(rng, choices, EVAL, prompt, b ** 3, [], { expOperands: { base: b, exp: 3 } }, true)
}, item => { const b = numIn(item.prompt, /measures (\d+) feet/); return answerFor(item, b ** 3) })

/**
 * A count written as a power: switch panels (2⁴–2¹⁰ settings) and keypad codes (10³–10⁶). Always typed: every honest
 * wrong of 2ᵉ but one is smaller, and 10ᵉ is the only round number among its wrongs (Task 10 fix round 1). A typed
 * slip still gets the symbolic tags (classify.ts: base × exponent, swapped, a zero off).
 */
const evalCodes = story(EVAL, 'codes', (rng, { choices }) => {
  const two = rng.next() < 0.5
  const b = two ? 2 : 10
  const e = two ? rng.int(4, 10) : rng.int(3, 6)
  const prompt = two
    ? `A control panel has ${e} switches, and each one is either on or off. That makes 2${sup(e)} different ways to set them. How many ways is that?`
    : `A door keypad code is ${e} digits long, and each digit can be 0 to 9. That makes 10${sup(e)} possible codes. How many codes is that?`
  return numberStory(rng, choices, EVAL, prompt, b ** e, [], { expOperands: { base: b, exp: e } }, true)
}, item => {
  const m = match(item.prompt, /(2|10)([⁰¹²³⁴⁵⁶⁷⁸⁹]+) (?:different|possible)/)
  return answerFor(item, Number(m[1]) ** unsup(m[2]))
})

const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹'
const sup = (n: number): string => [...String(n)].map(d => SUP[Number(d)]).join('')
const unsup = (s: string): number => Number([...s].map(c => SUP.indexOf(c)).join(''))

// ---------- sqrt ----------

const ROOT = 'sqrt'

/**
 * Root stories are typed (Ruling T7). Every honest slip of a small root is larger than it (halved, n itself, n ÷ 4),
 * so choices put the key at the bottom; for a round side (20, 30, 50, 100) the slips below it (k ÷ 10, the zeros
 * dropped as in 2,500 -> 25) are the only choices without a trailing zero. A typed slip still gets its tag
 * (classify.ts: rootWrongList, storyRootWrongs).
 */
const rootStory = (rng: Rng, n: ChoiceCount, prompt: string, k: number): Made =>
  numberStory(rng, n, ROOT, prompt, k, [], { expOperands: { base: k, exp: 2 } }, true)

/** The side of a square garden or patio from its area, sides 4–15 feet. */
const rootGarden = story(ROOT, 'garden', (rng, { choices }) => {
  const k = rng.int(4, 15)
  const place = rng.pick(['vegetable garden', 'flower bed', 'patio', 'herb garden'])
  return rootStory(rng, choices, `A square ${place} covers ${fmt(k * k)} square feet. How many feet long is each side?`, k)
}, item => answerFor(item, Math.round(Math.sqrt(numIn(item.prompt, /covers ([\d,]+) square feet/)))))

/** The side of a large square area: 400 (a two-car garage), 900, 2,500 and 10,000 square feet (spec §7.2). */
const LOTS: Record<number, string> = { 20: 'two-car garage floor', 30: 'backyard', 50: 'building lot', 100: 'parking lot' }
const rootLot = story(ROOT, 'lot', (rng, { choices }) => {
  const k = rng.pick([20, 30, 50, 100])
  return rootStory(rng, choices, `A square ${LOTS[k]} covers ${fmt(k * k)} square feet. How many feet long is each side?`, k)
}, item => answerFor(item, Math.round(Math.sqrt(numIn(item.prompt, /covers ([\d,]+) square feet/)))))

/** Square tiles on a square floor, 4–15 along each wall. */
const rootTiles = story(ROOT, 'tiles', (rng, { choices }) => {
  const k = rng.int(4, 15)
  const room = rng.pick(['bathroom', 'laundry room', 'kitchen', 'entryway'])
  return rootStory(rng, choices, `A square ${room} floor is covered by ${fmt(k * k)} square tiles, with the same number along each wall. How many tiles run along each wall?`, k)
}, item => answerFor(item, Math.round(Math.sqrt(numIn(item.prompt, /covered by ([\d,]+) square tiles/)))))

// ---------- exp-order-of-ops ----------

const OOO = 'exp-order-of-ops'

/**
 * A story worked as an expression with a power (kept in expOperands.expr; the prompt does not show it). Wrongs, in the
 * classifier's order so a value keeps one tag: the expression's tagged wrongs (exprWrongs, sumFirstWrongs; concept),
 * then the story's own slips (storyExprWrongs: the square dropped, one power as base × exponent, the price paid on the
 * fee, concept; the fee, the island or the price left out, one rug, lostTrack). Any 10 times the answer or more is left out
 * (a left-to-right reading of 12² − 3² is (144 − 3)², which no one would offer for a floor), and so is any tenth of it or
 * less (10 − 3² = 1 square foot of a 10-foot kitchen's floor; sample review).
 */
function oooStory(rng: Rng, n: ChoiceCount, prompt: string, toks: Tok[]): Made {
  const value = reduce(toks)!
  const wrongs = [...exprWrongs(toks), ...sumFirstWrongs(toks), ...storyExprWrongs(toks)].filter(w => w && w.value < 10 * value && w.value > value / 10)
  return numberStory(rng, n, OOO, prompt, value, wrongs, { expOperands: { ...firstPower(toks), expr: render(toks) } })
}
/** Pavers for a square patio plus delivery: price × side² + fee. */
const oooPatio = story(OOO, 'patio', (rng, { choices }) => {
  const s = rng.int(4, 10), p = rng.int(2, 9), f = rng.pick([25, 30, 35, 40, 45, 50, 60, 75])
  const prompt = `A square patio is ${s} feet on each side. Pavers cost $${p} per square foot, and delivery costs $${f}. How many dollars does the patio cost in all?`
  return oooStory(rng, choices, prompt, [p, '×', s, '^', 2, '+', f])
}, item => {
  const s = numIn(item.prompt, /is (\d+) feet/), p = numIn(item.prompt, /cost \$(\d+) per/), f = numIn(item.prompt, /costs \$(\d+)\./)
  return answerFor(item, p * s * s + f)
})

/** The floor of a square kitchen left uncovered by a square island: a² − b². */
const oooIsland = story(OOO, 'island', (rng, { choices }) => {
  const a = rng.int(10, 15), b = rng.int(3, 5)
  const prompt = `A square kitchen is ${a} feet on each side. A square island ${b} feet on each side stands in the middle. How many square feet of floor are not under the island?`
  return oooStory(rng, choices, prompt, [a, '^', 2, '-', b, '^', 2])
}, item => {
  const a = numIn(item.prompt, /kitchen is (\d+) feet/), b = numIn(item.prompt, /island (\d+) feet/)
  return answerFor(item, a * a - b * b)
})

/** Several square rugs side by side: count × side². */
const oooRugs = story(OOO, 'rugs', (rng, { choices }) => {
  const c = rng.int(2, 4), s = rng.int(3, 8)
  const prompt = `You buy ${c} square rugs, and each one is ${s} feet on each side. How many square feet of floor can the rugs cover together, without overlapping?`
  return oooStory(rng, choices, prompt, [c, '×', s, '^', 2])
}, item => {
  const c = numIn(item.prompt, /buy (\d+) square/), s = numIn(item.prompt, /is (\d+) feet/)
  return answerFor(item, c * s * s)
})

// ---------- sci-notation ----------

const SCI = 'sci-notation'

/** A mantissa: one place most of the time (2.7), else a whole digit (3); never a trailing 0. hi caps it (tenths). */
function mantissaOf(rng: Rng, lo = 10, hi = 99): Sci['mantissa'] {
  if (rng.next() < 0.25) return { units: rng.int(Math.ceil(lo / 10), Math.floor(hi / 10)), places: 0 }
  for (;;) { const u = rng.int(lo, hi); if (u % 10 !== 0) return { units: u, places: 1 } }
}
const tenths = (x: string): Sci['mantissa'] => parseDecimal(x)!

/**
 * Typed: "… about 2.7 × 10⁶ … Write this population as a regular number." (the whole-number pad when large, the
 * 6-place decimal pad when small). Choices: "… about 2,700,000 … Which shows this population in scientific notation?"
 * (sciChoices: point moved, sign flipped, not normalised; no repeated or flanking exponent).
 */
function sciStory(rng: Rng, n: ChoiceCount, s: Sci, head: (shown: string) => string, what: string, typedOnly = false): Made {
  const base = { skillId: SCI, format: 'word' as const }
  // Four choices are typed: a story's exponents sit in a narrow range, so its ends push the key to the top or the bottom
  // of four (Ruling T7: 45% the largest for populations).
  if (typedOnly || n === 4 || rng.next() < 0.5) {
    const prompt = `${head(sciText(s))} Write this ${what} as a regular number.`
    return { ...base, prompt, speak: sciSpeak(prompt), ...standardAnswer(s) }
  }
  const prompt = `${head(standardText(s))} Which shows this ${what} in scientific notation?`
  return {
    ...base, prompt, speak: sciSpeak(prompt), expOperands: { mantissa: s.mantissa, exp: s.exp },
    answer: { kind: 'choice', choiceId: sciId(s) }, choices: sciChoices(rng, s, n),
  }
}

/** Typed: the regular number; choices: the normalised choice worth the regular number in the prompt. */
function solveSci(item: Item): string {
  if (item.answer.kind !== 'choice') return decText(sciValue(scisIn(item.prompt)[0]))
  const std = parseDecimal(match(item.prompt, /about ([\d,.]*\d) /i)[1])!
  return item.choices!.find(c => { const [x] = scisIn(c.label); return isNormalised(x.mantissa) && decEq(sciValue(x), std) })!.id
}

/** Distances from the sun (mean, rounded), in miles or kilometers: exponents 7 and 8, so typed only (see sciChoices' ends). */
const PLANETS: [string, string, number, string, number][] = [
  ['Mercury', '3.6', 7, '5.8', 7], ['Venus', '6.7', 7, '1.08', 8], ['Earth', '9.3', 7, '1.5', 8],
  ['Mars', '1.42', 8, '2.28', 8], ['Jupiter', '4.84', 8, '7.78', 8], ['Saturn', '8.86', 8, '1.43', 9],
]
const sciSun = story(SCI, 'sun', (rng, { choices }) => {
  for (;;) {
    const [planet, mi, emi, km, ekm] = rng.pick(PLANETS)
    const miles = rng.next() < 0.5
    const s: Sci = miles ? { mantissa: tenths(mi), exp: emi } : { mantissa: tenths(km), exp: ekm }
    if (s.exp > 8) continue // Saturn in kilometers is over 999,999,999
    const unit = miles ? 'miles' : 'kilometers'
    return sciStory(rng, choices, s, x => `A science article says ${planet} is about ${x} ${unit} from the sun.`, 'distance', true)
  }
}, solveSci)

/**
 * Populations: a village (10³), a town (10⁴), a city (10⁵–10⁶), a state (10⁶ up to 4 × 10⁷) or a country (10⁷, or up to 3.4 × 10⁸). The spread
 * keeps the key off the same end of the choices' exponents (the ends of the range force sciChoices' side).
 */
const sciPopulation = story(SCI, 'population', (rng, { choices }) => {
  const place = rng.pick(['village', 'town', 'city', 'state', 'country'] as const)
  const exp = place === 'village' ? 3 : place === 'town' ? 4 : place === 'city' ? rng.int(5, 6) : place === 'state' ? rng.int(6, 7) : rng.int(7, 8)
  // States up to about 40 million (California), countries up to about 340 million.
  const s: Sci = { mantissa: exp === 8 ? mantissaOf(rng, 11, 34) : place === 'state' && exp === 7 ? mantissaOf(rng, 11, 40) : mantissaOf(rng), exp }
  return sciStory(rng, choices, s, x => `About ${x} people live in a ${place}.`, 'population')
}, solveSci)

/** File sizes in bytes: an email (10³), a document (10⁴), a spreadsheet (10⁵), a photo or song (10⁶), a video clip (10⁷), a movie (10⁸). */
const FILES: [string, number, number, number][] = [
  ['A short email', 3, 20, 90], ['A text document', 4, 15, 60], ['A spreadsheet', 5, 12, 95], ['A phone photo', 6, 15, 99],
  ['A song file', 6, 30, 99], ['A short video clip', 7, 12, 99], ['A full-length movie', 8, 70, 99],
]
const sciStorage = story(SCI, 'storage', (rng, { choices }) => {
  const [file, exp, lo, hi] = rng.pick(FILES)
  const s: Sci = { mantissa: mantissaOf(rng, lo, hi), exp }
  return sciStory(rng, choices, s, x => `${file} takes up about ${x} bytes of storage.`, 'size')
}, solveSci)

/** Tiny sizes in millimeters (rounded published figures): cells, a bacterium, viruses, a hair, pollen, a sheet of paper. */
const TINY: [string, string, string, number, string[]][] = [
  ['A red blood cell', 'across', 'width', -3, ['7', '7.5', '8']],
  ['A bacterium', 'long', 'length', -3, ['1', '1.5', '2', '3', '5']],
  ['A flu virus', 'across', 'width', -4, ['1', '1.2']],
  ['A cold virus', 'across', 'width', -5, ['3']],
  ['A human hair', 'wide', 'width', -2, ['5', '7', '8', '9']],
  ['A grain of pollen', 'across', 'width', -2, ['2', '3', '5']],
  ['A sheet of printer paper', 'thick', 'thickness', -1, ['1']],
]
const sciTiny = story(SCI, 'tiny', (rng, { choices }) => {
  const [what, dim, size, exp, ms] = rng.pick(TINY)
  const s: Sci = { mantissa: tenths(rng.pick(ms)), exp }
  return sciStory(rng, choices, s, x => `${what} is about ${x} millimeters ${dim}.`, size)
}, solveSci)

/** Word stories for exp-evaluate, sqrt, exp-order-of-ops and sci-notation (exp-meaning has no word format). */
export const EXPONENT_WORD_TEMPLATES: ItemTemplate[] = [
  evalRoom, evalCrate, evalCodes, rootGarden, rootLot, rootTiles, oooPatio, oooIsland, oooRugs,
  sciSun, sciPopulation, sciStorage, sciTiny,
]

