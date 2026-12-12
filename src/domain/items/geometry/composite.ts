import type { Rng } from '../../rng'
import type { GeometryVisual, Item } from '../../types'
import { formatNumber } from '../distractors'
import { workedMade } from '../exponentCommon'
import type { ItemTemplate } from '../generator'
import { FEET, METERS, exact, geoAnswer, geoMade, shapeVisual, sideLabel } from './geoCommon'
import type { GeoOperands } from './geoCommon'
import { LSHAPE_ASPECT, RANGE, drawnToScale } from './scale'

/**
 * Task G5: area-composite (Stage 5 §7.2). Calculator on: a given length may have one decimal place (12.5 ft), and every
 * key is worked out exactly (geoCommon `exact`, on Dec), so these templates type on the decimal pad. The formula sheet is
 * open (Ruling F5), so the items measure splitting a shape and choosing each piece's formula: an L-shape with one side
 * left to work out from two others, a wall with a roof triangle on top (½ × w × roof height), a yard less a patio, and in
 * words two rooms and a rectangle with a triangle at each end (a trapezoid drawn as a rectangle plus triangles; the
 * trapezoid formula itself is formula-sheet's, G7). Pictures are drawn to scale where the renderer can (Ruling G4), else
 * captioned. A picture's numbers are never in its prompt or read-aloud.
 */

const SKILL = 'area-composite'
const NAMES = ['Dana', 'Luis', 'Kim', 'Marcus', 'Aisha', 'Tom', 'Rosa', 'Jamal']
const { mul, add, sub, half } = exact

type Span = [number, number]

const tpl = (format: ItemTemplate['format'], name: string, make: ItemTemplate['make'], solve: ItemTemplate['solve']): ItemTemplate =>
  ({ id: `${SKILL}.${format === 'word' ? 'story' : format}.${name}`, skillId: SKILL, format, make, solve })

/** A whole length from lo to hi, or (with chance p) that length plus a tenth, mostly a half: 12, 12.5, 12.4. */
export function len(rng: Rng, lo: number, hi: number, p: number): number {
  const whole = rng.int(lo, hi)
  return rng.next() < p ? Number(`${whole}.${rng.pick([5, 5, 5, 2, 4, 6, 8])}`) : whole
}
/** Every number in a text (decimals and thousands commas allowed), in order. */
export const nums = (text: string): number[] => (text.match(/\d[\d,]*(?:\.\d+)?/g) ?? []).map(s => Number(s.replace(/,/g, '')))
/** A picture label's number ("12.5 ft" -> 12.5), or null when the side is not labelled. */
function labelOf(item: Item, key: string): number | null {
  const v = item.visual
  if (v?.kind !== 'shape2d') throw new Error(`${item.templateId}: no shape`)
  const s = (v.labels as Record<string, string | undefined>)[key]
  return s === undefined ? null : parseFloat(s)
}
const inRange = (x: number, [lo, hi]: readonly [number, number]): boolean => x >= lo && x <= hi
const made = (rng: Rng, n: Parameters<typeof geoMade>[1], base: Parameters<typeof geoMade>[2], op: GeoOperands, minChoices = 2) =>
  geoMade(rng, n, base, op, { kind: 'decimal', minChoices })

// ---------- visual ----------

const L_PLACES: { place: string; units: typeof FEET[] }[] = [
  { place: 'room', units: [FEET, FEET, METERS] }, { place: 'deck', units: [FEET] }, { place: 'patio', units: [FEET, METERS] },
  { place: 'office', units: [FEET, METERS] }, { place: 'garden bed', units: [FEET] }, { place: 'store floor', units: [FEET, METERS] },
]

/**
 * An L-shape with five of its six sides labelled. The one of a…d left off is worked out from two others (c = e − a, b = f −
 * d, …); its tagged misread is the whole side beside it used in its place. Four in five are drawn to scale (the arms'
 * shares and e / f within the renderer's ranges), the rest captioned.
 */
