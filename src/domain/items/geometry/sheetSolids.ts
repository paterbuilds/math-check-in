import type { Rng } from '../../rng'
import type { GeometryVisual, Item } from '../../types'
import { decText } from '../../decimals'
import { formatNumber } from '../distractors'
import { workedMade } from '../exponentCommon'
import type { ItemTemplate } from '../generator'
import { FEET, INCHES, decimalNums, exact, geoAnswer, geoMade, len, numIn, pickRoundPlaces, roundAsk, roundedKeys, shapeVisual, sideLabel, slip, solidVisual, toDec } from './geoCommon'
import type { GeoOperands, Unit } from './geoCommon'
import { sqrtRounded } from './round'
import { TRAPEZOID_LEFT, drawnToScale } from './scale'

/**
 * Task G7: formula-sheet (Stage 5 §7.2): the volume of a cylinder, a cone, a square pyramid and a sphere, the area of a
 * trapezoid, and the surface area of a box and a cylinder (no cone, pyramid or sphere surface area, design §3). Calculator
 * on; the formula sheet is open (Ruling F5), so the items measure finding the right line on the sheet and using it: the
 * prompt names the shape in words and never prints the formula. Cylinder, cone and sphere answers involve π, so they ask
 * a rounding (dims.roundPlaces, Ruling G5) and their keys come from roundedKeys (the π key, with π = 3.14 also accepted,
 * Rulings G7, G24). Pyramid, trapezoid and box answers are exact with at most two places, and ask no rounding. Every
 * template types on the decimal pad, always. Wrong answers: geoCommon solidMultiples and sheetExactWrongs.
 */

const SKILL = 'formula-sheet'
const NAMES = ['Dana', 'Luis', 'Kim', 'Marcus', 'Aisha', 'Tom', 'Rosa', 'Jamal']
const { mul, add, half } = exact
const fmt = formatNumber

type Span = [number, number]
type Shown = 'radius' | 'diameter'
type Ask = 'volume' | 'surfaceArea'
type Round = 'cylinder' | 'cone' | 'sphere'

const tpl = (format: ItemTemplate['format'], name: string, make: ItemTemplate['make'], solve: ItemTemplate['solve']): ItemTemplate =>
  ({ id: `${SKILL}.${format === 'word' ? 'story' : format}.${name}`, skillId: SKILL, format, make, solve })
const made = (rng: Rng, n: Parameters<typeof geoMade>[1], base: Parameters<typeof geoMade>[2], op: GeoOperands) =>
  geoMade(rng, n, base, op, { kind: 'decimal' })
/** A length in its span, whole or (chance p) with one place, never past hi. */
const measure = (rng: Rng, [lo, hi]: Span, p: number): number => {
  for (;;) {
    const x = len(rng, lo, hi, p)
    if (x <= hi) return x
  }
}
const cap = (s: string): string => s[0].toUpperCase() + s.slice(1)
/** A measurement rounded to the tenth, as a label prints it (a slanted length the keys never depend on). */
const tenth = (x: number): number => Number((Math.round(x * 10) / 10).toFixed(1))
/** The number after a phrase, decimals allowed. */
const after = (text: string, re: RegExp): number => numIn(text, re)
const labelsOf = (item: Item): Record<string, string | undefined> => (item.visual as { labels: Record<string, string | undefined> }).labels

// ---------- round solids: cylinder, cone, sphere (π, rounded) ----------

