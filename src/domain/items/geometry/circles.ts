import type { Rng } from '../../rng'
import type { Dec, GeometryVisual, Item } from '../../types'
import { decMul, decText } from '../../decimals'
import { formatNumber } from '../distractors'
import { workedMade } from '../exponentCommon'
import type { ItemTemplate } from '../generator'
import { CENTIMETERS, FEET, INCHES, METERS, decimalNums, exact, geoAnswer, geoMade, len, sideLabel, slip } from './geoCommon'
import type { GeoOperands, Unit } from './geoCommon'
import { piKeys } from './round'

/**
 * Task G6: circumference and circle-area (Stage 5 §7.2). Calculator on, with the π key; the formula sheet is open (Ruling
 * F5), so the items measure choosing the circle formula and using the radius in it, not recall. Every item asks a
 * rounding ("Round to the nearest tenth." or "… whole number.") and carries it in geoOperands.dims.roundPlaces (Ruling
 * G5); the key is the π-key value rounded half-up, and the π = 3.14 rounding is accepted too when it differs (round.ts
 * piKeys, Ruling G7). Every template types on the decimal pad, always. Radii are whole up to 20 or have one place;
 * diameters are up to 40. A half or a quarter circle appears only in a word item that says so (no picture). Wrong
 * answers (geoCommon circleWrongs): the radius and diameter swapped and the area for the circumference or the reverse
 * (formula), r × 2 for r² and (π × r)² (concept); each is worked out exactly and rounded as the item asks.
 */

const NAMES = ['Dana', 'Luis', 'Kim', 'Marcus', 'Aisha', 'Tom', 'Rosa', 'Jamal']
type Span = [number, number]
type Shown = 'radius' | 'diameter'

const tpl = (skillId: string, format: ItemTemplate['format'], name: string, make: ItemTemplate['make'], solve: ItemTemplate['solve']): ItemTemplate =>
  ({ id: `${skillId}.${format === 'word' ? 'story' : format}.${name}`, skillId, format, make, solve })

/** The rounding place, as the prompt asks it. */
const roundAsk = (places: 0 | 1): string => (places === 1 ? 'Round to the nearest tenth.' : 'Round to the nearest whole number.')
const roundPlaces = (rng: Rng): 0 | 1 => (rng.next() < 0.5 ? 1 : 0)
/** A measure in its span, whole or (one time in three) with one place. */
const measure = (rng: Rng, [lo, hi]: Span): number => {
  for (;;) {
    const x = len(rng, lo, hi, 1 / 3)
    if (x <= hi) return x
  }
}
const circleOp = (ask: 'circumference' | 'area', shown: Shown, x: number, places: 0 | 1, part?: 2 | 4): GeoOperands =>
  ({ figure: 'circle', ask, dims: { [shown === 'radius' ? 'r' : 'd']: x, roundPlaces: places, ...(part ? { part } : {}) } })
const made = (rng: Rng, n: Parameters<typeof geoMade>[1], base: Parameters<typeof geoMade>[2], op: GeoOperands) =>
  geoMade(rng, n, base, op, { kind: 'decimal' })

/**
 * The answer worked out again from what the student sees (the prompt's or the picture's measure, the words radius or
 * diameter, half or quarter, the rounding asked), with piKeys.
 */
function solveCircle(item: Item, x: number, shown: Shown): string {
  const places = /nearest tenth/.test(item.prompt) ? 1 : 0
  const share: Dec = /half circle/.test(item.prompt) ? { units: 5, places: 1 } : /quarter circle/.test(item.prompt) ? { units: 25, places: 2 } : { units: 1, places: 0 }
  const r = exact.mul(x, shown === 'radius' ? 1 : 0.5)
  const c = item.skillId === 'circumference' ? exact.mul(2, r) : exact.mul(r, r)
  const cDec = decMul({ units: Math.round(c * 10_000), places: 4 }, share)
  return geoAnswer(item, Number(decText(piKeys(pi => decMul(pi, cDec), places).key)))
}
const solveWords = (item: Item): string => solveCircle(item, decimalNums(item.prompt)[0], /radius/.test(item.prompt) ? 'radius' : 'diameter')
const solvePicture = (item: Item): string => {
  const v = item.visual as Extract<GeometryVisual, { kind: 'circle' }>
  return solveCircle(item, parseFloat(v.label), v.show)
}

