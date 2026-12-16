import { createRng } from '../../rng'
import { GEOMETRY_SKILLS } from '../../skillmap/geometry'
import type { Rng } from '../../rng'
import type { Dec, GeometryVisual, Item, Shape2d, Shape2dLabel } from '../../types'
import { decAdd, decEq, decMul, decNorm, decSub, decText } from '../../decimals'
import { choiceIdFor, factSlip, formatNumber, noCarry, shiftedPartial } from '../distractors'
import type { Wrong } from '../distractors'
import { speakPrompt } from '../exponentCommon'
import { honestChoices } from '../exponents'
import type { ChoiceCount, ItemTemplate } from '../generator'
import type { Made } from '../wholeOpsCommon'
import { piRationalKeys, piRationalRounded, sqrtRounded, wholeSqrt } from './round'
import { drawnToScale } from './scale'

/**
 * Shared by the Geometry templates (Stage 5 §7.2, §10): the geoOperands vocabulary, each figure's key, and the tagged
 * wrong answers. A template's wrong choices and the classifier's typed-answer tags both come from geoWrongs, in its
 * order, so a typed wrong gets the tag its choice carries (spec §10; a value listed twice keeps its first tag).
 *
 * geoOperands (Item.geoOperands), figure → dims, by ask:
 * - rectangle {l, w}: perimeter, area; missingSide {P, l} (the width of a rectangle of perimeter P and length l);
 *   perimeter with {l, w, door} is a room's walls less a doorway;
 * - square {s}: perimeter, area;
 * - triangle: perimeter {a, b, c} (its three sides); area {b, h} plus optional slant (a slanted side shown or named) and
 *   equal 1 (an isosceles triangle with two slanted sides of `slant`, so it has a perimeter);
 * - parallelogram {b, h, slant}: area;
 * - unitGrid {cols, rows}: area (counting unit squares).
 * Task G5 (calculator on: lengths may have one decimal place; keys are worked out exactly on Dec, see `exact`):
 * - lShape {a, b, c, d, missing}: area; a…d the shape's sides clockwise from the top edge (e = a + c, f = b + d), and
 *   missing the index (0–3) of the one of a…d the picture leaves for the student to work out;
 * - house {w, h, r}: area of a wall w × h under a roof triangle r tall;
 * - yard {l, w, a, b}: area of a yard l × w less a patio a × b;
 * - rectTris {w, h, t}: area of a rectangle w × h with a right triangle t along the bottom and h tall at each end;
 * - twoRects {l, w, l2, w2}: area of two rectangles together (an L-shaped room in words);
 * - box {l, w, h}: volume; cubes {cols, rows, layers}: volume (counting unit cubes).
 * Task G6 (calculator on; every answer rounded, spec §8.4, Rulings G5 and G7):
 * - circle {r} or {d} (the measure the item shows or names), roundPlaces 0 or 1, and part 2 or 4 for a half or a quarter
 *   circle (area only): circumference (2 × π × r = π × d) or area (π × r², ÷ part). See roundedKeys and roundedWrongs.
 * Task G7 (the formula sheet; calculator on): cylinder {r | d, h, roundPlaces} volume or surfaceArea, cone {r | d, h,
 *   slant?, roundPlaces} volume, sphere {r | d, roundPlaces} volume (π items, rounded: c × π ÷ den, see piMeasure); pyramid
 *   {s, h, slant?} volume (square base s), trapezoid {a, b, h, slant?} area (top a, bottom b, slant the right leg), box
 *   {l, w, h} surfaceArea (exact, no rounding; see sheetExactKey).
 * Task G8 (the Pythagorean theorem; calculator on; whole lengths): rightTriangle {a, b} hypotenuse (a and b the legs), or
 *   {a, c} leg (a the leg given, c the hypotenuse; the other leg asked); a whole triple is exact, any other answer is a
 *   non-whole square root with roundPlaces 1 (see underRoot, roundedKeys and rightTriangleWrongs).
 */
export type GeoOperands = NonNullable<Item['geoOperands']>
type Dims = Record<string, number>

/** The perimeter of a figure, or null when its dims do not give one (a triangle with only base and height). */
export function perimeterOf(figure: string, d: Dims): number | null {
  switch (figure) {
    case 'rectangle': return 2 * (d.l + d.w)
    case 'square': return 4 * d.s
    case 'parallelogram': return 2 * (d.b + d.slant)
    case 'unitGrid': return 2 * (d.cols + d.rows)
    case 'triangle':
      if (d.a !== undefined) return d.a + d.b + d.c
      return d.equal === 1 ? d.b + 2 * d.slant : null
  }
  return null
}

/** The area of a figure, or null when its dims do not give one (a triangle given by its three sides). */
export function areaOf(figure: string, d: Dims): number | null {
  switch (figure) {
    case 'rectangle': return d.l * d.w
    case 'square': return d.s * d.s
    case 'parallelogram': return d.b * d.h
    case 'unitGrid': return d.cols * d.rows
    case 'triangle': return d.h === undefined ? null : (d.b * d.h) / 2
  }
  return null
}

// ---------- tagged builders (reused by G5–G8) ----------

const wrong = (value: number | null, error: Wrong['error']): Wrong | null => (value !== null && Number.isInteger(value) && value > 0 ? { value, error } : null)

/** The perimeter given when the area was asked (formula). */
export const perimeterForArea = (figure: string, d: Dims): Wrong | null => wrong(perimeterOf(figure, d), 'formula')
/** The area given when the perimeter was asked (formula). */
export const areaForPerimeter = (figure: string, d: Dims): Wrong | null => wrong(areaOf(figure, d), 'formula')
/** A triangle's ½ dropped: base × height (formula). */
export const droppedHalf = (b: number, h: number): Wrong => ({ value: b * h, error: 'formula' })
/** The slanted side used as the height: ½ × base × slant for a triangle (half), base × slant otherwise (formula). */
export const slantForHeight = (b: number, slant: number, half: boolean): Wrong | null => wrong(half ? (b * slant) / 2 : b * slant, 'formula')
/**
 * The slanted side taken as the base: ½ × slant × height, or slant × height. On a picture a side label was read for the
 * wrong side (misread); in words, with no picture to misread, the slanted side stood in for a perpendicular measure
 * (formula; G4 fix round 1).
 */
export const wrongSide = (slant: number, h: number, half: boolean, pictured: boolean): Wrong | null =>
  wrong(half ? (slant * h) / 2 : slant * h, pictured ? 'misread' : 'formula')

