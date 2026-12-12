import type { Rng } from '../rng'
import type { Choice, Item } from '../types'
import { decEq, decText } from '../decimals'
import { parseDecimal } from '../answers'
import { choiceIdFor, formatNumber as fmt } from './distractors'
import type { Wrong } from './distractors'
import type { ChoiceCount, ItemTemplate } from './generator'
import { baseTimesExp, swappedPower, exprWrongs, powerZeros, rootWrongList, speakPrompt, storyExprWrongs, storyPowerWrongs, storyRootWrongs, sumFirstWrongs } from './exponentCommon'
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
 * n choices over numbers above 0 whose key sits at an even place among them, made of the story's tagged slips. The
 * wrongs are deduplicated in order (a value listed twice keeps its first tag, so a tag never depends on the seed) and
 * split into those below and above the key. The key's rank r (how many choices are smaller) is drawn evenly from the
 * ranks the wrongs allow, so it is not always the largest (a room's area beats 2s and 4s) or the smallest (a root is
 * below n ÷ 2 and n). A side short of wrongs adds near misses tagged 'unknown', spread from one of that side's own wrongs
 * (10, 20, 5, 30, 2 … further out), never from the key: near misses built around the key would leave it in the middle
 * of the only cluster (Task 10 fix round 1). A near miss is never 1 from the key and never the mirror of a listed value
 * across the key, so the key is not the middle of x − d, x, x + d (R13).
 */
export function rankedChoices(rng: Rng, value: number, wrongs: (Wrong | null)[], n: ChoiceCount): Choice[] {
  const pool: Wrong[] = []
  for (const w of wrongs) {
    if (w === null || w.value === value || w.value <= 0 || !Number.isFinite(w.value) || pool.some(o => o.value === w.value)) continue
    // Never both neighbours: the key flanked by x − 1 and x + 1 is a giveaway.
    if (Math.abs(w.value - value) === 1 && pool.some(o => o.value === 2 * value - w.value)) continue
    pool.push(w)
  }
  const below = pool.filter(w => w.value < value), above = pool.filter(w => w.value > value)
  // How many choices each side can hold: its wrongs, and two near misses when it has a wrong to spread from.
  const room = (side: Wrong[]): number => (side.length ? side.length + 2 : 0)
  const tagged = (side: Wrong[]): boolean => side.some(w => w.error !== 'unknown')
  // Ranks the wrongs allow, keeping at least one tagged slip among the choices when the story has one.
  const ranks: number[] = []
  for (let r = Math.max(0, n - 1 - room(above)); r <= Math.min(n - 1, room(below)); r++) {
    if (!tagged(pool) || (r > 0 && tagged(below)) || (r < n - 1 && tagged(above))) ranks.push(r)
  }
  const r = ranks.length ? rng.pick(ranks) : Math.min(n - 1, below.length)
  const listed: Wrong[] = [...pool]
  const take = (side: Wrong[], k: number, sign: 1 | -1, anchors: Wrong[] = side): Wrong[] => {
    // Tagged slips first, then the 'unknown' ones.
    const out = [...rng.shuffle(side.filter(w => w.error !== 'unknown')), ...rng.shuffle(side.filter(w => w.error === 'unknown'))].slice(0, k)
    const from = rng.shuffle(anchors)
    for (const d of [10, 20, 5, 30, 2, 40, 50, 60, 80, 100]) {
      for (const w of from) {
        if (out.length >= k) break
        const v = w.value + sign * d
        // Stay on this side of the key, more than 1 away, and never the mirror of a listed value.
        if (v <= 0 || sign * (v - value) <= 1 || listed.some(o => o.value === v || o.value === 2 * value - v)) continue
        const fill: Wrong = { value: v, error: 'unknown' }
        out.push(fill); listed.push(fill)
      }
    }
    return out
  }
  const picked = [...take(below, r, -1), ...take(above, n - 1 - r, 1)]
  // A side that ran out: the rest come from the other side.
  if (picked.length < n - 1) picked.push(...take(above.filter(w => !picked.includes(w)), n - 1 - picked.length, 1, above))
  if (picked.length < n - 1) picked.push(...take(below.filter(w => !picked.includes(w)), n - 1 - picked.length, -1, below))
  return rng.shuffle([{ id: choiceIdFor(value), label: fmt(value) }, ...picked.slice(0, n - 1).map(w => ({ id: choiceIdFor(w.value), label: fmt(w.value), error: w.error }))])
}

