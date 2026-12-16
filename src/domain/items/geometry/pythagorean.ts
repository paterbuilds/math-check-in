import type { Rng } from '../../rng'
import type { GeometryVisual, Item } from '../../types'
import { decText } from '../../decimals'
import type { ItemTemplate } from '../generator'
import { CENTIMETERS, FEET, INCHES, METERS, YARDS, decimalNums, geoMade, geoAnswer, roundAsk, shapeVisual, sideLabel, tplFor } from './geoCommon'
import type { GeoOperands, Span, Unit } from './geoCommon'
import { sqrtRounded, wholeSqrt } from './round'

/**
 * Task G8: pythagorean (Stage 5 §7.2). Calculator on, with √ and x²; the formula sheet is open (Ruling F5), so the items
 * measure seeing the right triangle in a setting and using the theorem the right way round: add the squares for the long
 * side, take one from the other for a short side. Every given length is whole and both legs are at most 30. A whole triple
 * (3-4-5, 5-12-13, 8-15-17, 7-24-25 and their multiples) is exact and asks no rounding; any other answer is a non-whole
 * square root, asked "Round to the nearest tenth." (geoOperands.dims.roundPlaces 1, Ruling G5) and keyed by sqrtRounded
 * on BigInt (no π, so no alsoAccept). Every template types on the decimal pad, always, with no choices (Ruling G27 amended). Prompts never print the formula.
 * geoOperands: rightTriangle {a, b} hypotenuse, or {a, c} leg (a the leg given, c the hypotenuse); wrong answers come from
 * geoCommon rightTriangleWrongs.
 */

const SKILL = 'pythagorean'
const tpl = tplFor(SKILL)
/**
 * Always typed, on the decimal pad (Ruling G27 amended, G8 fix round 1). The honest wrongs differ from the key in form (a
 * squared sum or a sum of sides is whole, a root wrong has a tenth), so a mixed choice set gives the key away by how it is
 * written; written like the key, they fall on one side of it (the long side's roots are all shorter, as Ruling G10), so no
 * fair set exists. A typed wrong still gets its tag (geoCommon rightTriangleWrongs).
 */
const made = (rng: Rng, n: Parameters<typeof geoMade>[1], base: Parameters<typeof geoMade>[2], op: GeoOperands) => geoMade(rng, n, base, op, { kind: 'decimal', typedOnly: true })
/** "2 feet", "1 foot": a whole length with its unit, singular for one. */
const qty = (n: number, u: Unit): string => `${n} ${n === 1 ? u.one : u.many}`
const ft = (n: number): string => qty(n, FEET)
const inch = (n: number): string => qty(n, INCHES)
const yd = (n: number): string => qty(n, YARDS)
const TENTH = roundAsk(1)

type Ask = 'hypotenuse' | 'leg'
/** The vertical leg (legA on the picture) and the leg along the bottom (legB). */
type Leg = 'up' | 'across'

/** Every whole triple [up, across, long side] with both legs ≤ 30, either leg standing up. */
const TRIPLES: [number, number, number][] = [[3, 4, 5], [5, 12, 13], [8, 15, 17], [7, 24, 25]].flatMap(([p, q, r]) => {
  const out: [number, number, number][] = []
  for (let k = 1; k * q <= 30; k++) out.push([k * p, k * q, k * r], [k * q, k * p, k * r])
  return out
})

/** A right triangle's whole lengths: the two legs, and the long side when it is whole (a triple or a short side asked). */
interface Tri { up: number; across: number; long: number }
/** What an item gives: both legs for the long side, or the long side and one leg for the other leg. */
interface Pick { ask: Ask; tri: Tri; exact: boolean; missing?: Leg }

/**
 * A setting: its unit, realistic spans for the leg that stands up and the leg along the ground, the proportion it allows
 * (across ÷ up), the leg a short-side item asks, and its sentences (in words with the numbers; on a picture without).
 */