/** Round things with realistic radius, diameter and height spans in their unit, and what each asks. */
interface RoundThing { figure: Round; a: string; u: Unit; r: Span; d: Span; h?: Span; asks: Partial<Record<Ask, string>> }
const ROUND: RoundThing[] = [
  { figure: 'cylinder', a: 'a water heater tank', u: INCHES, r: [9, 12], d: [18, 24], h: [46, 60], asks: { volume: 'How many cubic inches of water does it hold?' } },
  {
    figure: 'cylinder', a: 'a paint can', u: INCHES, r: [3, 4], d: [6, 8], h: [7, 8],
    asks: { volume: 'How many cubic inches of paint does it hold?', surfaceArea: 'How many square inches of metal make it, top and bottom included?' },
  },
  { figure: 'cylinder', a: 'a grain silo', u: FEET, r: [8, 15], d: [16, 30], h: [30, 60], asks: { volume: 'How many cubic feet of grain does it hold?' } },
  { figure: 'cylinder', a: 'a planter', u: INCHES, r: [6, 12], d: [12, 24], h: [10, 20], asks: { volume: 'How many cubic inches of soil fill it?' } },
  {
    figure: 'cylinder', a: 'an oil drum', u: INCHES, r: [11, 12], d: [22, 24], h: [33, 35],
    asks: { volume: 'How many cubic inches of oil does it hold?', surfaceArea: 'How many square inches of paint cover the whole drum, top and bottom included?' },
  },
  { figure: 'cylinder', a: 'a round storage tin', u: INCHES, r: [3, 5], d: [6, 10], h: [4, 8], asks: { surfaceArea: 'How many square inches of metal make it, lid and bottom included?' } },
  { figure: 'cone', a: 'a traffic cone', u: INCHES, r: [5, 7], d: [10, 14], h: [18, 28], asks: { volume: 'How many cubic inches of space are inside it?' } },
  { figure: 'cone', a: 'a paper water cup', u: INCHES, r: [2, 3], d: [3, 5], h: [3, 5], asks: { volume: 'How many cubic inches of water does it hold?' } },
  { figure: 'cone', a: 'a road salt pile', u: FEET, r: [6, 15], d: [12, 30], h: [5, 10], asks: { volume: 'How many cubic feet of salt are in it?' } },
  { figure: 'cone', a: 'a funnel', u: INCHES, r: [3, 5], d: [6, 10], h: [5, 8], asks: { volume: 'How many cubic inches does it hold when full?' } },
  { figure: 'sphere', a: 'an exercise ball', u: INCHES, r: [11, 15], d: [22, 30], asks: { volume: 'How many cubic inches of air are inside it?' } },
  { figure: 'sphere', a: 'a soccer ball', u: INCHES, r: [4, 4], d: [8, 9], asks: { volume: 'How many cubic inches of air are inside it?' } },
  { figure: 'sphere', a: 'a round water tank', u: FEET, r: [8, 15], d: [16, 30], asks: { volume: 'How many cubic feet of water does it hold?' } },
  { figure: 'sphere', a: 'a concrete garden ball', u: INCHES, r: [4, 8], d: [8, 16], asks: { volume: 'How many cubic inches of concrete make it?' } },
]

interface RoundPick { s: RoundThing; ask: Ask; shown: Shown; x: number; h?: number; slant?: number; places: 0 | 1 }

/**
 * A round solid's numbers: the radius or the diameter (one place one time in three), a height for a cylinder or cone,
 * and on a cone, half the time when the radius and height are whole, the slanted height √(r² + h²) to the tenth (worked
 * on BigInt: sqrtRounded), so the slant-for-height trap can be set.
 */
function roundPick(rng: Rng, figure: Round): RoundPick {
  const s = rng.pick(ROUND.filter(t => t.figure === figure))
  const ask = rng.pick(Object.keys(s.asks) as Ask[])
  const shown: Shown = rng.next() < 0.5 ? 'radius' : 'diameter'
  // A span of one whole number (a soccer ball's radius) gets its tenths from len, up to .9 past it.
  const span = shown === 'radius' ? s.r : s.d
  const x = span[0] === span[1] ? len(rng, span[0], span[0], 1) : measure(rng, span, 1 / 3)
  const h = s.h && measure(rng, s.h, 0.25)
  const R = shown === 'radius' ? x : x / 2
  let slant: number | undefined
  if (figure === 'cone' && h !== undefined && Number.isInteger(R) && Number.isInteger(h) && rng.next() < 0.5) {
    const sl = Number(decText(sqrtRounded(100 * (R * R + h * h), 0))) / 10
    if (sl > h) slant = Number(sl.toFixed(1))
  }
  return { s, ask, shown, x, h, slant, places: pickRoundPlaces(rng) }
}
const roundOp = (p: RoundPick): GeoOperands => ({
  figure: p.s.figure, ask: p.ask,
  dims: { [p.shown === 'radius' ? 'r' : 'd']: p.x, ...(p.h !== undefined ? { h: p.h } : {}), ...(p.slant !== undefined ? { slant: p.slant } : {}), roundPlaces: p.places },
})