// ---------- exact arithmetic (Task G5: one-place lengths, never a float product) ----------

/** A number as given (a plain decimal) as an exact Dec: 12.5 -> 125 / 10. */
export function toDec(n: number): Dec {
  const s = String(n)
  if (!/^\d+(\.\d+)?$/.test(s)) throw new RangeError(`toDec: ${s} is not a plain non-negative decimal`)
  const [whole, frac = ''] = s.split('.')
  return decNorm({ units: Number(whole + frac), places: frac.length })
}
/** An exact Dec back as the number it names (its shortest form, so equal values compare equal). */
const fromDec = (d: Dec): number => Number(decText(d))
const HALF: Dec = { units: 5, places: 1 }

/** Exact sums, products, differences and halves of given lengths (on Dec, never floats). sub is null below zero. */
export const exact = {
  mul: (...ns: number[]): number => fromDec(ns.map(toDec).reduce(decMul)),
  add: (...ns: number[]): number => fromDec(ns.map(toDec).reduce(decAdd)),
  sub: (a: number, b: number): number | null => (a >= b ? fromDec(decSub(toDec(a), toDec(b))) : null),
  half: (n: number): number => fromDec(decMul(toDec(n), HALF)),
}
const { mul, add, sub, half } = exact

/** Task G5's figures: composite areas and box volumes. */
const COMPOSITE = new Set(['lShape', 'house', 'yard', 'rectTris', 'twoRects', 'box', 'cubes'])

/** A composite area or a box volume, exactly; null for any other figure. */
function compositeKey(op: GeoOperands): number | null {
  const d = op.dims
  switch (op.figure) {
    case 'lShape': return add(mul(d.a, add(d.b, d.d)), mul(d.c, d.d))
    case 'house': return add(mul(d.w, d.h), half(mul(d.w, d.r)))
    case 'yard': return sub(mul(d.l, d.w), mul(d.a, d.b))
    case 'rectTris': return add(mul(d.w, d.h), mul(d.t, d.h))
    case 'twoRects': return add(mul(d.l, d.w), mul(d.l2, d.w2))
    case 'box': return mul(d.l, d.w, d.h)
    case 'cubes': return d.cols * d.rows * d.layers
  }
  return null
}

// ---------- π items (Task G6 circles; Task G7 the formula sheet's round solids): every answer rounded ----------

const ONE: Dec = { units: 1, places: 0 }
const TWO: Dec = { units: 2, places: 0 }
/** A half or a quarter circle's share of the whole. */
const PART: Record<number, Dec> = { 1: ONE, 2: HALF, 4: { units: 25, places: 2 } }
const roundPlacesOf = (d: Dims): 0 | 1 | 2 | null => (d.roundPlaces === 0 || d.roundPlaces === 1 || d.roundPlaces === 2 ? d.roundPlaces : null)
/** The round solids of the formula sheet (Task G7): their measures are rational multiples of π. */
const PI_SOLIDS = new Set(['cylinder', 'cone', 'sphere'])
const isPiFigure = (figure: string): boolean => figure === 'circle' || PI_SOLIDS.has(figure)

/** A circle's (or a round solid's) radius, exactly: r, or half of d (a one-place diameter halves to two places). */
function radiusOf(d: Dims): Dec | null {
  if (d.r !== undefined) return toDec(d.r)
  return d.d !== undefined ? decMul(toDec(d.d), HALF) : null
}

/** c, where the asked measure of a circle of radius R is c × π: 2R for the circumference (whole circles only), R² × share for the area. */
function circleMultiple(ask: string, R: Dec, share: Dec): Dec | null {
  if (ask === 'circumference') return decEq(share, ONE) ? decMul(TWO, R) : null
  return ask === 'area' ? decMul(decMul(R, R), share) : null
}

/** c × π ÷ den: the exact value of a π measure. */
interface PiValue { c: Dec; den: number }

/**
 * The asked measure of the op's figure worked with radius R, as c × π ÷ den (Ruling G24), or null when the figure and
 * question are not a π measure: a circle's circumference or area (÷ part); a cylinder's volume πr²h or surface area
 * 2πrh + 2πr²; a cone's volume ⅓πr²h; a sphere's volume (4/3)πr³ (the GED sheet's own formulas).
 */
function piMeasure(op: GeoOperands, R: Dec): PiValue | null {
  const d = op.dims
  const sq = decMul(R, R)
  switch (op.figure) {
    case 'circle': {
      const share = PART[d.part ?? 1]
      const c = share === undefined ? null : circleMultiple(op.ask, R, share)
      return c && { c, den: 1 }
    }
    case 'cylinder':
      if (d.h === undefined) return null
      if (op.ask === 'volume') return { c: decMul(sq, toDec(d.h)), den: 1 }
      return op.ask === 'surfaceArea' ? { c: decAdd(decMul(TWO, decMul(R, toDec(d.h))), decMul(TWO, sq)), den: 1 } : null
    case 'cone':
      return op.ask === 'volume' && d.h !== undefined ? { c: decMul(sq, toDec(d.h)), den: 3 } : null
    case 'sphere':
      return op.ask === 'volume' ? { c: decMul({ units: 4, places: 0 }, decMul(sq, R)), den: 3 } : null
  }
  return null
}

/** A π item's parts, or null when its dims are not a rounded π item's (no r or d, no rounding place, an unknown part). */
function piParts(op: GeoOperands): ({ R: Dec; places: 0 | 1 | 2 } & PiValue) | null {
  if (!isPiFigure(op.figure)) return null
  const R = radiusOf(op.dims), places = roundPlacesOf(op.dims)
  if (R === null || places === null) return null
  const m = piMeasure(op, R)
  return m && { R, places, ...m }
}

/** A circle item's parts (its share of the whole as well), or null. */
function circleParts(op: GeoOperands): { R: Dec; share: Dec; places: 0 | 1 | 2; c: Dec } | null {
  const p = op.figure === 'circle' ? piParts(op) : null
  return p && { R: p.R, share: PART[op.dims.part ?? 1], places: p.places, c: p.c }
}

// ---------- right triangles (Task G8: the Pythagorean theorem) ----------

/**
 * The number under a right triangle's root, whole lengths only: a² + b² for the hypotenuse {a, b}, c² − a² for a leg
 * {a, c} (c the hypotenuse, longer than a). null for any other figure or dims.
 */