interface Setting {
  u: Unit; up: Span; across: Span; ratio: Span; asks: Leg
  long: (up: number, across: number) => string
  short: (given: number, long: number) => string
  picture: { long: string; short: string }
}

const SETTINGS: Setting[] = [
  {
    u: FEET, up: [8, 30], across: [3, 10], ratio: [0.2, 0.55], asks: 'up',
    long: (up, across) => `A ladder reaches ${ft(up)} up a wall, and its foot is ${ft(across)} from the wall. How long is the ladder, in feet?`,
    short: (across, long) => `A ladder ${ft(long)} long leans against a wall, with its foot ${ft(across)} from the wall. How high up the wall does it reach, in feet?`,
    picture: { long: 'This ladder leans against a wall. How long is the ladder, in feet?', short: 'This ladder leans against a wall. How high up the wall does it reach, in feet?' },
  },
  {
    u: INCHES, up: [9, 21], across: [16, 30], ratio: [1.3, 1.9], asks: 'up',
    long: (up, across) => `A TV screen is ${inch(across)} wide and ${inch(up)} tall. How long is its diagonal, in inches?`,
    short: (across, long) => `A TV screen is ${inch(across)} wide, and its diagonal is ${inch(long)}. How tall is the screen, in inches?`,
    picture: { long: 'This is a TV screen with its diagonal. How long is the diagonal, in inches?', short: 'This is a TV screen with its diagonal. How tall is the screen, in inches?' },
  },
  {
    u: FEET, up: [2, 3], across: [12, 30], ratio: [4, 30], asks: 'across',
    long: (up, across) => `A wheelchair ramp rises ${ft(up)} over ${ft(across)} along the ground. How long is the ramp, in feet?`,
    short: (up, long) => `A wheelchair ramp is ${ft(long)} long and rises ${ft(up)}. How far does it reach along the ground, in feet?`,
    picture: { long: 'This is the side view of a wheelchair ramp. How long is the ramp, in feet?', short: 'This is the side view of a wheelchair ramp. How far does it reach along the ground, in feet?' },
  },
  {
    u: YARDS, up: [10, 29], across: [11, 30], ratio: [1.05, 2.5], asks: 'up',
    long: (up, across) => `A rectangular parking lot is ${yd(across)} long and ${yd(up)} wide. How many yards is the walk across it from one corner to the opposite corner?`,
    short: (across, long) => `The walk across a rectangular lot from one corner to the opposite corner is ${yd(long)}. The lot is ${yd(across)} long. How wide is the lot, in yards?`,
    picture: { long: 'The picture shows two sides of a rectangular lot and a path across it. How long is the path, in yards?', short: 'The picture shows two sides of a rectangular lot and a path across it. How wide is the lot, in yards?' },
  },
  {
    u: FEET, up: [4, 6], across: [3, 6], ratio: [0.5, 1.5], asks: 'up',
    long: (up, across) => `A wooden gate is ${ft(across)} wide and ${ft(up)} tall. A brace runs across it from one corner to the opposite corner. How long is the brace, in feet?`,
    short: (across, long) => `A brace ${ft(long)} long runs from corner to corner across a wooden gate ${ft(across)} wide. How tall is the gate, in feet?`,
    picture: { long: 'The picture shows a brace across a wooden gate. How long is the brace, in feet?', short: 'The picture shows a brace across a wooden gate. How tall is the gate, in feet?' },
  },
  {
    u: FEET, up: [12, 30], across: [5, 16], ratio: [0.3, 0.8], asks: 'across',
    long: (up, across) => `A wire runs from a point ${ft(up)} up a utility pole to a stake ${ft(across)} from the pole. How long is the wire, in feet?`,
    short: (up, long) => `A wire ${ft(long)} long runs from a point ${ft(up)} up a utility pole to a stake in the ground. How far is the stake from the pole, in feet?`,
    picture: { long: 'A wire runs from a utility pole to a stake in the ground. How long is the wire, in feet?', short: 'A wire runs from a utility pole to a stake in the ground. How far is the stake from the pole, in feet?' },
  },
]

