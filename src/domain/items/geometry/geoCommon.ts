import type { Rng } from '../../rng'
import type { Dec, GeometryVisual, Item, Shape2d, Shape2dLabel } from '../../types'
import { decAdd, decEq, decMul, decNorm, decSub, decText } from '../../decimals'
import { choiceIdFor, factSlip, noCarry, shiftedPartial } from '../distractors'
import type { Wrong } from '../distractors'
import { speakPrompt } from '../exponentCommon'
import { honestChoices } from '../exponents'
import type { ChoiceCount } from '../generator'
import type { Made } from '../wholeOpsCommon'
import { piKeys, piMultipleRounded } from './round'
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
 *   circle (area only): circumference (2 × π × r = π × d) or area (π × r², ÷ part). See circleKeys and circleWrongs.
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

// ---------- circles (Task G6: calculator on, every answer rounded) ----------

const ONE: Dec = { units: 1, places: 0 }
const TWO: Dec = { units: 2, places: 0 }
/** A half or a quarter circle's share of the whole. */
const PART: Record<number, Dec> = { 1: ONE, 2: HALF, 4: { units: 25, places: 2 } }
const roundPlacesOf = (d: Dims): 0 | 1 | 2 | null => (d.roundPlaces === 0 || d.roundPlaces === 1 || d.roundPlaces === 2 ? d.roundPlaces : null)

/** A circle's radius, exactly: r, or half of d (a one-place diameter halves to two places). */
function radiusOf(d: Dims): Dec | null {
  if (d.r !== undefined) return toDec(d.r)
  return d.d !== undefined ? decMul(toDec(d.d), HALF) : null
}

/** c, where the asked measure of a circle of radius R is c × π: 2R for the circumference (whole circles only), R² × share for the area. */
function circleMultiple(ask: string, R: Dec, share: Dec): Dec | null {
  if (ask === 'circumference') return decEq(share, ONE) ? decMul(TWO, R) : null
  return ask === 'area' ? decMul(decMul(R, R), share) : null
}

/** A circle item's parts, or null when its dims are not a circle's (no r or d, no rounding place, an unknown part). */
function circleParts(op: GeoOperands): { R: Dec; share: Dec; places: 0 | 1 | 2; c: Dec } | null {
  if (op.figure !== 'circle') return null
  const R = radiusOf(op.dims), places = roundPlacesOf(op.dims), share = PART[op.dims.part ?? 1]
  if (R === null || places === null || share === undefined) return null
  const c = circleMultiple(op.ask, R, share)
  return c === null ? null : { R, share, places, c }
}

/**
 * A circle item's rounded keys (spec §8.4, Ruling G7): `key` with the π key, `alsoAccept` with π = 3.14 when the two
 * roundings differ. null for anything that is not a rounded circle item.
 */
export function circleKeys(op: GeoOperands): { key: Dec; alsoAccept?: Dec } | null {
  const p = circleParts(op)
  return p && piKeys(pi => decMul(pi, p.c), p.places)
}

/** A wrong answer c × π^k (k = 0: no π; 1: a multiple of π; 2: of π²): the arithmetic of another formula, before rounding. */
interface PiWrong { c: Dec; k: 0 | 1 | 2; error: Wrong['error'] }

/** The two radius and diameter swaps as multiples of π, the one the shown measure invites first. */
function swapMultiples(op: GeoOperands, p: { R: Dec; share: Dec }): PiWrong[] {
  // The diameter used as the radius (a radius of 2R), and the radius used as the diameter (a radius of R ÷ 2).
  const radii = op.dims.d !== undefined ? [decMul(TWO, p.R), decMul(HALF, p.R)] : [decMul(HALF, p.R), decMul(TWO, p.R)]
  return radii.map(r => ({ c: circleMultiple(op.ask, r, p.share)!, k: 1 as const, error: 'formula' as const }))
}

/**
 * The diameter used as the radius, and the radius as the diameter (formula, spec §10): the asked measure worked with a
 * radius of 2r and of r ÷ 2, rounded as the item asks with the π key, the shown measure's swap first. Empty for an item
 * that is not a rounded circle item.
 */
export function radiusDiameterSwap(op: GeoOperands): Wrong[] {
  const p = circleParts(op)
  if (!p) return []
  return swapMultiples(op, p).map(w => ({ value: fromDec(piMultipleRounded(w.c, w.k, p.places).pi), error: w.error }))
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
    list.push(...swapMultiples(op, p))
    // Ruling G21: on a whole circle r × 2 for r² is the circumference's value, tagged formula; it stays concept only where it differs.
    if (!decEq(share, ONE)) list.push({ c: decMul(decMul(TWO, R), share), k: 1, error: 'concept' })
    list.push({ c: decMul(TWO, R), k: 1, error: 'formula' }, { c: decMul(sq, share), k: 2, error: 'concept' }, { c: decMul(decMul(TWO, sq), share), k: 1, error: 'formula' })
  } else {
    list.push(...swapMultiples(op, p), { c: sq, k: 1, error: 'formula' }, { c: decMul(TWO, R), k: 0, error: 'formula' }, { c: decMul(TWO, sq), k: 1, error: 'formula' })
  }
  return list
}

/**
 * A rounded item's exact value rounded half-up at `places` (any number of places), with the π key and with π = 3.14,
 * worked out exactly: the values an entry with that many places would be had the student not rounded as asked (Ruling
 * G23). Empty for an item this file cannot work out exactly (not a rounded circle item).
 */