function underRoot(op: GeoOperands): number | null {
  if (op.figure !== 'rightTriangle') return null
  const { a, b, c } = op.dims
  const whole = (...ns: number[]): boolean => ns.every(n => Number.isSafeInteger(n) && n > 0)
  if (op.ask === 'hypotenuse') return whole(a, b) ? a * a + b * b : null
  if (op.ask === 'leg') return whole(a, c) && c > a ? c * c - a * a : null
  return null
}

/**
 * A right triangle's tagged wrongs (spec §10, Ruling G12, Ruling G27), most diagnostic first. A wrong with a root is worked
 * exactly (round.ts, BigInt): whole when the number under it is a perfect square, else rounded half-up to the item's
 * rounding place (the tenth on an exact item too, as a student would give it).
 * - hypotenuse: a² + b² without the root, the legs added (formula); the squares subtracted, √(b² − a²), and the squares
 *   done as × 2, √(2a + 2b), √(2a + b²), √(a² + 2b) (concept); on a picture only, the longer leg's label given for the
 *   long side (misread).
 * - leg: c² − a² without the root, c − a (formula); the squares added, √(c² + a²), and done as × 2, √(2c − 2a),
 *   √(c² − 2a), √(2c − a²) (concept); on a picture only, the hypotenuse's or the given leg's label given for the asked leg
 *   (misread).
 * The pythagorean templates are always typed (Ruling G27 amended): these tag a typed answer.
 */
function rightTriangleWrongs(op: GeoOperands, pictured: boolean): (Wrong | null)[] {
  const n = underRoot(op)
  if (n === null) return []
  const { a, b, c } = op.dims
  const places = roundPlacesOf(op.dims) ?? 1
  const root = (m: number): number | null => (m <= 0 ? null : wholeSqrt(m) ?? fromDec(sqrtRounded(m, places)))
  const seen = (v: number): Wrong | null => (pictured ? wrongX(v, 'misread') : null)
  if (op.ask === 'hypotenuse') {
    const lo = Math.min(a, b), hi = Math.max(a, b)
    return [wrongX(n, 'formula'), wrongX(a + b, 'formula'), wrongX(root(hi * hi - lo * lo), 'concept'), wrongX(root(2 * (a + b)), 'concept'),
      wrongX(root(2 * a + b * b), 'concept'), wrongX(root(a * a + 2 * b), 'concept'), seen(hi)]
  }
  return [wrongX(n, 'formula'), wrongX(c - a, 'formula'), wrongX(root(c * c + a * a), 'concept'), wrongX(root(2 * (c - a)), 'concept'),
    wrongX(root(c * c - 2 * a), 'concept'), wrongX(root(2 * c - a * a), 'concept'), seen(c), seen(a)]
}

/**
 * A rounded item's keys (spec §8.4), figure-agnostic: for a π item (Rulings G7, G24) `key` with the π key, `alsoAccept`
 * with π = 3.14 when the two roundings differ, worked out exactly on BigInt (round.ts piRationalKeys, which takes a cone's
 * and a sphere's ÷ 3); for a right triangle (Task G8) the non-whole square root rounded half-up (sqrtRounded), with no
 * alsoAccept. null for anything that is not a rounded item.
 */
export function roundedKeys(op: GeoOperands): { key: Dec; alsoAccept?: Dec } | null {
  const n = underRoot(op)
  if (n !== null) {
    const places = roundPlacesOf(op.dims)
    return places === null ? null : { key: sqrtRounded(n, places) }
  }
  const p = piParts(op)
  return p && piRationalKeys(p.c, p.den, p.places)
}

/** A circle item's rounded keys (Task G6): roundedKeys, for circles only. */
export const circleKeys = (op: GeoOperands): { key: Dec; alsoAccept?: Dec } | null => (op.figure === 'circle' ? roundedKeys(op) : null)

/** A wrong answer c × π^k ÷ den (k = 0: no π; 1: a multiple of π; 2: of π²): the arithmetic of another formula, before rounding. */
interface PiWrong { c: Dec; k: 0 | 1 | 2; den?: number; error: Wrong['error'] }

/** The two radius and diameter swaps of the asked measure, the one the shown measure invites first. */
function swapMultiples(op: GeoOperands, R: Dec): PiWrong[] {
  // The diameter used as the radius (a radius of 2R), and the radius used as the diameter (a radius of R ÷ 2).
  const radii = op.dims.d !== undefined ? [decMul(TWO, R), decMul(HALF, R)] : [decMul(HALF, R), decMul(TWO, R)]
  return radii.map(r => ({ ...piMeasure(op, r)!, k: 1 as const, error: 'formula' as const }))
}

/**
 * The diameter used as the radius, and the radius as the diameter (formula, spec §10): the asked measure worked with a
 * radius of 2r and of r ÷ 2, rounded as the item asks with the π key, the shown measure's swap first. Circles and the
 * round solids alike; empty for an item that is not a rounded π item.
 */
export function radiusDiameterSwap(op: GeoOperands): Wrong[] {
  const p = piParts(op)
  if (!p) return []
  return swapMultiples(op, p.R).map(w => ({ value: fromDec(piRationalRounded(w.c, w.k, w.den ?? 1, p.places).pi), error: w.error }))
}

/**
 * A circle's tagged wrongs (spec §10; Ruling G18), most diagnostic first, as multiples of π:
 * - a half or quarter circle given as the whole one, or a quarter as a half (formula, as the ½ dropped in a triangle);
 * - radiusDiameterSwap (formula);
 * - area: on a whole circle π × 2r, the circumference given for the area (formula, Ruling G21: the sheet shows both
 *   formulas, so 2πr most likely is the circumference picked; it is also r × 2 for r²); on a part circle r × 2 for r²
 *   (concept, Ruling G18) and the whole circle's circumference (formula), two different values; π squared along with r, (π × r)²
 *   (concept: the multiplication done before the power, as Stage 4's exp-evaluate); 2 × π × r², the circumference's 2
 *   kept (formula);
 * - circumference: the area given for it, π × r² (formula); the diameter given for it, π left out (formula: another
 *   measure); 2 × π × r² (formula).
 */