/** The answer worked out again from what the student sees: the solid, the radius or diameter, the height, the rounding asked. */
function solveRound(item: Item, figure: string, shown: Shown, x: number, h: number | undefined): string {
  const places = /nearest tenth/.test(item.prompt) ? 1 : 0
  const ask: Ask = /square/.test(item.prompt) ? 'surfaceArea' : 'volume'
  const op: GeoOperands = { figure, ask, dims: { [shown === 'radius' ? 'r' : 'd']: x, ...(h !== undefined ? { h } : {}), roundPlaces: places } }
  return geoAnswer(item, Number(decText(roundedKeys(op)!.key)))
}

/** A round solid on a picture with its radius or diameter, height and (cone) slanted height labelled; no number in the prompt. */
const roundVisual = (figure: Round): ItemTemplate => tpl('visual', figure, (rng, { choices }) => {
  const p = roundPick(rng, figure)
  const { u } = p.s
  const v = solidVisual(figure, {
    [p.shown]: sideLabel(p.x, u), ...(p.h !== undefined ? { height: sideLabel(p.h, u) } : {}), ...(p.slant !== undefined ? { slant: sideLabel(p.slant, u) } : {}),
  })
  return made(rng, choices, {
    skillId: SKILL, format: 'visual', visual: v,
    prompt: `This ${p.s.a.replace(/^an? /, '')} is a ${figure}. ${p.s.asks[p.ask]} ${roundAsk(p.places)}`,
  }, roundOp(p))
}, item => {
  const v = item.visual as Extract<GeometryVisual, { kind: 'solid' }>
  const l = v.labels
  const shown: Shown = l.radius !== undefined ? 'radius' : 'diameter'
  return solveRound(item, v.solid, shown, parseFloat(l[shown]!), l.height === undefined ? undefined : parseFloat(l.height))
})

/** A round solid in words: "A paint can is a cylinder with a radius of 3.5 inches and a height of 8 inches." */
const roundStory = (figure: Round): ItemTemplate => tpl('word', figure, (rng, { choices }) => {
  const p = roundPick(rng, figure)
  const u = p.s.u.many
  const sizes = [`a ${p.shown} of ${p.x} ${u}`, ...(p.h !== undefined ? [`a height of ${p.h} ${u}`] : []), ...(p.slant !== undefined ? [`a slant height of ${p.slant} ${u}`] : [])]
  const list = sizes.length === 3 ? `${sizes[0]}, ${sizes[1]} and ${sizes[2]}` : sizes.join(' and ')
  return made(rng, choices, {
    skillId: SKILL, format: 'word',
    prompt: `${cap(p.s.a)} is a ${figure} with ${list}. ${p.s.asks[p.ask]} ${roundAsk(p.places)}`,
  }, roundOp(p))
}, item => {
  const figure = /cylinder/.test(item.prompt) ? 'cylinder' : /cone/.test(item.prompt) ? 'cone' : 'sphere'
  const shown: Shown = /radius of/.test(item.prompt) ? 'radius' : 'diameter'
  const h = /(?<!slant )height of/.test(item.prompt) ? after(item.prompt, /(?<!slant )height of ([\d.]+)/) : undefined
  return solveRound(item, figure, shown, after(item.prompt, /(?:radius|diameter) of ([\d.]+)/), h)
})

// ---------- square pyramid (exact) ----------

const PYRAMIDS: { a: string; u: Unit; s: Span; h: Span; ask: string }[] = [
  { a: 'a camping tent', u: FEET, s: [6, 12], h: [5, 9], ask: 'How many cubic feet of space are inside it?' },
  { a: 'a gift box', u: INCHES, s: [3, 8], h: [4, 9], ask: 'How many cubic inches of space are inside it?' },
  { a: 'a glass display case', u: INCHES, s: [10, 16], h: [10, 18], ask: 'How many cubic inches of space are inside it?' },
]