const lShape = tpl('visual', 'lShape', (rng, { choices }) => {
  const { place, units } = rng.pick(L_PLACES)
  const u = rng.pick(units)
  const loose = rng.next() < 0.2
  for (;;) {
    const e = len(rng, 12, 40, 0.3), f = len(rng, 10, 40, 0.3)
    const a = rng.int(4, Math.floor(e) - 3), b = rng.int(4, Math.floor(f) - 3)
    const c = sub(e, a)!, d = sub(f, b)!
    if (c < 3 || d < 3 || a === c || b === d) continue
    const fits = inRange(a / e, RANGE.lShapeAcross) && inRange(b / f, RANGE.lShapeDown) && inRange(e / f, LSHAPE_ASPECT)
    if (!loose && !fits) continue
    const missing = rng.int(0, 3)
    const labels: Record<string, string> = { a: sideLabel(a, u), b: sideLabel(b, u), c: sideLabel(c, u), d: sideLabel(d, u), e: sideLabel(e, u), f: sideLabel(f, u) }
    delete labels['abcd'[missing]]
    return made(rng, choices, {
      skillId: SKILL, format: 'visual', visual: shapeVisual('lShape', labels),
      prompt: `This is the floor plan of an L-shaped ${place}. What is its area, in square ${u.many}?`,
    }, { figure: 'lShape', ask: 'area', dims: { a, b, c, d, missing } })
  }
}, item => {
  const [e, f] = [labelOf(item, 'e')!, labelOf(item, 'f')!]
  const a = labelOf(item, 'a') ?? sub(e, labelOf(item, 'c')!)!
  const c = labelOf(item, 'c') ?? sub(e, a)!
  const b = labelOf(item, 'b') ?? sub(f, labelOf(item, 'd')!)!
  const d = labelOf(item, 'd') ?? sub(f, b)!
  return geoAnswer(item, add(mul(a, b), mul(add(a, c), d)))
})

const WALLS = ['shed', 'garage', 'barn', 'cabin', 'workshop']

/**
 * The end wall of a building: a rectangle under a roof triangle, its width, wall height and roof height labelled. Drawn to
 * scale when the wall's and roof's drawn heights fall in the renderer's ranges (four in five).
 */
const house = tpl('visual', 'house', (rng, { choices }) => {
  const loose = rng.next() < 0.2
  for (;;) {
    const w = len(rng, 8, 30, 0.3)
    const h = rng.int(4, 16), r = rng.int(2, 12)
    if (r === h) continue
    const v = shapeVisual('houseShape', { width: sideLabel(w, FEET), height: sideLabel(h, FEET), slant: sideLabel(r, FEET) })
    if (!loose && v.kind === 'shape2d' && v.notToScale) continue
    return made(rng, choices, {
      skillId: SKILL, format: 'visual', visual: v,
      prompt: `This is the end wall of a ${rng.pick(WALLS)}. How many square feet of siding will cover it?`,
    }, { figure: 'house', ask: 'area', dims: { w, h, r } })
  }
}, item => {
  const w = labelOf(item, 'width')!, h = labelOf(item, 'height')!, r = labelOf(item, 'slant')!
  return geoAnswer(item, add(mul(w, h), half(mul(w, r))))
})

const HOLES: { outer: string; inner: string; rest: string }[] = [
  { outer: 'yard', inner: 'patio', rest: 'lawn' }, { outer: 'backyard', inner: 'shed', rest: 'grass' },
  { outer: 'parking lot', inner: 'planter', rest: 'pavement' }, { outer: 'lobby floor', inner: 'service desk', rest: 'tile' },
]

/**
 * A yard with a patio cut out (rectangleWithHole): the shaded part's area. Four in five drawn to scale; the patio is at
 * most 40% of the yard. At 3 or 4 choices a set cut down to 2 is typed instead (Ruling G13): the few such yards had the
 * key above the one wrong left, so "pick the larger" found it.
 */
const yardHole = tpl('visual', 'yard', (rng, { choices }) => {
  const { outer, inner, rest } = rng.pick(HOLES)
  const u = rng.pick([FEET, FEET, METERS])
  const loose = rng.next() < 0.2
  for (;;) {
    const l = len(rng, 20, 60, 0.3), w = rng.int(12, 45)
    const a = rng.int(5, Math.floor(l) - 4), b = rng.int(4, w - 3)
    if (a === b || a * b > 0.4 * l * w) continue
    const v: GeometryVisual = shapeVisual('rectangleWithHole', { width: sideLabel(l, u), height: sideLabel(w, u), a: sideLabel(a, u), b: sideLabel(b, u) })
    if (!loose && !drawnToScale(v)) continue
    return made(rng, choices, {
      skillId: SKILL, format: 'visual', visual: v,
      prompt: `The shaded part of this ${outer} is ${rest}; the ${inner} is not. How many square ${u.many} of ${rest} are there?`,
    }, { figure: 'yard', ask: 'area', dims: { l, w, a, b } }, 3)
  }
}, item => geoAnswer(item, sub(mul(labelOf(item, 'width')!, labelOf(item, 'height')!), mul(labelOf(item, 'a')!, labelOf(item, 'b')!))!))

// ---------- word ----------