const inSpan = (x: number, [lo, hi]: Span): boolean => x >= lo && x <= hi
const tenth = (n: number): string => decText(sqrtRounded(n, 1))
/**
 * A non-triple is fair when its key (√n to the tenth) is none of the given lengths (copying one is never right) and the
 * squares added for subtracted, or the reverse (√swap), does not round to it too (G8 fix round 1: a ramp rising 1 foot).
 */
const fair = (n: number, swap: number, given: number[]): boolean =>
  !given.some(g => tenth(n) === String(g)) && (swap <= 0 || tenth(swap) !== tenth(n))

/**
 * A triangle for the setting: half the time a whole triple that fits it (when one does), else whole legs in its spans
 * whose long side is not whole. A short side asked: the long side is whole (the nearest whole length to the legs drawn,
 * longer than the given leg), and the asked leg is √(long² − given²), not whole and at most 30. Floats only choose the
 * numbers; every key is worked out exactly (geoCommon, round.ts).
 */
function pickTri(rng: Rng, ask: Ask, up: Span, across: Span, ratio: Span, missing: Leg): { tri: Tri; exact: boolean } {
  const fits = (a: number, b: number): boolean => inSpan(a, up) && inSpan(b, across) && inSpan(b / a, ratio)
  const triples = TRIPLES.filter(([a, b]) => fits(a, b))
  if (triples.length > 0 && rng.next() < 0.5) {
    const [a, b, c] = rng.pick(triples)
    return { tri: { up: a, across: b, long: c }, exact: true }
  }
  for (;;) {
    const a = rng.int(up[0], up[1]), b = rng.int(across[0], across[1])
    if (!fits(a, b)) continue
    if (ask === 'hypotenuse') {
      if (wholeSqrt(a * a + b * b) !== null || !fair(a * a + b * b, Math.abs(a * a - b * b), [a, b])) continue
      return { tri: { up: a, across: b, long: Math.sqrt(a * a + b * b) }, exact: false }
    }
    const given = missing === 'up' ? b : a
    const long = Math.round(Math.hypot(a, b))
    const n = long * long - given * given
    if (long <= given || n > 900 || wholeSqrt(n) !== null || !fair(n, long * long + given * given, [given, long])) continue
    const other = Math.sqrt(n)
    const tri = missing === 'up' ? { up: other, across: b, long } : { up: a, across: other, long }
    if (!inSpan(tri.across / tri.up, ratio)) continue
    return { tri, exact: false }
  }
}

/** The item's geoOperands: legs a, b for the long side; the given leg a and the long side c for a short side. */
function opOf(p: Pick): GeoOperands {
  const round: Record<string, number> = p.exact ? {} : { roundPlaces: 1 }
  if (p.ask === 'hypotenuse') return { figure: 'rightTriangle', ask: 'hypotenuse', dims: { a: p.tri.up, b: p.tri.across, ...round } }
  const given = p.missing === 'up' ? p.tri.across : p.tri.up
  return { figure: 'rightTriangle', ask: 'leg', dims: { a: given, c: p.tri.long, ...round } }
}

/** The question's ending: the rounding when the answer is not whole. */
const ending = (p: Pick): string => (p.exact ? '' : ` ${TENTH}`)

/**
 * The answer worked out again from what the student sees: the long side from two legs (√(x² + y²)), or a short side from
 * the long side and a leg (√(long² − leg²), the long side the larger number), rounded to the tenth when the prompt asks.
 */
function solveFrom(item: Item, ask: Ask, x: number, y: number): string {
  const n = ask === 'hypotenuse' ? x * x + y * y : Math.max(x, y) ** 2 - Math.min(x, y) ** 2
  const v = /nearest tenth/.test(item.prompt) ? Number(decText(sqrtRounded(n, 1))) : Math.sqrt(n)
  return geoAnswer(item, v)
}
const promptNums = (item: Item): [number, number] => {
  const [x, y] = decimalNums(item.prompt)
  return [x, y]
}