// ---------- pictures (both skills) ----------

/** Round things seen from above, with realistic radius and diameter spans in their unit, and the question each asks. */
const PICTURES: { thing: string; u: Unit; r: Span; d: Span; around?: string; area?: string }[] = [
  { thing: 'This is a round table seen from above.', u: FEET, r: [2, 3], d: [3, 6], around: 'How many feet of trim go around its edge?', area: 'How many square feet is its top?' },
  { thing: 'This is a round rug.', u: FEET, r: [2, 5], d: [4, 10], around: 'How many feet of binding go around its edge?', area: 'How many square feet of floor does it cover?' },
  { thing: 'This is a clock face.', u: INCHES, r: [4, 9], d: [8, 18], around: 'How many inches long is the metal rim around it?', area: 'How many square inches of glass cover it?' },
  { thing: 'This is a round lid seen from above.', u: INCHES, r: [2, 6], d: [3, 12], around: 'How many inches long is the rubber seal around its edge?', area: 'What is the area of its top, in square inches?' },
  { thing: 'This is a pizza seen from above.', u: INCHES, r: [4, 9], d: [8, 18], around: 'How many inches long is the crust around its edge?', area: 'How many square inches of pizza is it?' },
  { thing: 'This is a bike wheel.', u: INCHES, r: [10, 14], d: [20, 29], around: 'How many inches does the bike roll forward in one full turn of the wheel?' },
  { thing: 'This is the drum of a garden hose reel.', u: INCHES, r: [4, 9], d: [8, 18], around: 'How many inches of hose does one full wrap around the drum take?' },
  { thing: 'This is the circle of lawn a sprinkler waters.', u: FEET, r: [8, 20], d: [16, 40], area: 'How many square feet of lawn does it water?' },
]

/** A circle picture with its radius or diameter labelled; the prompt names the thing, the unit and the rounding, never a number. */
function pictureItem(skillId: 'circumference' | 'circle-area') {
  const ask = skillId === 'circumference' ? 'circumference' : 'area'
  const settings = PICTURES.filter(p => (ask === 'area' ? p.area : p.around) !== undefined)
  return tpl(skillId, 'visual', 'circle', (rng, { choices }) => {
    const p = rng.pick(settings)
    const shown: Shown = rng.next() < 0.5 ? 'radius' : 'diameter'
    const x = measure(rng, shown === 'radius' ? p.r : p.d)
    const places = roundPlaces(rng)
    return made(rng, choices, {
      skillId, format: 'visual', visual: { kind: 'circle', show: shown, label: sideLabel(x, p.u) },
      prompt: `${p.thing} ${ask === 'area' ? p.area : p.around} ${roundAsk(places)}`,
    }, circleOp(ask, shown, x, places))
  }, solvePicture)
}

// ---------- circumference: symbolic and word ----------

/** A circle given by its radius or diameter, with no setting. */
const symbolic = tpl('circumference', 'symbolic', 'circle', (rng, { choices }) => {
  const u = rng.pick([CENTIMETERS, INCHES, FEET, METERS])
  const shown: Shown = rng.next() < 0.5 ? 'radius' : 'diameter'
  const x = measure(rng, shown === 'radius' ? [1, 20] : [2, 40])
  const places = roundPlaces(rng)
  return made(rng, choices, {
    skillId: 'circumference', format: 'symbolic',
    prompt: `A circle has a ${shown} of ${x} ${u.many}. What is its circumference, in ${u.many}? ${roundAsk(places)}`,
  }, circleOp('circumference', shown, x, places))
}, solveWords)