function circleMultiples(op: GeoOperands, p: { R: Dec; share: Dec }): PiWrong[] {
  const { R, share } = p
  const sq = decMul(R, R)
  const list: PiWrong[] = []
  if (op.ask === 'area') {
    if (!decEq(share, ONE)) list.push({ c: sq, k: 1, error: 'formula' })
    if (decEq(share, PART[4])) list.push({ c: decMul(sq, HALF), k: 1, error: 'formula' })
    list.push(...swapMultiples(op, R))
    // Ruling G21: on a whole circle r × 2 for r² is the circumference's value, tagged formula; it stays concept only where it differs.
    if (!decEq(share, ONE)) list.push({ c: decMul(decMul(TWO, R), share), k: 1, error: 'concept' })
    list.push({ c: decMul(TWO, R), k: 1, error: 'formula' }, { c: decMul(sq, share), k: 2, error: 'concept' }, { c: decMul(decMul(TWO, sq), share), k: 1, error: 'formula' })
  } else {
    list.push(...swapMultiples(op, R), { c: sq, k: 1, error: 'formula' }, { c: decMul(TWO, R), k: 0, error: 'formula' }, { c: decMul(TWO, sq), k: 1, error: 'formula' })
  }
  return list
}

/**
 * A round solid's tagged wrongs (Task G7; spec §10, Rulings G12, G24), most diagnostic first, as c × π^k ÷ den:
 * - cylinder volume: the base's area given for the volume, radiusDiameterSwap, the surface area given for the volume,
 *   a cone's ⅓ brought in (formula); r × 2 for r², (π × r)² × h (concept);
 * - cylinder surface area: the volume given for it, radiusDiameterSwap (formula); one end only, the side only (lostTrack:
 *   a piece missed); r × 2 for r² (concept);
 * - cone volume: the ⅓ dropped, the base's area, the slanted height used for the height (whenever one is shown or named,
 *   as G4's slantForHeight), radiusDiameterSwap, a triangle's ½ for the ⅓ (formula); r × 2 for r² (concept);
 * - sphere volume: radiusDiameterSwap, the surface area 4πr² given for it, the 4/3 dropped (πr³), the ⅓ dropped (4πr³),
 *   a circle's area (formula); r³ done as r × 3 (concept).
 */
function solidMultiples(op: GeoOperands, R: Dec): PiWrong[] {
  const d = op.dims
  const sq = decMul(R, R), cube = decMul(sq, R)
  const H = d.h !== undefined ? toDec(d.h) : ONE
  const n = (x: number): Dec => ({ units: x, places: 0 })
  switch (`${op.figure}.${op.ask}`) {
    case 'cylinder.volume':
      return [{ c: sq, k: 1, error: 'formula' }, ...swapMultiples(op, R),
        { c: decAdd(decMul(TWO, decMul(R, H)), decMul(TWO, sq)), k: 1, error: 'formula' }, { c: decMul(sq, H), k: 1, den: 3, error: 'formula' },
        { c: decMul(TWO, decMul(R, H)), k: 1, error: 'concept' }, { c: decMul(sq, H), k: 2, error: 'concept' }]
    case 'cylinder.surfaceArea':
      return [{ c: decMul(sq, H), k: 1, error: 'formula' }, ...swapMultiples(op, R),
        { c: decAdd(decMul(TWO, decMul(R, H)), sq), k: 1, error: 'lostTrack' }, { c: decMul(TWO, decMul(R, H)), k: 1, error: 'lostTrack' },
        { c: decAdd(decMul(TWO, decMul(R, H)), decMul(n(4), R)), k: 1, error: 'concept' }]
    case 'cone.volume':
      return [{ c: decMul(sq, H), k: 1, error: 'formula' }, { c: sq, k: 1, error: 'formula' },
        ...(d.slant !== undefined ? [{ c: decMul(sq, toDec(d.slant)), k: 1 as const, den: 3, error: 'formula' as const }] : []),
        ...swapMultiples(op, R), { c: decMul(sq, H), k: 1, den: 2, error: 'formula' }, { c: decMul(TWO, decMul(R, H)), k: 1, den: 3, error: 'concept' }]
    case 'sphere.volume':
      return [...swapMultiples(op, R), { c: decMul(n(4), sq), k: 1, error: 'formula' }, { c: cube, k: 1, error: 'formula' },
        { c: decMul(n(4), cube), k: 1, error: 'formula' }, { c: sq, k: 1, error: 'formula' }, { c: decMul(n(4), R), k: 1, error: 'concept' }]
  }
  return []
}

/**
 * A rounded item's exact value rounded half-up at `places` (any number of places), with the π key and with π = 3.14,
 * worked out exactly: the values an entry with that many places would be had the student not rounded as asked (Ruling
 * G23). Circles, the round solids and right triangles (√, Task G8) alike; empty for an item this file cannot work out
 * exactly.
 */
export function exactRoundedAt(op: GeoOperands, places: number): Dec[] {
  const n = underRoot(op)
  if (n !== null) return [sqrtRounded(n, places)]
  const p = piParts(op)
  if (!p) return []
  const r = piRationalRounded(p.c, 1, p.den, places)
  return [r.pi, r.p314]
}

/**
 * A rounded π item's tagged wrongs, each rounded as the item asks: `pi` with the π key (the wrong choices), `p314` with
 * π = 3.14 (a typed wrong worked with 3.14 gets the same tag). A value that rounds to 0, to the key or to the 3.14 key is
 * left out, so a wrong choice is never graded right.
 */
function roundedWrongs(op: GeoOperands): { pi: Wrong[]; p314: Wrong[] } {
  const p = piParts(op)
  const keys = roundedKeys(op)
  if (!p || !keys) return { pi: [], p314: [] }
  const right = (v: Dec): boolean => v.units <= 0 || decEq(v, keys.key) || (keys.alsoAccept !== undefined && decEq(v, keys.alsoAccept))
  const cp = circleParts(op)
  const list = cp ? circleMultiples(op, cp) : solidMultiples(op, p.R)
  const pi: Wrong[] = [], p314: Wrong[] = []
  for (const w of list) {
    const r = piRationalRounded(w.c, w.k, w.den ?? 1, p.places)
    if (!right(r.pi)) pi.push({ value: fromDec(r.pi), error: w.error })
    if (!right(r.p314)) p314.push({ value: fromDec(r.p314), error: w.error })
  }
  return { pi, p314 }
}

/**
 * Every tagged wrong a typed answer is matched against (errors/geometry.ts): geoWrongs, and for a rounded π item the same
 * wrongs worked with π = 3.14 after them (a value listed twice keeps its first tag).
 */