export function exactRoundedAt(op: GeoOperands, places: number): Dec[] {
  const p = circleParts(op)
  if (!p) return []
  const r = piMultipleRounded(p.c, 1, places)
  return [r.pi, r.p314]
}

/**
 * A circle item's tagged wrongs, each rounded as the item asks: `pi` with the π key (the wrong choices), `p314` with
 * π = 3.14 (a typed wrong worked with 3.14 gets the same tag). A value that rounds to 0, to the key or to the 3.14 key is
 * left out, so a wrong choice is never graded right.
 */
function circleWrongs(op: GeoOperands): { pi: Wrong[]; p314: Wrong[] } {
  const p = circleParts(op)
  const keys = circleKeys(op)
  if (!p || !keys) return { pi: [], p314: [] }
  const right = (v: Dec): boolean => v.units <= 0 || decEq(v, keys.key) || (keys.alsoAccept !== undefined && decEq(v, keys.alsoAccept))
  const pi: Wrong[] = [], p314: Wrong[] = []
  for (const w of circleMultiples(op, p)) {
    const r = piMultipleRounded(w.c, w.k, p.places)
    if (!right(r.pi)) pi.push({ value: fromDec(r.pi), error: w.error })
    if (!right(r.p314)) p314.push({ value: fromDec(r.p314), error: w.error })
  }
  return { pi, p314 }
}

/**
 * Every tagged wrong a typed answer is matched against (errors/geometry.ts): geoWrongs, and for a circle the same wrongs
 * worked with π = 3.14 after them (a value listed twice keeps its first tag).
 */
export function geoTypedWrongs(op: GeoOperands, pictured: boolean): Wrong[] {
  const out = geoWrongs(op, pictured)
  if (op.figure === 'circle') for (const w of circleWrongs(op).p314) if (!out.some(o => o.value === w.value)) out.push(w)
  return out
}

/** The answer to a geometry item's question, or null for a figure and question this file does not know. */
export function geoKey(op: GeoOperands): number | null {
  const d = op.dims
  if (op.figure === 'circle') {
    const k = circleKeys(op)
    return k && fromDec(k.key)
  }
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
  if (COMPOSITE.has(f)) {
    list.push(...compositeWrongs(op, pictured))
  } else if (f === 'circle') {
    list.push(...circleWrongs(op).pi)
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
  // A rounded item (Ruling G5) types on the decimal pad, with the π = 3.14 rounding also accepted when it differs (G7).
  const rounded = circleKeys(op)
  if (op.dims.roundPlaces !== undefined && (rounded === null || kind !== 'decimal')) throw new Error(`geoMade: ${op.figure} rounded needs a rounded key on the decimal pad`)
  const answer: Item['answer'] = kind === 'number' ? { kind, value: key }
    : { kind, units: k.units, places: k.places, ...(rounded?.alsoAccept ? { alsoAccept: [rounded.alsoAccept] } : {}) }
  const made: Made = { speak: speakPrompt(base.prompt), ...base, geoOperands: op, answer }
  if (typedOnly || rng.next() < 0.5) return made
  const choices = honestChoices(rng, key, geoWrongs(op, base.visual !== undefined), n)
  return choices && choices.length >= Math.min(minChoices, n) ? { ...made, answer: { kind: 'choice', choiceId: choiceIdFor(key) }, choices } : made
}

/** solve() answer: the id of the choice worth v, or v as typed text. */
export function geoAnswer(item: Item, v: number): string {
  if (item.answer.kind !== 'choice') return String(v)
  const c = item.choices!.find(x => Number(x.label.replace(/,/g, '')) === v)
  if (!c) throw new Error(`no choice worth ${v} in ${item.templateId}`)
  return c.id
}

// ---------- prompt and worked-line helpers (shared by the templates) ----------

/** A whole length from lo to hi, or (with chance p) that length plus a tenth, mostly a half: 12, 12.5, 12.4 (calculator on). */
export function len(rng: Rng, lo: number, hi: number, p: number): number {
  const whole = rng.int(lo, hi)
  return rng.next() < p ? Number(`${whole}.${rng.pick([5, 5, 5, 2, 4, 6, 8])}`) : whole
}
/** Every number in a text, decimals and thousands commas allowed ("12.5 by 3.14" -> 12.5, 3.14), in order (calculator-on templates). */
export const decimalNums = (text: string): number[] => (text.match(/\d[\d,]*(?:\.\d+)?/g) ?? []).map(s => Number(s.replace(/,/g, '')))
/** Every whole number in a text ("12.5" reads as 12 and 5), in order: calculator-off templates, whose numbers are all whole. */
export const wholeNums = (text: string): number[] => (text.match(/\d[\d,]*/g) ?? []).map(s => Number(s.replace(/,/g, '')))
/** A worked line's slip: one of the candidates that is above 0 and not `not` (nulls skipped; places allowed). */
export const slip = (rng: Rng, cands: (number | null)[], not: number): number => rng.pick(cands.filter((v): v is number => v !== null && v > 0 && v !== not))
/** A calculator-off worked line's slip: one of the candidates that is a whole number above 0 and not `not`. */
export const wholeSlip = (rng: Rng, cands: number[], not: number): number => rng.pick(cands.filter(v => v > 0 && v !== not && Number.isInteger(v)))

/** The number after a phrase in a prompt: numAfter("is 24 feet", /is (\d+) feet/). */
export function numIn(text: string, re: RegExp): number {
  const m = re.exec(text)
  if (!m) throw new Error(`no ${re} in "${text}"`)
  return Number(m[1].replace(/,/g, ''))
}