/**
 * A square pyramid with whole sides, the base side × side × height a multiple of 3 so the volume is a whole number; half
 * the time its slanted height √(h² + (s ÷ 2)²) to the tenth (on BigInt: sqrtRounded(25 (4h² + s²)) ÷ 10).
 */
function pyramidPick(rng: Rng): { t: (typeof PYRAMIDS)[number]; s: number; h: number; slant?: number } {
  const t = rng.pick(PYRAMIDS)
  for (;;) {
    const s = rng.int(t.s[0], t.s[1]), h = rng.int(t.h[0], t.h[1])
    if ((s * s * h) % 3 !== 0) continue
    if (rng.next() < 0.5) return { t, s, h }
    const sl = Number(decText(sqrtRounded(25 * (4 * h * h + s * s), 0))) / 10
    return sl > h ? { t, s, h, slant: Number(sl.toFixed(1)) } : { t, s, h }
  }
}
const pyramidOp = (s: number, h: number, slant?: number): GeoOperands => ({ figure: 'pyramid', ask: 'volume', dims: { s, h, ...(slant !== undefined ? { slant } : {}) } })
const pyramidKey = (s: number, h: number): number => (s * s * h) / 3

const pyramidVisual = tpl('visual', 'pyramid', (rng, { choices }) => {
  const { t, s, h, slant } = pyramidPick(rng)
  const v = solidVisual('pyramid', { length: sideLabel(s, t.u), width: sideLabel(s, t.u), height: sideLabel(h, t.u), ...(slant !== undefined ? { slant: sideLabel(slant, t.u) } : {}) })
  return made(rng, choices, { skillId: SKILL, format: 'visual', visual: v, prompt: `This ${t.a.replace(/^an? /, '')} is a pyramid with a square base. ${t.ask}` }, pyramidOp(s, h, slant))
}, item => {
  const l = labelsOf(item)
  return geoAnswer(item, pyramidKey(parseFloat(l.length!), parseFloat(l.height!)))
})

const pyramidStory = tpl('word', 'pyramid', (rng, { choices }) => {
  const { t, s, h, slant } = pyramidPick(rng)
  const u = t.u.many
  const sizes = slant === undefined ? `${s} ${u} on each side and a height of ${h} ${u}` : `${s} ${u} on each side, a height of ${h} ${u} and a slant height of ${slant} ${u}`
  return made(rng, choices, { skillId: SKILL, format: 'word', prompt: `${cap(t.a)} is a pyramid with a square base ${sizes}. ${t.ask}` }, pyramidOp(s, h, slant))
}, item => geoAnswer(item, pyramidKey(after(item.prompt, /base ([\d.]+)/), after(item.prompt, /(?<!slant )height of ([\d.]+)/))))

// ---------- trapezoid (exact) ----------

/** Trapezoids, with spans for the top (the shorter parallel side), the bottom and the height. */
const TRAPS: { the: string; u: Unit; top: Span; bottom: Span; h: Span; ask: string }[] = [
  { the: 'the end of a water trough', u: FEET, top: [1, 2], bottom: [2, 3], h: [1, 2], ask: 'How many square feet of wood make it?' },
  { the: 'a garden bed', u: FEET, top: [4, 8], bottom: [8, 14], h: [4, 7], ask: 'How many square feet of ground does it cover?' },
  { the: 'a window', u: INCHES, top: [20, 30], bottom: [32, 48], h: [16, 30], ask: 'How many square inches of glass fill it?' },
  { the: 'the top of a ramp section', u: FEET, top: [3, 4], bottom: [5, 7], h: [3, 5], ask: 'How many square feet of mat cover it?' },
]
const trapKey = (a: number, b: number, h: number): number => half(mul(add(a, b), h))
const trapOp = (a: number, b: number, h: number, slant?: number): GeoOperands => ({ figure: 'trapezoid', ask: 'area', dims: { a, b, h, ...(slant !== undefined ? { slant } : {}) } })