/** Settings for the distance around a circle: the measure each names, its span and unit, and the sentence. */
const AROUND: { shown: Shown; u: Unit; span: Span; say: (x: number) => string }[] = [
  { shown: 'diameter', u: INCHES, span: [20, 29], say: x => `A bike wheel has a diameter of ${x} inches. How many inches does the bike roll forward in one full turn of the wheel?` },
  { shown: 'radius', u: INCHES, span: [4, 9], say: x => `The drum of a garden hose reel has a radius of ${x} inches. How many inches of hose does one full wrap around the drum take?` },
  { shown: 'diameter', u: FEET, span: [3, 6], say: x => `Trim goes around the edge of a round table with a diameter of ${x} feet. How many feet of trim are needed?` },
  { shown: 'radius', u: INCHES, span: [4, 9], say: x => `A metal rim goes around a clock face with a radius of ${x} inches. How many inches long is the rim?` },
  { shown: 'diameter', u: INCHES, span: [3, 12], say: x => `A rubber seal goes around the edge of a round lid with a diameter of ${x} inches. How many inches long is the seal?` },
  { shown: 'diameter', u: FEET, span: [4, 10], say: x => `Binding is sewn around the edge of a round rug with a diameter of ${x} feet. How many feet of binding are needed?` },
  { shown: 'radius', u: FEET, span: [8, 20], say: x => `A sprinkler waters a circle of lawn with a radius of ${x} feet. How many feet of edging go around the watered circle?` },
  { shown: 'diameter', u: INCHES, span: [8, 18], say: x => `A pizza has a diameter of ${x} inches. How many inches long is the crust around its edge?` },
]

const storyAround = tpl('circumference', 'word', 'around', (rng, { choices }) => {
  const s = rng.pick(AROUND)
  const x = measure(rng, s.span)
  const places = roundPlaces(rng)
  return made(rng, choices, { skillId: 'circumference', format: 'word', prompt: `${s.say(x)} ${roundAsk(places)}` }, circleOp('circumference', s.shown, x, places))
}, solveWords)

// ---------- circle-area: word ----------

/** Settings for the area of a circle, or of a half or quarter circle that the sentence names. */
const AREAS: { shown: Shown; span: Span; part?: 2 | 4; say: (x: number) => string }[] = [
  { shown: 'diameter', span: [8, 18], say: x => `A pizza has a diameter of ${x} inches. How many square inches of pizza is that?` },
  { shown: 'diameter', span: [3, 6], say: x => `A round table has a diameter of ${x} feet. How many square feet of glass cover its top?` },
  { shown: 'radius', span: [8, 20], say: x => `A sprinkler waters a circle of lawn with a radius of ${x} feet. How many square feet of lawn does it water?` },
  { shown: 'diameter', span: [4, 10], say: x => `A round rug has a diameter of ${x} feet. How many square feet of floor does it cover?` },
  { shown: 'radius', span: [4, 9], say: x => `A clock face has a radius of ${x} inches. How many square inches of glass cover it?` },
  { shown: 'diameter', span: [3, 12], say: x => `A round lid has a diameter of ${x} inches. What is the area of its top, in square inches?` },
  { shown: 'radius', span: [2, 5], part: 2, say: x => `A rug is a half circle with a radius of ${x} feet. How many square feet of floor does it cover?` },
  { shown: 'diameter', span: [3, 6], part: 2, say: x => `A table top is a half circle with a diameter of ${x} feet. How many square feet is the table top?` },
  { shown: 'radius', span: [8, 20], part: 4, say: x => `A sprinkler in the corner of a yard waters a quarter circle of lawn with a radius of ${x} feet. How many square feet does it water?` },
  { shown: 'radius', span: [8, 16], part: 4, say: x => `A corner shelf is a quarter circle with a radius of ${x} inches. How many square inches is its top?` },
]

