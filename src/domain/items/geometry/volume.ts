import type { Rng } from '../../rng'
import type { ItemTemplate } from '../generator'
import { FEET, INCHES, METERS, YARDS, exact, geoAnswer, geoMade, sideLabel, solidVisual } from './geoCommon'
import type { GeoOperands, Unit } from './geoCommon'
import { len, nums } from './composite'

/**
 * Task G5: volume-box (Stage 5 §7.2). Calculator on: a given length may have one decimal place, and the key, l × w × h,
 * is worked out exactly (geoCommon `exact`). Counting unit cubes is whole by nature and types on the whole-number pad; the
 * other templates type on the decimal pad, always. Wrong answers: one layer or the base's area given for the volume, a
 * side face, the three lengths added, the surface area (formula); on the cube picture, the squares that show counted or a
 * layer miscounted (misread). The formula sheet is open (Ruling F5).
 */

const SKILL = 'volume-box'
const { mul } = exact

const tpl = (format: ItemTemplate['format'], name: string, make: ItemTemplate['make'], solve: ItemTemplate['solve']): ItemTemplate =>
  ({ id: `${SKILL}.${format === 'word' ? 'story' : format}.${name}`, skillId: SKILL, format, make, solve })

type Span = [number, number]

/** A box: length, width (going back) and height, each from its span, with one place in at most one of them (chance p). */
function boxSides(rng: Rng, l: Span, w: Span, h: Span, p: number): { l: number; w: number; h: number } {
  const which = rng.next() < p ? rng.int(0, 2) : -1
  return { l: len(rng, l[0], l[1], which === 0 ? 1 : 0), w: len(rng, w[0], w[1], which === 1 ? 1 : 0), h: len(rng, h[0], h[1], which === 2 ? 1 : 0) }
}
const boxOp = (d: { l: number; w: number; h: number }): GeoOperands => ({ figure: 'box', ask: 'volume', dims: { ...d } })

// ---------- visual ----------

/** A box of unit cubes, cols across, rows going back, layers high: count them (whole-number pad). */
const cubes = tpl('visual', 'cubes', (rng, { choices }) => {
  const u = rng.pick([INCHES, FEET, FEET, METERS, YARDS])
  const cols = rng.int(2, 6), rows = rng.int(2, 4), layers = rng.int(2, 5)
  return geoMade(rng, choices, {
    skillId: SKILL, format: 'visual', visual: { kind: 'unitGrid', cols, rows, layers },
    prompt: `Each small cube is 1 cubic ${u.one}. What is the volume of the whole stack, in cubic ${u.many}?`,
  }, { figure: 'cubes', ask: 'volume', dims: { cols, rows, layers } })
}, item => {
  const v = item.visual as { cols: number; rows: number; layers: number }
  return geoAnswer(item, v.cols * v.rows * v.layers)
})

/**
 * Boxes on a picture, with realistic sizes in their unit. Small boxes in feet matter: there the surface area is more than
 * the volume, so the key is not always the largest choice (on big boxes every honest wrong is smaller).
 */
const BOXES: { thing: string; u: Unit; l: Span; w: Span; h: Span }[] = [
  { thing: 'shipping box', u: INCHES, l: [10, 36], w: [6, 24], h: [6, 24] },
  { thing: 'toolbox', u: INCHES, l: [14, 24], w: [6, 12], h: [6, 12] },
  { thing: 'storage bin', u: FEET, l: [2, 6], w: [2, 4], h: [2, 4] },
  { thing: 'wooden crate', u: FEET, l: [3, 8], w: [2, 5], h: [2, 5] },
]