export function geoTypedWrongs(op: GeoOperands, pictured: boolean): Wrong[] {
  const out = geoWrongs(op, pictured)
  if (isPiFigure(op.figure)) for (const w of roundedWrongs(op).p314) if (!out.some(o => o.value === w.value)) out.push(w)
  return out
}

// ---------- the formula sheet's exact measures (Task G7: no π, so no rounding) ----------

/**
 * A third of n when it is a finite decimal (n's units divisible by 3), else null: a pyramid's ⅓ × B × h is exact only
 * when B × h is a multiple of 3 in its last place.
 */
function third(n: number): number | null {
  const d = toDec(n)
  return d.units % 3 === 0 ? fromDec({ units: d.units / 3, places: d.places }) : null
}
/** n when it has at most two places (an exact item's key and wrongs: design §7.2), else null. */
const twoPlaces = (n: number | null): number | null => (n !== null && toDec(n).places <= 2 ? n : null)

/** A square pyramid's volume, a trapezoid's area or a box's surface area (the sheet's formulas). */
const isSheetExact = (op: GeoOperands): boolean =>
  (op.figure === 'pyramid' && op.ask === 'volume') || (op.figure === 'trapezoid' && op.ask === 'area') || (op.figure === 'box' && op.ask === 'surfaceArea')

/**
 * The exact key: a square pyramid {s, h} ⅓ × s² × h (null unless a finite decimal); a trapezoid {a, b, h} (top a, bottom
 * b) ½ × h × (a + b); a box {l, w, h} 2lw + 2lh + 2wh (= ph + 2B on the sheet).
 */
function sheetExactKey(op: GeoOperands): number | null {
  const d = op.dims
  switch (op.figure) {
    case 'pyramid': return third(mul(d.s, d.s, d.h))
    case 'trapezoid': return half(mul(add(d.a, d.b), d.h))
    case 'box': return mul(2, add(mul(d.l, d.w), mul(d.l, d.h), mul(d.w, d.h)))
  }
  return null
}

/**
 * The exact measures' tagged wrongs (spec §10, Ruling G12), most diagnostic first; each a finite decimal of at most two
 * places, else left out:
 * - pyramid: the ⅓ dropped, the base's area given for the volume, the slanted height for the height (shown or named), a
 *   triangle's ½ for the ⅓ (formula); s × 2 for s² (concept);
 * - trapezoid: the ½ dropped, the slanted side for the height (formula); the slanted side read for the top (misread on a
 *   picture, formula in words, as G4's wrongSide); the bottom only, as a triangle and as a rectangle, and the three
 *   lengths added (formula, Ruling G12); ½ × h × a + b, the brackets left off (concept);
 * - box surface area: the volume, the three lengths added (formula); each face once, the four sides only (ph), the top
 *   or bottom left off (ph + B) (lostTrack: a piece missed).
 */
function sheetExactWrongs(op: GeoOperands, pictured: boolean): (Wrong | null)[] {
  const d = op.dims
  const w2 = (v: number | null, error: Wrong['error']): Wrong | null => wrongX(twoPlaces(v), error)
  switch (op.figure) {
    case 'pyramid':
      return [w2(mul(d.s, d.s, d.h), 'formula'), w2(mul(d.s, d.s), 'formula'),
        d.slant !== undefined ? w2(third(mul(d.s, d.s, d.slant)), 'formula') : null,
        w2(half(mul(d.s, d.s, d.h)), 'formula'), w2(third(mul(2, d.s, d.h)), 'concept')]
    case 'trapezoid': {
      const ab = add(d.a, d.b)
      return [w2(mul(ab, d.h), 'formula'),
        d.slant !== undefined ? w2(half(mul(ab, d.slant)), 'formula') : null,
        d.slant !== undefined ? w2(half(mul(add(d.slant, d.b), d.h)), pictured ? 'misread' : 'formula') : null,
        w2(half(mul(d.b, d.h)), 'formula'), w2(mul(d.b, d.h), 'formula'), w2(add(d.a, d.b, d.h), 'formula'),
        w2(add(half(mul(d.h, d.a)), d.b), 'concept')]
    }
    case 'box': {
      const lw = mul(d.l, d.w), sides = mul(2, add(d.l, d.w), d.h)
      return [w2(mul(d.l, d.w, d.h), 'formula'), w2(add(d.l, d.w, d.h), 'formula'),
        w2(add(lw, mul(d.l, d.h), mul(d.w, d.h)), 'lostTrack'), w2(sides, 'lostTrack'), w2(add(sides, lw), 'lostTrack')]
    }
  }
  return []
}

/** The answer to a geometry item's question, or null for a figure and question this file does not know. */
export function geoKey(op: GeoOperands): number | null {
  const d = op.dims
  if (op.figure === 'rightTriangle') {
    const n = underRoot(op), k = roundedKeys(op)
    // A rounded item's key is the root rounded; an exact one's is the whole root (null when it is not whole).
    return n === null ? null : k ? fromDec(k.key) : wholeSqrt(n)
  }
  if (isPiFigure(op.figure)) {
    const k = roundedKeys(op)
    return k && fromDec(k.key)
  }
  if (isSheetExact(op)) return sheetExactKey(op)
  if (COMPOSITE.has(op.figure)) return compositeKey(op)
  if (op.ask === 'missingSide') return d.P / 2 - d.l
  if (op.ask === 'perimeter') {
    const p = perimeterOf(op.figure, d)
    return p === null ? null : p - (d.door ?? 0)
  }
  return areaOf(op.figure, d)
}

/** A whole-number multiplication's own slips: a times-table fact one row off, a dropped carry, a partial product not shifted. */
function productSlips(a: number, b: number, scale = 1): (Wrong | null)[] {
  return [
    wrong(factSlip(a, b, '×') / scale, 'fact'),
    wrong(noCarry(a, b, '×') / scale, 'regrouping'),
    b >= 10 ? wrong(shiftedPartial(a, b) / scale, 'placeValue') : null,
  ]
}

/** A wrong worth a value that may have places (calculator on), or null when there is none or it is not above 0. */
const wrongX = (value: number | null, error: Wrong['error']): Wrong | null => (value !== null && value > 0 ? { value, error } : null)