const storyArea = tpl('circle-area', 'word', 'area', (rng, { choices }) => {
  const s = rng.pick(AREAS)
  const x = measure(rng, s.span)
  const places = roundPlaces(rng)
  return made(rng, choices, { skillId: 'circle-area', format: 'word', prompt: `${s.say(x)} ${roundAsk(places)}` }, circleOp('area', s.shown, x, places, s.part))
}, solveWords)

// ---------- circle-area: spot the mistake ----------

/** Round things given by an even whole diameter (radius 3 or more, so r × 2 never equals r × r), in their unit. */
const SPOTS: { what: string; u: Unit; d: Span }[] = [
  { what: 'a pizza', u: INCHES, d: [8, 18] },
  { what: 'a round rug', u: FEET, d: [6, 12] },
  { what: 'a clock face', u: INCHES, d: [8, 18] },
  { what: 'a round lid', u: INCHES, d: [6, 12] },
  { what: 'a round table', u: FEET, d: [6, 8] },
  { what: 'the circle of lawn a sprinkler waters', u: FEET, d: [16, 40] },
]
const fmt = formatNumber
/** Every line's numbers (after its "1. "), as a list per line. */
const lineNums = (item: Item): number[][] => (item.visual as { lines: string[] }).lines.map(l => decimalNums(l.replace(/^\d+\. /, '')))

/**
 * A circle's area from its diameter with π = 3.14 (as the formula sheet prints it), in three lines: the radius (bad: the
 * diameter doubled), the radius squared (bad: r × 2 for r²), the area (bad: a keying slip, ten off, or the circumference
 * worked, 2 × 3.14 × r). A slip is carried on into the later lines.
 */
const spot: ItemTemplate = {
  id: 'circle-area.spotMistake', skillId: 'circle-area', format: 'spotMistake',
  make(rng) {
    const name = rng.pick(NAMES)
    const { what, u, d: span } = rng.pick(SPOTS)
    const bad = rng.int(1, 3)
    const d = 2 * rng.int(span[0] / 2, span[1] / 2)
    const r = bad === 1 ? 2 * d : d / 2
    const sq = bad === 2 ? 2 * r : r * r
    const A = exact.mul(3.14, sq)
    const around = bad === 3 && rng.next() < 0.5
    const line3 = bad !== 3 ? `3. Area: 3.14 × ${fmt(sq)} = ${fmt(A)} square ${u.many}`
      : around ? `3. Area: 2 × 3.14 × ${fmt(r)} = ${fmt(exact.mul(2, 3.14, r))} square ${u.many}`
        : `3. Area: 3.14 × ${fmt(sq)} = ${fmt(slip(rng, [exact.add(A, 10), exact.sub(A, 10)], A))} square ${u.many}`
    const lines = [`1. Radius: ${d} ${bad === 1 ? '×' : '÷'} 2 = ${fmt(r)}`, `2. Radius squared: ${fmt(r)} × ${bad === 2 ? 2 : fmt(r)} = ${fmt(sq)}`, line3]
    const prompt = `${name} found the area of ${what}, with a diameter of ${d} ${u.many}, using 3.14 for π. Which line has the mistake?`
    return workedMade('circle-area', prompt, lines, bad)
  },
  solve: item => {
    const got = lineNums(item)
    const d = decimalNums(item.prompt.replace(/using 3\.14/, ''))[0]
    const r = d / 2
    const expected = [[d, 2, r], [r, r, r * r], [3.14, r * r, exact.mul(3.14, r * r)]]
    const i = got.findIndex((g, k) => g.join(',') !== expected[k].join(','))
    if (i < 0) throw new Error(`${item.templateId}: no mistake`)
    return `line${i + 1}`
  },
}

export const CIRCLE_TEMPLATES: ItemTemplate[] = [pictureItem('circumference'), symbolic, storyAround, pictureItem('circle-area'), storyArea, spot]