/** A labelled box (length, width, height). Four in five drawn to scale (the renderer's box ranges), the rest captioned. */
const box = tpl('visual', 'box', (rng, { choices }) => {
  const { thing, u, l, w, h } = rng.pick(BOXES)
  const loose = rng.next() < 0.2
  for (;;) {
    const d = boxSides(rng, l, w, h, 0.4)
    const v = solidVisual('box', { length: sideLabel(d.l, u), width: sideLabel(d.w, u), height: sideLabel(d.h, u) })
    if (d.w >= d.l || (!loose && v.kind === 'solid' && v.notToScale)) continue
    return geoMade(rng, choices, {
      skillId: SKILL, format: 'visual', visual: v,
      prompt: `This is a ${thing}. What is its volume, in cubic ${u.many}?`,
    }, boxOp(d), { kind: 'decimal' })
  }
}, item => {
  const l = (item.visual as { labels: Record<string, string> }).labels
  return geoAnswer(item, mul(parseFloat(l.length), parseFloat(l.width), parseFloat(l.height)))
})

// ---------- symbolic ----------

/** A box given by its three measurements, with no setting. */
const symbolic = tpl('symbolic', 'box', (rng, { choices }) => {
  const u: Unit = rng.pick([INCHES, FEET, METERS])
  const d = u === INCHES ? boxSides(rng, [8, 40], [4, 24], [4, 24], 0.5) : u === FEET ? boxSides(rng, [2, 10], [2, 6], [2, 6], 0.5) : boxSides(rng, [2, 5], [2, 4], [2, 4], 0.5)
  return geoMade(rng, choices, {
    skillId: SKILL, format: 'symbolic',
    prompt: `A box measures ${d.l} ${u.many} long, ${d.w} ${u.many} wide and ${d.h} ${u.many} tall. What is its volume, in cubic ${u.many}?`,
  }, boxOp(d), { kind: 'decimal' })
}, item => {
  const [l, w, h] = nums(item.prompt)
  return geoAnswer(item, mul(l, w, h))
})

// ---------- word ----------

/** Settings with realistic sizes in their unit (design §4: a moving box, a fish tank, a storage unit, a planter …). */
const SETTINGS: { thing: string; ask: (u: Unit) => string; u: Unit; l: Span; w: Span; h: Span }[] = [
  { thing: 'moving box', ask: u => `How many cubic ${u.many} of space are inside it`, u: INCHES, l: [16, 24], w: [10, 18], h: [10, 18] },
  { thing: 'fish tank', ask: u => `How many cubic ${u.many} of water fill it`, u: INCHES, l: [20, 48], w: [10, 18], h: [12, 24] },
  { thing: 'storage unit', ask: u => `How many cubic ${u.many} of space does it have`, u: FEET, l: [5, 20], w: [5, 15], h: [8, 10] },
  { thing: 'planter', ask: u => `How many cubic ${u.many} of soil fill it`, u: INCHES, l: [18, 48], w: [8, 16], h: [8, 16] },
  { thing: 'raised garden bed', ask: u => `How many cubic ${u.many} of soil fill it`, u: FEET, l: [4, 12], w: [3, 5], h: [2, 3] },
  { thing: 'shipping crate', ask: u => `How many cubic ${u.many} of space are inside it`, u: FEET, l: [3, 8], w: [2, 5], h: [2, 5] },
]

/** A box-shaped container from everyday life: its volume. */
const story = tpl('word', 'container', (rng, { choices }) => {
  const s = rng.pick(SETTINGS)
  for (;;) {
    const d = boxSides(rng, s.l, s.w, s.h, 0.4)
    if (d.w > d.l) continue
    return geoMade(rng, choices, {
      skillId: SKILL, format: 'word',
      prompt: `A ${s.thing} is ${d.l} ${s.u.many} long, ${d.w} ${s.u.many} wide and ${d.h} ${s.u.many} tall. ${s.ask(s.u)}?`,
    }, boxOp(d), { kind: 'decimal' })
  }
}, item => {
  const [l, w, h] = nums(item.prompt)
  return geoAnswer(item, mul(l, w, h))
})

export const VOLUME_TEMPLATES: ItemTemplate[] = [cubes, box, symbolic, story]