/**
 * Task G5's tagged wrongs (spec §10, Ruling G12), most diagnostic first; `misread` only with a picture.
 * - L-shape: the whole side beside the missing one used for it (misread: a side label read for the wrong side), the
 *   bounding rectangle with the corner left in (concept), the perimeter (formula), one piece only or the two arms without
 *   the block where they meet (lostTrack).
 * - House: the roof's ½ dropped (formula), the roof left off (lostTrack), the wall and roof heights swapped (misread),
 *   the whole shape as one triangle (formula).
 * - Yard less a patio: the patio not taken away (lostTrack), the patio added (concept), the sides taken away and then
 *   multiplied (concept), the patio's perimeter taken away for its area or both perimeters taken away (formula), the
 *   patio's area (lostTrack).
 * - Rectangle with a triangle at each end: the triangles' ½ dropped (formula), one triangle only or the rectangle only
 *   (lostTrack).
 * - Two rectangles: one only (lostTrack), the perimeters (formula), the lengths and widths added then multiplied (concept).
 * - Box: the area of the base or of a side face given for the volume, the three lengths added (Ruling G12) and the
 *   surface area (formula).
 * - Unit cubes: one layer (formula: an area for a volume), the squares that show counted (misread), a layer miscounted
 *   (misread), the three edges added (formula).
 */
function compositeWrongs(op: GeoOperands, pictured: boolean): (Wrong | null)[] {
  const d = op.dims
  const seen = (w: Wrong | null): Wrong | null => (pictured || w?.error !== 'misread' ? w : null)
  switch (op.figure) {
    case 'lShape': {
      const e = add(d.a, d.c), f = add(d.b, d.d)
      // The split that needs the missing side, with the whole side beside it (e for a or c, f for b or d) in its place.
      const used = d.missing === 0 ? add(mul(e, f), mul(d.c, d.d)) : d.missing === 3 ? add(mul(d.a, d.b), mul(e, f)) : add(mul(d.a, f), mul(e, d.d))
      return [seen(wrongX(used, 'misread')), wrongX(mul(e, f), 'concept'), wrongX(mul(2, add(e, f)), 'formula'),
        wrongX(mul(d.a, f), 'lostTrack'), wrongX(add(mul(d.a, d.b), mul(d.c, d.d)), 'lostTrack')]
    }
    case 'house':
      return [wrongX(add(mul(d.w, d.h), mul(d.w, d.r)), 'formula'), wrongX(mul(d.w, d.h), 'lostTrack'),
        seen(wrongX(add(mul(d.w, d.r), half(mul(d.w, d.h))), 'misread')), wrongX(half(mul(d.w, add(d.h, d.r))), 'formula')]
    case 'yard': {
      const l = sub(d.l, d.a), w = sub(d.w, d.b)
      const around = sub(mul(2, add(d.l, d.w)), mul(2, add(d.a, d.b)))
      return [wrongX(mul(d.l, d.w), 'lostTrack'), wrongX(add(mul(d.l, d.w), mul(d.a, d.b)), 'concept'),
        wrongX(l !== null && w !== null ? mul(l, w) : null, 'concept'), wrongX(sub(mul(d.l, d.w), mul(2, add(d.a, d.b))), 'formula'),
        wrongX(around, 'formula'), wrongX(mul(d.a, d.b), 'lostTrack')]
    }
    case 'rectTris':
      return [wrongX(add(mul(d.w, d.h), mul(2, d.t, d.h)), 'formula'), wrongX(add(mul(d.w, d.h), half(mul(d.t, d.h))), 'lostTrack'),
        wrongX(mul(d.w, d.h), 'lostTrack')]
    case 'twoRects':
      return [wrongX(mul(d.l, d.w), 'lostTrack'), wrongX(mul(d.l2, d.w2), 'lostTrack'),
        wrongX(mul(2, add(d.l, d.w, d.l2, d.w2)), 'formula'), wrongX(mul(add(d.l, d.l2), add(d.w, d.w2)), 'concept')]
    case 'box':
      return [wrongX(mul(d.l, d.w), 'formula'), wrongX(mul(d.l, d.h), 'formula'), wrongX(mul(d.w, d.h), 'formula'),
        wrongX(add(d.l, d.w, d.h), 'formula'), wrongX(mul(2, add(mul(d.l, d.w), mul(d.l, d.h), mul(d.w, d.h))), 'formula')]
    case 'cubes': {
      const { cols: c, rows: r, layers: n } = d
      return [wrongX(c * r, 'formula'), seen(wrongX(c * n + c * r + r * n, 'misread')), seen(wrongX(c * r * (n - 1), 'misread')),
        seen(wrongX(c * r * (n + 1), 'misread')), seen(wrongX(c * n, 'misread')), wrongX(c + r + n, 'formula')]
    }
  }
  return []
}

/**
 * Every honest wrong answer to the item, tagged, most diagnostic first (the key, repeats and values ≤ 0 or not whole
 * left out). The same list makes a template's choices and classifies a typed answer (errors/geometry.ts). `pictured`:
 * the item shows a picture; only then can a wrong be `misread` (an item without one never carries that tag).
 */