/** Each setting with realistic sizes, in feet: the outside l × w (w whole) and the piece taken out a × b. */
const CUTOUTS: { outer: string; inner: string; ask: string; l: Span; w: Span; a: Span; b: Span }[] = [
  { outer: 'rectangular yard', inner: 'patio', ask: 'of the yard are left for grass', l: [30, 80], w: [20, 50], a: [8, 20], b: [6, 16] },
  { outer: 'rectangular office floor', inner: 'kitchen area', ask: 'of carpet cover the rest of the floor', l: [30, 70], w: [20, 40], a: [8, 16], b: [6, 12] },
  { outer: 'wall', inner: 'window', ask: 'of the wall need paint', l: [10, 24], w: [8, 12], a: [2, 6], b: [2, 5] },
  { outer: 'rectangular parking lot', inner: 'planter island', ask: 'of the lot need paving', l: [40, 90], w: [30, 60], a: [6, 20], b: [4, 10] },
]

/** A rectangle less a smaller one inside it (a yard less a patio, a wall less a window); as the yard picture (Ruling G13). */
const storyYard = tpl('word', 'yard', (rng, { choices }) => {
  const { outer, inner, ask, l: lS, w: wS, a: aS, b: bS } = rng.pick(CUTOUTS)
  for (;;) {
    const l = len(rng, lS[0], lS[1], 0.4), w = rng.int(wS[0], wS[1]), a = rng.int(aS[0], aS[1]), b = len(rng, bS[0], bS[1], 0.2)
    if (a >= l - 2 || b >= w - 2 || a === b || a * b > 0.4 * l * w) continue
    return made(rng, choices, {
      skillId: SKILL, format: 'word',
      prompt: `A ${outer} is ${l} feet by ${w} feet. A ${inner} ${a} feet by ${b} feet takes up part of it. How many square feet ${ask}?`,
    }, { figure: 'yard', ask: 'area', dims: { l, w, a, b } }, 3)
  }
}, item => {
  const [l, w, a, b] = nums(item.prompt)
  return geoAnswer(item, sub(mul(l, w), mul(a, b))!)
})

/** The end wall of a building in words: a rectangle with a triangle on top. */
const storyGable = tpl('word', 'gable', (rng, { choices }) => {
  for (;;) {
    const w = len(rng, 8, 30, 0.3), h = rng.int(6, 14), r = rng.int(3, 10)
    if (r === h) continue
    return made(rng, choices, {
      skillId: SKILL, format: 'word',
      prompt: `The end wall of a ${rng.pick(WALLS)} is a rectangle ${w} feet wide and ${h} feet tall, with a triangle ${r} feet tall on top. How many square feet of siding cover the wall?`,
    }, { figure: 'house', ask: 'area', dims: { w, h, r } })
  }
}, item => {
  const [w, h, r] = nums(item.prompt)
  return geoAnswer(item, add(mul(w, h), half(mul(w, r))))
})

const ENDS: { thing: string; cover: string; long: string; wide: string }[] = [
  { thing: 'deck', cover: 'decking', long: 'long', wide: 'deep' },
  { thing: 'stage', cover: 'flooring', long: 'long', wide: 'deep' },
  { thing: 'garden bed', cover: 'mulch', long: 'long', wide: 'wide' },
  { thing: 'patio', cover: 'pavers', long: 'long', wide: 'wide' },
]

/** A rectangle with a right triangle at each end (a trapezoid as a rectangle plus two triangles), in words. */
const storyEnds = tpl('word', 'ends', (rng, { choices }) => {
  const { thing, cover, long, wide } = rng.pick(ENDS)
  for (;;) {
    const w = len(rng, 8, 24, 0.3), h = rng.int(3, 12), t = rng.int(2, 8)
    if (t === h) continue
    return made(rng, choices, {
      skillId: SKILL, format: 'word',
      prompt: `A ${thing} is a rectangle ${w} feet ${long} and ${h} feet ${wide}, with a right triangle at each end. Each triangle is ${t} feet ${long} and ${h} feet ${wide}. How many square feet of ${cover} cover it?`,
    }, { figure: 'rectTris', ask: 'area', dims: { w, h, t } })
  }
}, item => {
  const [w, h, t] = nums(item.prompt)
  return geoAnswer(item, add(mul(w, h), mul(t, h)))
})

const ROOM_PAIRS: [string, string][] = [['living room', 'kitchen'], ['bedroom', 'closet'], ['shop floor', 'storage area'], ['waiting room', 'front office']]

/** An L-shaped space in words: two rectangles side by side. */
const storyRooms = tpl('word', 'rooms', (rng, { choices }) => {
  const [first, second] = rng.pick(ROOM_PAIRS)
  for (;;) {
    const l = len(rng, 10, 24, 0.3), w = rng.int(8, 18), l2 = len(rng, 4, 14, 0.3), w2 = rng.int(3, 12)
    if (mul(l2, w2) >= mul(l, w) || l === w) continue
    return made(rng, choices, {
      skillId: SKILL, format: 'word',
      prompt: `An L-shaped space is a ${first} ${l} feet by ${w} feet and a ${second} ${l2} feet by ${w2} feet. How many square feet of flooring cover both?`,
    }, { figure: 'twoRects', ask: 'area', dims: { l, w, l2, w2 } })
  }
}, item => {
  const [l, w, l2, w2] = nums(item.prompt)
  return geoAnswer(item, add(mul(l, w), mul(l2, w2)))
})