/** A trapezoid's top, bottom and height (one place now and then), with its area exact to at most two places. */
function trapPick(rng: Rng, t: (typeof TRAPS)[number]): { a: number; b: number; h: number } {
  for (;;) {
    const a = measure(rng, t.top, 0.3), b = measure(rng, t.bottom, 0.3), h = measure(rng, t.h, 0.3)
    if (a < b && toDec(trapKey(a, b, h)).places <= 2) return { a, b, h }
  }
}

/**
 * A trapezoid picture: top, bottom and height labelled, and half the time its right leg (the slanted side) at the length
 * the renderer draws, √((0.6 (b − a))² + h²) to the tenth. Four in five drawn to scale, the rest captioned.
 */
const trapVisual = tpl('visual', 'trapezoid', (rng, { choices }) => {
  const t = rng.pick(TRAPS)
  const loose = rng.next() < 0.2
  for (;;) {
    const { a, b, h } = trapPick(rng, t)
    const sl = tenth(Math.hypot((1 - TRAPEZOID_LEFT) * (b - a), h))
    const slant = rng.next() < 0.5 && sl > h ? sl : undefined
    const v = shapeVisual('trapezoid', { top: sideLabel(a, t.u), bottom: sideLabel(b, t.u), height: sideLabel(h, t.u), ...(slant !== undefined ? { slant: sideLabel(slant, t.u) } : {}) })
    if (!loose && !drawnToScale(v)) continue
    return made(rng, choices, { skillId: SKILL, format: 'visual', visual: v, prompt: `This is ${t.the}, shaped like a trapezoid. ${t.ask}` }, trapOp(a, b, h, slant))
  }
}, item => {
  const l = labelsOf(item)
  return geoAnswer(item, trapKey(parseFloat(l.top!), parseFloat(l.bottom!), parseFloat(l.height!)))
})

/** A trapezoid in words; half the time its two equal slanted sides too, √(((b − a) ÷ 2)² + h²) to the tenth. */
const trapStory = tpl('word', 'trapezoid', (rng, { choices }) => {
  const t = rng.pick(TRAPS)
  const { a, b, h } = trapPick(rng, t)
  const sl = tenth(Math.hypot((b - a) / 2, h))
  const slant = rng.next() < 0.5 && sl > h ? sl : undefined
  const u = t.u.many, of = (n: number): string => `${n} ${n === 1 ? t.u.one : t.u.many}`
  const sides = slant === undefined ? `Its parallel sides are ${a} and ${b} ${u}, and its height is ${of(h)}.`
    : `Its parallel sides are ${a} and ${b} ${u}, each slanted side is ${of(slant)}, and its height is ${of(h)}.`
  return made(rng, choices, { skillId: SKILL, format: 'word', prompt: `${cap(t.the)} is a trapezoid. ${sides} ${t.ask}` }, trapOp(a, b, h, slant))
}, item => {
  const [a, b] = decimalNums(item.prompt.replace(/^[^.]*\./, ''))
  return geoAnswer(item, trapKey(a, b, after(item.prompt, /height is ([\d.]+)/)))
})

// ---------- box surface area (exact) ----------

const BOXES: { thing: string; u: Unit; l: Span; w: Span; h: Span; ask: string }[] = [
  { thing: 'gift box', u: INCHES, l: [8, 16], w: [4, 10], h: [3, 8], ask: 'How many square inches of wrapping paper cover it, with no overlap?' },
  { thing: 'shipping box', u: INCHES, l: [12, 24], w: [8, 16], h: [6, 16], ask: 'How many square inches of cardboard make it, with no overlap?' },
  { thing: 'wooden storage box', u: FEET, l: [3, 5], w: [2, 3], h: [2, 3], ask: 'How many square feet of paint cover the outside, top and bottom included?' },
]
/** A box's sides, one of them (chance 0.4) with one place, narrower than it is long. */
function boxPick(rng: Rng, t: (typeof BOXES)[number]): { l: number; w: number; h: number } {
  for (;;) {
    const which = rng.next() < 0.4 ? rng.int(0, 2) : -1
    const l = measure(rng, t.l, which === 0 ? 1 : 0), w = measure(rng, t.w, which === 1 ? 1 : 0), h = measure(rng, t.h, which === 2 ? 1 : 0)
    if (w < l) return { l, w, h }
  }
}
const boxKey = (l: number, w: number, h: number): number => mul(2, add(mul(l, w), mul(l, h), mul(w, h)))
const boxOp = (d: { l: number; w: number; h: number }): GeoOperands => ({ figure: 'box', ask: 'surfaceArea', dims: { ...d } })