export function geoWrongs(op: GeoOperands, pictured: boolean): Wrong[] {
  const d = op.dims, f = op.figure
  const key = geoKey(op)
  if (key === null) return []
  const list: (Wrong | null)[] = []
  if (f === 'rightTriangle') {
    list.push(...rightTriangleWrongs(op, pictured))
  } else if (isSheetExact(op)) {
    list.push(...sheetExactWrongs(op, pictured))
  } else if (COMPOSITE.has(f)) {
    list.push(...compositeWrongs(op, pictured))
  } else if (isPiFigure(f)) {
    list.push(...roundedWrongs(op).pi)
  } else if (op.ask === 'missingSide') {
    // Rectangle of perimeter P and length l: the width is P ÷ 2 − l.
    list.push(wrong(d.P - d.l, 'concept'), wrong(d.P - 2 * d.l, 'concept'), wrong(d.P / 2, 'lostTrack'), wrong(d.P / d.l, 'formula'))
  } else if (op.ask === 'perimeter' && d.door !== undefined) {
    // A room's walls less a doorway.
    const around = 2 * (d.l + d.w)
    list.push(wrong(around, 'lostTrack'), wrong(d.l * d.w, 'formula'), wrong(d.l + d.w - d.door, 'concept'), wrong(around + d.door, 'lostTrack'))
  } else if (op.ask === 'perimeter') {
    list.push(areaForPerimeter(f, d))
    if (f === 'rectangle') list.push(wrong(d.l + d.w, 'concept'), wrong(2 * d.l + d.w, 'lostTrack'), wrong(d.l + 2 * d.w, 'lostTrack'), wrong(noCarry(2 * d.l, 2 * d.w, '+'), 'regrouping'))
    if (f === 'square') list.push(wrong(2 * d.s, 'concept'), wrong(3 * d.s, 'lostTrack'))
    if (f === 'triangle') list.push(wrong(d.a + d.b, 'lostTrack'), wrong(d.b + d.c, 'lostTrack'), wrong(d.a + d.c, 'lostTrack'), wrong(noCarry(d.a + d.b, d.c, '+'), 'regrouping'))
  } else {
    list.push(perimeterForArea(f, d))
    // Ruling G12: the two dimensions added where the formula multiplies them is formula (design §10, the legs added).
    if (f === 'rectangle') list.push(wrong(d.l + d.w, 'formula'), ...productSlips(d.l, d.w))
    if (f === 'square') list.push(wrong(2 * d.s, 'concept'), ...productSlips(d.s, d.s))
    if (f === 'unitGrid') {
      list.push(wrong(d.cols + d.rows, 'formula'))
      // A row or a column miscounted on the picture.
      if (pictured) {
        list.push(wrong((d.rows - 1) * d.cols, 'misread'), wrong((d.rows + 1) * d.cols, 'misread'),
          wrong(d.rows * (d.cols - 1), 'misread'), wrong(d.rows * (d.cols + 1), 'misread'))
      }
    }
    if (f === 'triangle') {
      list.push(droppedHalf(d.b, d.h))
      if (d.slant !== undefined) list.push(slantForHeight(d.b, d.slant, true), wrongSide(d.slant, d.h, true, pictured))
      list.push(wrong(d.b + d.h, 'formula'), productSlips(d.b, d.h, 2)[0])
    }
    if (f === 'parallelogram') {
      // The triangle's ½ brought in where there is none: formula, as the ½ dropped is.
      list.push(slantForHeight(d.b, d.slant, false), wrong((d.b * d.h) / 2, 'formula'), wrongSide(d.slant, d.h, false, pictured), wrong(d.b + d.h, 'formula'), productSlips(d.b, d.h)[0])
    }
  }
  const out: Wrong[] = []
  for (const w of list) if (w && w.value !== key && !out.some(o => o.value === w.value)) out.push(w)
  return out
}

// ---------- items ----------

/** One unit of length: its plural word in prompts and its symbol on pictures. */
export interface Unit { one: string; many: string; sym: string }
export const FEET: Unit = { one: 'foot', many: 'feet', sym: 'ft' }
export const INCHES: Unit = { one: 'inch', many: 'inches', sym: 'in' }
export const YARDS: Unit = { one: 'yard', many: 'yards', sym: 'yd' }
export const METERS: Unit = { one: 'meter', many: 'meters', sym: 'm' }
export const CENTIMETERS: Unit = { one: 'centimeter', many: 'centimeters', sym: 'cm' }

/** A side label on a picture: "12 ft". */
export const sideLabel = (n: number, u: Unit): string => `${n} ${u.sym}`

/** A flat shape, with the "Not drawn to scale" caption exactly when the renderer cannot draw it to scale (Ruling G4). */
export function shapeVisual(shape: Shape2d, labels: Partial<Record<Shape2dLabel, string>>): GeometryVisual {
  const v: GeometryVisual = { kind: 'shape2d', shape, labels }
  return drawnToScale(v) ? v : { ...v, notToScale: true }
}

type SolidLabels = Extract<GeometryVisual, { kind: 'solid' }>['labels']
/** A solid, with the "Not drawn to scale" caption exactly when the renderer cannot draw it to scale (Ruling G4). */
export function solidVisual(solid: Extract<GeometryVisual, { kind: 'solid' }>['solid'], labels: SolidLabels): GeometryVisual {
  const v: GeometryVisual = { kind: 'solid', solid, labels }
  return drawnToScale(v) ? v : { ...v, notToScale: true }
}

/**
 * typedOnly: always typed (a shape whose honest slips all fall on one side of the key, Ruling G10). kind: the typed pad,
 * fixed per template: 'decimal' for every template whose lengths or key can have places (calculator on), so the pad never
 * tells the student the answer is whole. minChoices: the fewest choices to show at a choice count of at least that many;
 * when no fair set is that large the item is typed instead (Ruling G13).
 */
export interface GeoMadeOptions { typedOnly?: boolean; kind?: 'number' | 'decimal'; minChoices?: number }

type Base = Pick<Made, 'skillId' | 'format' | 'prompt'> & Partial<Made>

/**
 * A geometry item on its key (whole, or with places on the decimal pad): typed half the time, else n choices of its own tagged wrongs (honestChoices: no
 * single guessing rule finds the key more than chance + 6 points; fewer choices when n cannot be fair), typed when no
 * set is fair, and always typed when typedOnly (a shape whose honest slips all fall on one side of the key). Read with
 * speakMath. See GeoMadeOptions.
 */
export function geoMade(rng: Rng, n: ChoiceCount, base: Base, op: GeoOperands, opts: GeoMadeOptions = {}): Made {
  const { typedOnly = false, kind = 'number', minChoices = 2 } = opts
  const key = geoKey(op)
  if (key === null) throw new Error(`geoMade: no key for ${op.figure} ${op.ask}`)
  const k = toDec(key)
  if (kind === 'number' && k.places > 0) throw new Error(`geoMade: ${key} on the whole-number pad`)
  // A rounded item (Ruling G5) types on the decimal pad, with the π = 3.14 rounding also accepted when it differs (G7, G24).
  const rounded = roundedKeys(op)
  if (op.dims.roundPlaces !== undefined && (rounded === null || kind !== 'decimal')) throw new Error(`geoMade: ${op.figure} rounded needs a rounded key on the decimal pad`)
  const answer: Item['answer'] = kind === 'number' ? { kind, value: key }
    : { kind, units: k.units, places: k.places, ...(rounded?.alsoAccept ? { alsoAccept: [rounded.alsoAccept] } : {}) }
  const made: Made = { speak: speakPrompt(base.prompt), ...base, geoOperands: op, answer }
  if (typedOnly || rng.next() < 0.5) return made
  // Ruling G30: an item of a calculator-off skill shows no wrong above 999 (design §7); the classifier keeps them.
  const calculatorOff = GEOMETRY_SKILLS.find(s => s.id === base.skillId)?.calculator === false
  const wrongs = geoWrongs(op, base.visual !== undefined).filter(w => !calculatorOff || w.value <= 999)
  const choices = honestChoices(rng, key, wrongs, n)
  if (!choices || choices.length < Math.min(minChoices, n)) return made
  // Ruling G29: a rounded item's choices are written with the places the prompt asks ("44.0" for the nearest tenth).
  const places = op.dims.roundPlaces
  const shown = places === undefined ? choices : choices.map(c => ({ ...c, label: fmtAt(Number(c.label.replace(/,/g, '')), places) }))
  return { ...made, answer: { kind: 'choice', choiceId: choiceIdFor(key) }, choices: shown }
}

