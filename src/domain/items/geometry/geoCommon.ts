import type { Rng } from '../../rng'
import type { GeometryVisual, Item, Shape2d, Shape2dLabel } from '../../types'
import { choiceIdFor, factSlip, noCarry, shiftedPartial } from '../distractors'
import type { Wrong } from '../distractors'
import { speakPrompt } from '../exponentCommon'
import { honestChoices } from '../exponents'
import type { ChoiceCount } from '../generator'
import type { Made } from '../wholeOpsCommon'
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

/** The answer to a geometry item's question. */
export function geoKey(op: GeoOperands): number {
  const d = op.dims
  if (op.ask === 'missingSide') return d.P / 2 - d.l
  if (op.ask === 'perimeter') return perimeterOf(op.figure, d)! - (d.door ?? 0)
  return areaOf(op.figure, d)!
}

/** A whole-number multiplication's own slips: a times-table fact one row off, a dropped carry, a partial product not shifted. */
function productSlips(a: number, b: number, scale = 1): (Wrong | null)[] {
  return [
    wrong(factSlip(a, b, '×') / scale, 'fact'),
    wrong(noCarry(a, b, '×') / scale, 'regrouping'),
    b >= 10 ? wrong(shiftedPartial(a, b) / scale, 'placeValue') : null,
  ]
}

/**
 * Every honest wrong answer to the item, tagged, most diagnostic first (the key, repeats and values ≤ 0 or not whole
 * left out). The same list makes a template's choices and classifies a typed answer (errors/geometry.ts). `pictured`:
 * the item shows a picture; only then can a wrong be `misread` (an item without one never carries that tag).
 */
export function geoWrongs(op: GeoOperands, pictured: boolean): Wrong[] {
  const d = op.dims, f = op.figure
  const key = geoKey(op)
  const list: (Wrong | null)[] = []
  if (op.ask === 'missingSide') {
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

/** A side label on a picture: "12 ft". */
export const sideLabel = (n: number, u: Unit): string => `${n} ${u.sym}`

/** A flat shape, with the "Not drawn to scale" caption exactly when the renderer cannot draw it to scale (Ruling G4). */
export function shapeVisual(shape: Shape2d, labels: Partial<Record<Shape2dLabel, string>>): GeometryVisual {
  const v: GeometryVisual = { kind: 'shape2d', shape, labels }
  return drawnToScale(v) ? v : { ...v, notToScale: true }
}

type Base = Pick<Made, 'skillId' | 'format' | 'prompt'> & Partial<Made>

/**
 * A geometry item on a whole-number key: typed half the time, else n choices of its own tagged wrongs (honestChoices: no
 * single guessing rule finds the key more than chance + 6 points; fewer choices when n cannot be fair), typed when no
 * set is fair, and always typed when typedOnly (a shape whose honest slips all fall on one side of the key). Read with
 * speakMath.
 */
export function geoMade(rng: Rng, n: ChoiceCount, base: Base, op: GeoOperands, typedOnly = false): Made {
  const key = geoKey(op)
  const made: Made = { speak: speakPrompt(base.prompt), ...base, geoOperands: op, answer: { kind: 'number', value: key } }
  if (typedOnly || rng.next() < 0.5) return made
  const choices = honestChoices(rng, key, geoWrongs(op, base.visual !== undefined), n)
  return choices ? { ...made, answer: { kind: 'choice', choiceId: choiceIdFor(key) }, choices } : made
}

/** solve() answer: the id of the choice worth v, or v as typed text. */
export function geoAnswer(item: Item, v: number): string {
  if (item.answer.kind !== 'choice') return String(v)
  const c = item.choices!.find(x => Number(x.label.replace(/,/g, '')) === v)
  if (!c) throw new Error(`no choice worth ${v} in ${item.templateId}`)
  return c.id
}

/** The number after a phrase in a prompt: numAfter("is 24 feet", /is (\d+) feet/). */
export function numIn(text: string, re: RegExp): number {
  const m = re.exec(text)
  if (!m) throw new Error(`no ${re} in "${text}"`)
  return Number(m[1].replace(/,/g, ''))
}