// ---------- spot the mistake ----------

/** Every line's numbers (after its "1. "), as a list per line. */
const lineNums = (item: Item): number[][] => (item.visual as { lines: string[] }).lines.map(l => nums(l.replace(/^\d+\. /, '')))
/** One of the candidates that is above 0 and not `not`. */
const slip = (rng: Rng, cands: (number | null)[], not: number): number => rng.pick(cands.filter((v): v is number => v !== null && v > 0 && v !== not))
const fmt = formatNumber

/**
 * A composite area in three lines. A yard less a patio: the yard (bad: a keying slip, ten off), the patio (bad: its sides
 * added), the lawn (bad: the patio added). A wall with a roof triangle: the wall (bad: its sides added), the roof (bad: the
 * ½ dropped), the total (bad: the roof taken away, or ten off). A slip is carried on into the later lines.
 */
const spot: ItemTemplate = {
  id: `${SKILL}.spotMistake`, skillId: SKILL, format: 'spotMistake',
  make(rng) {
    const name = rng.pick(NAMES)
    const bad = rng.int(1, 3)
    if (rng.next() < 0.5) {
      for (;;) {
        const l = len(rng, 20, 60, 0.4), w = rng.int(12, 40), a = rng.int(6, 16), b = rng.int(4, 12)
        if (a === b || a >= l || b >= w) continue
        const Y = mul(l, w), P = mul(a, b)
        const s1 = bad === 1 ? slip(rng, [add(Y, 10), sub(Y, 10)], Y) : Y
        const s2 = bad === 2 ? add(a, b) : P
        const op = bad === 3 ? '+' : '−'
        const s3 = bad === 3 ? add(s1, s2) : sub(s1, s2)
        if (s3 === null || s3 <= 0) continue
        const lines = [`1. Yard: ${l} × ${w} = ${fmt(s1)}`, `2. Patio: ${a} ${bad === 2 ? '+' : '×'} ${b} = ${fmt(s2)}`, `3. Lawn: ${fmt(s1)} ${op} ${fmt(s2)} = ${fmt(s3)} square feet`]
        const prompt = `${name} found how much lawn is in a yard ${l} feet by ${w} feet with a patio ${a} feet by ${b} feet. Which line has the mistake?`
        return workedMade(SKILL, prompt, lines, bad)
      }
    }
    for (;;) {
      const w = len(rng, 8, 24, 0.4), h = rng.int(6, 12), r = rng.int(3, 9)
      if (r === h) continue
      const W = mul(w, h), R = half(mul(w, r))
      const s1 = bad === 1 ? add(w, h) : W
      const s2 = bad === 2 ? mul(w, r) : R
      const minus = bad === 3 && s1 > s2 && rng.next() < 0.5
      const s3 = bad === 3 ? (minus ? sub(s1, s2)! : add(s1, s2, 10)) : add(s1, s2)
      const lines = [`1. Wall: ${w} ${bad === 1 ? '+' : '×'} ${h} = ${fmt(s1)}`, bad === 2 ? `2. Roof: ${w} × ${r} = ${fmt(s2)}` : `2. Roof: ${w} × ${r} ÷ 2 = ${fmt(s2)}`,
        `3. Total: ${fmt(s1)} ${minus ? '−' : '+'} ${fmt(s2)} = ${fmt(s3)} square feet`]
      const prompt = `${name} found the area of a shed’s end wall: a rectangle ${w} feet wide and ${h} feet tall with a triangle ${r} feet tall on top. Which line has the mistake?`
      return workedMade(SKILL, prompt, lines, bad)
    }
  },
  solve: item => {
    const got = lineNums(item)
    let expected: number[][]
    if (/patio/.test(item.prompt)) {
      const [l, w, a, b] = nums(item.prompt)
      expected = [[l, w, mul(l, w)], [a, b, mul(a, b)], [mul(l, w), mul(a, b), sub(mul(l, w), mul(a, b))!]]
    } else {
      const [w, h, r] = nums(item.prompt)
      const W = mul(w, h), R = half(mul(w, r))
      expected = [[w, h, W], [w, r, 2, R], [W, R, add(W, R)]]
    }
    const i = got.findIndex((g, k) => g.join(',') !== expected[k].join(','))
    if (i < 0) throw new Error(`${item.templateId}: no mistake`)
    return `line${i + 1}`
  },
}

export const COMPOSITE_TEMPLATES: ItemTemplate[] = [lShape, house, yardHole, storyYard, storyGable, storyEnds, storyRooms, spot]