const boxVisual = tpl('visual', 'box', (rng, { choices }) => {
  const t = rng.pick(BOXES)
  const loose = rng.next() < 0.2
  for (;;) {
    const d = boxPick(rng, t)
    const v = solidVisual('box', { length: sideLabel(d.l, t.u), width: sideLabel(d.w, t.u), height: sideLabel(d.h, t.u) })
    if (!loose && !drawnToScale(v)) continue
    return made(rng, choices, { skillId: SKILL, format: 'visual', visual: v, prompt: `This ${t.thing} is a rectangular prism. ${t.ask}` }, boxOp(d))
  }
}, item => {
  const l = labelsOf(item)
  return geoAnswer(item, boxKey(parseFloat(l.length!), parseFloat(l.width!), parseFloat(l.height!)))
})

const boxStory = tpl('word', 'box', (rng, { choices }) => {
  const t = rng.pick(BOXES)
  const d = boxPick(rng, t)
  const u = t.u.many
  return made(rng, choices, { skillId: SKILL, format: 'word', prompt: `A ${t.thing} is ${d.l} ${u} long, ${d.w} ${u} wide and ${d.h} ${u} tall. ${t.ask}` }, boxOp(d))
}, item => {
  const [l, w, h] = decimalNums(item.prompt)
  return geoAnswer(item, boxKey(l, w, h))
})

// ---------- spot the mistake ----------

/** Every line's numbers (after its "1. "), as a list per line. */
const lineNums = (item: Item): number[][] => (item.visual as { lines: string[] }).lines.map(l => decimalNums(l.replace(/^\d+\. /, '')))
function firstBad(item: Item, expected: number[][]): string {
  const i = lineNums(item).findIndex((g, k) => g.join(',') !== expected[k].join(','))
  if (i < 0) throw new Error(`${item.templateId}: no mistake`)
  return `line${i + 1}`
}

/** Cones with a whole radius (3 or more, so r × 2 never equals r × r) and a height that is a multiple of 3. */
const SPOT_CONES: { what: string; u: Unit; r: Span; h: Span }[] = [
  { what: 'a traffic cone', u: INCHES, r: [5, 7], h: [18, 27] },
  { what: 'a funnel', u: INCHES, r: [3, 5], h: [6, 9] },
  { what: 'a pile of road salt', u: FEET, r: [6, 12], h: [6, 9] },
]

/**
 * A cone's volume with π = 3.14 (Ruling G22: the lines are exact, the prompt says "using 3.14 for π", and the answer is a
 * line, so no rounding is asked), in three lines: the radius squared (bad: r × 2), the base's area (bad: a keying slip,
 * ten off), the volume (bad: the ⅓ dropped, or ten off). The height is a multiple of 3, so every line is exact; a slip is
 * carried on into the later lines.
 */