/** Typed half the time, else n choices (rankedChoices). */
function numberStory(rng: Rng, n: ChoiceCount, skillId: string, prompt: string, value: number, wrongs: (Wrong | null)[], extra: Partial<Made>, typedOnly = false): Made {
  const base = { skillId, format: 'word' as const, prompt, speak: speakPrompt(prompt), ...extra }
  if (typedOnly || rng.next() < 0.5) return { ...base, answer: { kind: 'number', value } }
  return { ...base, answer: { kind: 'choice', choiceId: choiceIdFor(value) }, choices: rankedChoices(rng, value, wrongs, n) }
}

// ---------- exp-evaluate ----------

const EVAL = 'exp-evaluate'

/**
 * The area of a square room, sides 8, 9, 11 and 12 feet (a square in the times table, not 10). Wrongs: the side doubled
 * (base × exponent, concept), s(s + 1) (fact) and the distance around (4s, concept; storyPowerWrongs).
 */
const evalRoom = story(EVAL, 'room', (rng, { choices }) => {
  const s = rng.pick([8, 9, 11, 12])
  const room = rng.pick(['bedroom', 'home office', 'living room', 'storage room', 'meeting room'])
  const floor = rng.pick(['carpet', 'vinyl flooring', 'wood flooring', 'floor tile'])
  const prompt = `A square ${room} measures ${s} feet on each side. How many square feet of ${floor} will cover the whole floor?`
  const wrongs: Wrong[] = [baseTimesExp(s, 2), { value: s * (s + 1), error: 'fact' }, ...storyPowerWrongs(s, 2)]
  return numberStory(rng, choices, EVAL, prompt, s * s, wrongs, { expOperands: { base: s, exp: 2 } })
}, item => { const s = numIn(item.prompt, /measures (\d+) feet/); return answerFor(item, s * s) })

/**
 * The space inside a cube: crates 2, 4 or 5 feet (not 3: 3 × 3 and 3³ repeat 3² and the key), a storage unit 10 feet.
 * Wrongs: b × 3 and 3ᵇ (concept; the one slip above the key for a crate), a zero off for 10
 * (placeValue; 100 keeps this tag, as in classify.ts), one face (b², concept; storyPowerWrongs), and one factor too many
 * (b⁴, 'unknown').
 */
const evalCrate = story(EVAL, 'crate', (rng, { choices }) => {
  const b = rng.pick([2, 4, 5, 10])
  const thing = b === 10 ? 'storage unit' : rng.pick(['shipping crate', 'packing crate', 'storage bin'])
  const prompt = `A ${thing} is a cube that measures ${b} feet on each side. How many cubic feet of space are inside it?`
  const wrongs: Wrong[] = [baseTimesExp(b, 3), swappedPower(b, 3), ...(b === 10 ? powerZeros(3) : []), ...storyPowerWrongs(b, 3), { value: b ** 4, error: 'unknown' }]
  return numberStory(rng, choices, EVAL, prompt, b ** 3, wrongs, { expOperands: { base: b, exp: 3 } })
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
 * Wrongs for √n (rootWrongList): halved and n itself (concept), a zero off for 20–100 (placeValue); the area shared
 * among four sides (n ÷ 4, concept; storyRootWrongs); and, for the small squares only, the root one less ('unknown'),
 * so a smaller wrong is there to pick from. A round side (the lot) never gets k − 1 beside it.
 */
const rootStory = (rng: Rng, n: ChoiceCount, prompt: string, k: number): Made =>
  numberStory(rng, n, ROOT, prompt, k, [...rootWrongList(k * k, k), ...storyRootWrongs(k * k, k), ...(k % 10 === 0 ? [] : [{ value: k - 1, error: 'unknown' as const }])], { expOperands: { base: k, exp: 2 } })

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
 * A story worked as an expression with a power (kept in expOperands.expr; the prompt does not show it). Wrongs: the
 * story's own set-up slips first (storyExprWrongs: the square dropped, the fee or the island left out, one rug), then
 * the expression's tagged wrongs (exprWrongs, sumFirstWrongs); all concept. Any 10 times the answer or more is left out
 * (a left-to-right reading of 12² − 3² is (144 − 3)², which no one would offer for a floor).
 */
function oooStory(rng: Rng, n: ChoiceCount, prompt: string, toks: Tok[]): Made {
  const value = reduce(toks)!
  const wrongs = [...storyExprWrongs(toks), ...exprWrongs(toks), ...sumFirstWrongs(toks)].filter(w => w && w.value < 10 * value)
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
  if (typedOnly || rng.next() < 0.5) {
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