/** A number written with exactly `places` decimal places and thousands commas ("1,234.0"); one with more places is left as it is. */
export function fmtAt(n: number, places: number): string {
  if (toDec(n).places > places) return formatNumber(n)
  const [whole, frac] = n.toFixed(places).split('.')
  return formatNumber(Number(whole)) + (frac !== undefined ? `.${frac}` : '')
}

/** solve() answer: the id of the choice worth v, or v as typed text. */
export function geoAnswer(item: Item, v: number): string {
  if (item.answer.kind !== 'choice') return String(v)
  const c = item.choices!.find(x => Number(x.label.replace(/,/g, '')) === v)
  if (!c) throw new Error(`no choice worth ${v} in ${item.templateId}`)
  return c.id
}

// ---------- template helpers (shared by the template files) ----------

/** The people named in worked-line (spot the mistake) and story prompts. */
export const NAMES = ['Dana', 'Luis', 'Kim', 'Marcus', 'Aisha', 'Tom', 'Rosa', 'Jamal']
/**
 * A name for a prompt (Task G9 sample review): one draw, reseeding a fresh generator with it, so that neighbouring seeds
 * (the teacher preview's "New numbers" steps 1, 2, 3 …) do not share a name, as the first draws of small seeds bunch
 * together (seeds 1–3 all drew Tom). Each name stays equally likely.
 */
export const pickName = (rng: Rng): string => NAMES[createRng(Math.floor(rng.next() * 2 ** 32)).int(0, NAMES.length - 1)]
/** [lowest, highest] of a realistic length. */
export type Span = [number, number]
/** A number as a choice label or worked line prints it ("1,250", "12.5"). */
export const fmt = formatNumber

/** A geometry template: its id is skill.format.name, a word item's format named "story". */
export const geoTpl = (skillId: string, format: ItemTemplate['format'], name: string, make: ItemTemplate['make'], solve: ItemTemplate['solve']): ItemTemplate =>
  ({ id: `${skillId}.${format === 'word' ? 'story' : format}.${name}`, skillId, format, make, solve })
/** geoTpl for one skill's file. */
export const tplFor = (skillId: string) => (format: ItemTemplate['format'], name: string, make: ItemTemplate['make'], solve: ItemTemplate['solve']): ItemTemplate =>
  geoTpl(skillId, format, name, make, solve)
/** geoMade on the decimal pad (calculator-on templates, whose lengths or key can have places). */
export const decimalMade = (rng: Rng, n: ChoiceCount, base: Base, op: GeoOperands, minChoices = 2): Made =>
  geoMade(rng, n, base, op, { kind: 'decimal', minChoices })
/** The first letter in capitals: "a paint can" -> "A paint can". */
export const cap = (s: string): string => s[0].toUpperCase() + s.slice(1)

// ---------- prompt and worked-line helpers (shared by the templates) ----------

/** A whole length from lo to hi, or (with chance p) that length plus a tenth, mostly a half: 12, 12.5, 12.4 (calculator on). */
export function len(rng: Rng, lo: number, hi: number, p: number): number {
  const whole = rng.int(lo, hi)
  return rng.next() < p ? Number(`${whole}.${rng.pick([5, 5, 5, 2, 4, 6, 8])}`) : whole
}
/** A length in its span, whole or (chance p) with one place (len), never past hi. */
export function lenIn(rng: Rng, [lo, hi]: Span, p: number): number {
  for (;;) {
    const x = len(rng, lo, hi, p)
    if (x <= hi) return x
  }
}
/** Every number in a text, decimals and thousands commas allowed ("12.5 by 3.14" -> 12.5, 3.14), in order (calculator-on templates). */
export const decimalNums = (text: string): number[] => (text.match(/\d[\d,]*(?:\.\d+)?/g) ?? []).map(s => Number(s.replace(/,/g, '')))
/** Every whole number in a text ("12.5" reads as 12 and 5), in order: calculator-off templates, whose numbers are all whole. */
export const wholeNums = (text: string): number[] => (text.match(/\d[\d,]*/g) ?? []).map(s => Number(s.replace(/,/g, '')))
/** A worked line's slip: one of the candidates that is above 0 and not `not` (nulls skipped; places allowed). */
export const slip = (rng: Rng, cands: (number | null)[], not: number): number => rng.pick(cands.filter((v): v is number => v !== null && v > 0 && v !== not))
/** A calculator-off worked line's slip: one of the candidates that is a whole number above 0 and not `not`. */
export const wholeSlip = (rng: Rng, cands: number[], not: number): number => rng.pick(cands.filter(v => v > 0 && v !== not && Number.isInteger(v)))

/** A spot-the-mistake item's worked lines' numbers (after each "1. "), decimals allowed, as a list per line. */
export const lineNums = (item: Item): number[][] => (item.visual as { lines: string[] }).lines.map(l => decimalNums(l.replace(/^\d+\. /, '')))
/** The first worked line whose numbers are not `expected`'s (every line's numbers, worked out from the prompt): "line2". */
export function firstBad(item: Item, expected: number[][]): string {
  const i = lineNums(item).findIndex((g, k) => g.join(',') !== expected[k].join(','))
  if (i < 0) throw new Error(`${item.templateId}: no mistake`)
  return `line${i + 1}`
}

/** The rounding place, as the prompt asks it (Tasks G6, G7: every π item ends with it). */
export const roundAsk = (places: 0 | 1): string => (places === 1 ? 'Round to the nearest tenth.' : 'Round to the nearest whole number.')
/** A π item's rounding place: the tenth or the whole number, evenly. */
export const pickRoundPlaces = (rng: Rng): 0 | 1 => (rng.next() < 0.5 ? 1 : 0)

/** The number after a phrase in a prompt: numAfter("is 24 feet", /is (\d+) feet/). */
export function numIn(text: string, re: RegExp): number {
  const m = re.exec(text)
  if (!m) throw new Error(`no ${re} in "${text}"`)
  return Number(m[1].replace(/,/g, ''))
}