const spotCone: ItemTemplate = {
  id: `${SKILL}.spotMistake.cone`, skillId: SKILL, format: 'spotMistake',
  make(rng) {
    const name = rng.pick(NAMES)
    const { what, u, r: rs, h: hs } = rng.pick(SPOT_CONES)
    const bad = rng.int(1, 3)
    const r = rng.int(rs[0], rs[1]), h = 3 * rng.int(hs[0] / 3, hs[1] / 3)
    const sq = bad === 1 ? 2 * r : r * r
    const B0 = mul(3.14, sq)
    const B = bad === 2 ? slip(rng, [add(B0, 10), exact.sub(B0, 10)], B0) : B0
    const V = mul(B, h / 3)
    const dropped = bad === 3 && rng.next() < 0.5
    const line3 = dropped ? `3. Volume: ${fmt(B)} × ${h} = ${fmt(mul(B, h))} cubic ${u.many}`
      : `3. Volume: ${fmt(B)} × ${h} ÷ 3 = ${fmt(bad === 3 ? slip(rng, [add(V, 10), exact.sub(V, 10)], V) : V)} cubic ${u.many}`
    const lines = [`1. Radius squared: ${r} × ${bad === 1 ? 2 : r} = ${fmt(sq)}`, `2. Base area: 3.14 × ${fmt(sq)} = ${fmt(B)}`, line3]
    const prompt = `${name} found the volume of ${what}, a cone with a radius of ${r} ${u.many} and a height of ${h} ${u.many}, using 3.14 for π. Which line has the mistake?`
    return workedMade(SKILL, prompt, lines, bad)
  },
  solve: item => {
    const [r, h] = decimalNums(item.prompt.replace(/using 3\.14/, ''))
    const B = mul(3.14, r * r)
    return firstBad(item, [[r, r, r * r], [3.14, r * r, B], [B, h, 3, mul(B, h / 3)]])
  },
}

/** Isosceles trapezoids with whole sides: [half the difference of the bases, height, slanted side], Pythagorean triples. */
const TRIPLES: [number, number, number][] = [[3, 4, 5], [4, 3, 5], [6, 8, 10], [8, 6, 10], [5, 12, 13], [12, 5, 13]]
const SPOT_TRAPS: { what: string; u: Unit; a: Span }[] = [
  { what: 'a garden bed', u: FEET, a: [4, 10] },
  { what: 'the end of a water trough', u: INCHES, a: [10, 20] },
  { what: 'the top of a ramp section', u: FEET, a: [3, 6] },
]

/**
 * A trapezoid's area in three lines: the parallel sides added (bad: a slanted side used for one), times the height (bad:
 * the slanted side used for the height), half of that (bad: doubled, or ten off). A slip is carried on.
 */
const spotTrapezoid: ItemTemplate = {
  id: `${SKILL}.spotMistake.trapezoid`, skillId: SKILL, format: 'spotMistake',
  make(rng) {
    const name = rng.pick(NAMES)
    const { what, u, a: as } = rng.pick(SPOT_TRAPS)
    const bad = rng.int(1, 3)
    for (;;) {
      const [d, h, sl] = rng.pick(TRIPLES)
      const a = rng.int(as[0], as[1]), b = a + 2 * d
      if (sl === b || sl === a) continue
      const S = a + (bad === 1 ? sl : b)
      const P = S * (bad === 2 ? sl : h)
      const A = half(P)
      const doubled = bad === 3 && rng.next() < 0.5
      const line3 = doubled ? `3. Take half: ${fmt(P)} × 2 = ${fmt(2 * P)} square ${u.many}`
        : `3. Take half: ${fmt(P)} ÷ 2 = ${fmt(bad === 3 ? slip(rng, [add(A, 10), exact.sub(A, 10)], A) : A)} square ${u.many}`
      const lines = [`1. Add the parallel sides: ${a} + ${bad === 1 ? sl : b} = ${S}`, `2. Multiply by the height: ${S} × ${bad === 2 ? sl : h} = ${fmt(P)}`, line3]
      const prompt = `${name} found the area of ${what}, a trapezoid. Its parallel sides are ${a} and ${b} ${u.many}, each slanted side is ${sl} ${u.many}, and its height is ${h} ${u.many}. Which line has the mistake?`
      return workedMade(SKILL, prompt, lines, bad)
    }
  },
  solve: item => {
    const [a, b, , h] = decimalNums(item.prompt)
    const P = (a + b) * h
    return firstBad(item, [[a, b, a + b], [a + b, h, P], [P, 2, half(P)]])
  },
}

export const SHEET_SOLID_TEMPLATES: ItemTemplate[] = [
  roundVisual('cylinder'), roundVisual('cone'), roundVisual('sphere'), pyramidVisual, trapVisual, boxVisual,
  roundStory('cylinder'), roundStory('cone'), roundStory('sphere'), pyramidStory, trapStory, boxStory,
  spotCone, spotTrapezoid,
]