// ---------- visual ----------

/** A right triangle on a picture: the two sides given labelled, the asked side "?"; the prompt names the thing and the unit, never a number. */
const visual = (ask: Ask): ItemTemplate => tpl('visual', ask === 'hypotenuse' ? 'longSide' : 'shortSide', (rng, { choices }) => {
  const s = rng.pick(SETTINGS)
  const { tri, exact } = pickTri(rng, ask, s.up, s.across, s.ratio, s.asks)
  const p: Pick = { ask, tri, exact, missing: s.asks }
  const label = (side: Leg | 'long'): string => {
    if (ask === 'hypotenuse') return side === 'long' ? '?' : sideLabel(tri[side], s.u)
    return side === s.asks ? '?' : sideLabel(tri[side], s.u)
  }
  const v = shapeVisual('rightTriangle', { legA: label('up'), legB: label('across'), hyp: label('long') })
  return made(rng, choices, { skillId: SKILL, format: 'visual', visual: v, prompt: `${ask === 'hypotenuse' ? s.picture.long : s.picture.short}${ending(p)}` }, opOf(p))
}, item => {
  const l = (item.visual as Extract<GeometryVisual, { kind: 'shape2d' }>).labels
  const given = [l.legA, l.legB, l.hyp].filter(x => x !== '?').map(x => parseFloat(x!))
  return solveFrom(item, l.hyp === '?' ? 'hypotenuse' : 'leg', given[0], given[1])
})

// ---------- symbolic ----------

const SYMBOLIC_UNITS = [CENTIMETERS, INCHES, FEET, METERS]
/** A right triangle with no setting: legs from 3 to 30, either way round. */
const symbolic = (ask: Ask): ItemTemplate => tpl('symbolic', ask === 'hypotenuse' ? 'longSide' : 'shortSide', (rng, { choices }) => {
  const u = rng.pick(SYMBOLIC_UNITS).many
  const { tri, exact } = pickTri(rng, ask, [3, 30], [3, 30], [0.25, 4], 'up')
  const p: Pick = { ask, tri, exact, missing: 'up' }
  const prompt = ask === 'hypotenuse'
    ? `A right triangle has legs of ${tri.up} and ${tri.across} ${u}. How long is its hypotenuse, in ${u}?`
    : `A right triangle has a hypotenuse of ${tri.long} ${u} and one leg of ${tri.across} ${u}. How long is the other leg, in ${u}?`
  return made(rng, choices, { skillId: SKILL, format: 'symbolic', prompt: `${prompt}${ending(p)}` }, opOf(p))
}, item => solveFrom(item, /hypotenuse,/.test(item.prompt) ? 'hypotenuse' : 'leg', ...promptNums(item)))

// ---------- word ----------

const story = (ask: Ask): ItemTemplate => tpl('word', ask === 'hypotenuse' ? 'longSide' : 'shortSide', (rng, { choices }) => {
  const s = rng.pick(SETTINGS)
  const { tri, exact } = pickTri(rng, ask, s.up, s.across, s.ratio, s.asks)
  const p: Pick = { ask, tri, exact, missing: s.asks }
  const given = s.asks === 'up' ? tri.across : tri.up
  const prompt = ask === 'hypotenuse' ? s.long(tri.up, tri.across) : s.short(given, tri.long)
  return made(rng, choices, { skillId: SKILL, format: 'word', prompt: `${prompt}${ending(p)}` }, opOf(p))
}, item => solveFrom(item, item.templateId.endsWith('longSide') ? 'hypotenuse' : 'leg', ...promptNums(item)))

export const PYTHAGOREAN_TEMPLATES: ItemTemplate[] = [visual('hypotenuse'), visual('leg'), symbolic('hypotenuse'), symbolic('leg'), story('hypotenuse'), story('leg')]
