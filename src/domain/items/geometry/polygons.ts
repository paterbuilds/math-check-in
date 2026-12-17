import type { Rng } from '../../rng'
import type { Item } from '../../types'
import { factSlip, noCarry } from '../distractors'
import { workedMade } from '../exponentCommon'
import type { ItemTemplate } from '../generator'
import { FEET, INCHES, METERS, pickName, YARDS, geoAnswer, geoMade, geoTpl as tpl, numIn, shapeVisual, sideLabel, wholeNums, wholeSlip } from './geoCommon'
import type { Span, Unit } from './geoCommon'
import { PARALLELOGRAM_SHIFT, TRIANGLE_APEX } from './scale'

/**
 * Task G4: perimeter, area-rect and area-triangle (Stage 5 §7.2). Calculator off: every length and every answer is a
 * whole number from 1 to 999, and a triangle's base × height is even. The formula sheet is open to the student (Ruling
 * F5), so these items measure choosing and applying the right formula: their wrong choices are the other formula
 * (perimeter for area and the reverse), the ½ dropped or added, the slanted side for the height, a side used for the
 * wrong one, and the arithmetic slips (geoWrongs). Pictures are drawn to scale where the renderer can (Ruling G4), else
 * captioned "Not drawn to scale". A visual item's prompt and read-aloud never give a number printed on the picture.
 */

const LENGTHS = [FEET, INCHES, YARDS, METERS]

/** The whole number printed on a picture label ("12 ft" -> 12). */
const labelNum = (item: Item, key: string): number => {
  const v = item.visual
  if (v?.kind !== 'shape2d') throw new Error(`${item.templateId}: no shape`)
  return parseInt((v.labels as Record<string, string>)[key], 10)
}

/** A length l in lSpan and a shorter width w in wSpan, with l × w at most maxArea and l at most maxRatio × w. */
function rectSides(rng: Rng, lSpan: Span, wSpan: Span, maxArea = Infinity, maxRatio = Infinity): { l: number; w: number } {
  for (;;) {
    const l = rng.int(lSpan[0], lSpan[1]), w = rng.int(wSpan[0], wSpan[1])
    if (w < l && l * w <= maxArea && l <= maxRatio * w) return { l, w }
  }
}

/** A fenced space in words is at most this many times as long as it is wide (Task G9: no parking area 41 feet by 6). */
const YARD_RATIO = 4

/**
 * A picture's rectangle: four in five within the renderer's to-scale range (length at most 2.5 × the width, Ruling G4),
 * the rest any shape (captioned "Not drawn to scale").
 */
function pictureSides(rng: Rng, lSpan: Span, maxArea = Infinity): { l: number; w: number } {
  const loose = rng.next() < 0.2
  for (;;) {
    const { l, w } = rectSides(rng, lSpan, [3, lSpan[1]], maxArea)
    if (loose || l <= 2.5 * w) return { l, w }
  }
}

/** Three sides of a real triangle (each less than the sum of the other two), all different. */
function triangleSides(rng: Rng, lo: number, hi: number): { a: number; b: number; c: number } {
  for (;;) {
    const a = rng.int(lo, hi), b = rng.int(lo, hi), c = rng.int(lo, hi)
    if (a !== b && b !== c && a !== c && a < b + c && b < a + c && c < a + b) return { a, b, c }
  }
}

// ---------- perimeter ----------

const PER = 'perimeter'
/**
 * User decision U5-3 (Ruling F11): a perimeter choice item asked at 3 or 4 choices shows at least 3 or is typed. Since
 * Ruling G30 drops every wrong above 999, the rectangle, fence, baseboard and trim sets had shrunk to 2 (a 50% guess)
 * whenever they were choices; at n = 2 they are asked as before.
 */
const PER_CHOICES = { minChoices: 3 }

/** A rectangle with its length and width labelled, or a square with one side labelled. */
const perVisualRect = tpl(PER, 'visual', 'rectangle', (rng, { choices }) => {
  const u = rng.pick(LENGTHS)
  if (rng.next() < 0.25) {
    const s = rng.int(4, 60)
    return geoMade(rng, choices, { skillId: PER, format: 'visual', prompt: `What is the perimeter of this square, in ${u.many}?`, visual: shapeVisual('square', { width: sideLabel(s, u) }) },
      { figure: 'square', ask: 'perimeter', dims: { s } }, PER_CHOICES)
  }
  const { l, w } = pictureSides(rng, [6, 60])
  return geoMade(rng, choices, { skillId: PER, format: 'visual', prompt: `What is the perimeter of this rectangle, in ${u.many}?`, visual: shapeVisual('rectangle', { width: sideLabel(l, u), height: sideLabel(w, u) }) },
    { figure: 'rectangle', ask: 'perimeter', dims: { l, w } }, PER_CHOICES)
}, item => {
  const v = item.visual as { shape: string }
  return geoAnswer(item, v.shape === 'square' ? 4 * labelNum(item, 'width') : 2 * (labelNum(item, 'width') + labelNum(item, 'height')))
})

/**
 * A triangle with its three sides labelled (no height, so never to scale). Always typed (Ruling G10): every honest slip
 * in adding three sides is smaller than the sum (a side missed, a carry dropped), so the key would be the largest choice.
 */
const perVisualTriangle = tpl(PER, 'visual', 'triangle', (rng, { choices }) => {
  const u = rng.pick(LENGTHS)
  const { a, b, c } = triangleSides(rng, 5, 40)
  return geoMade(rng, choices, {
    skillId: PER, format: 'visual', prompt: `What is the perimeter of this triangle, in ${u.many}?`,
    visual: shapeVisual('triangle', { side: sideLabel(a, u), base: sideLabel(b, u), slant: sideLabel(c, u) }),
  }, { figure: 'triangle', ask: 'perimeter', dims: { a, b, c } }, { typedOnly: true })
}, item => geoAnswer(item, labelNum(item, 'side') + labelNum(item, 'base') + labelNum(item, 'slant')))

/**
 * A rectangle with one side labelled and the other "?"; the perimeter is in the prompt. Always typed (Ruling G10): every
 * honest slip (the known side taken once, not halved, not taken away) is larger than the missing side.
 */
const perVisualMissing = tpl(PER, 'visual', 'missingSide', (rng, { choices }) => {
  const u = rng.pick(LENGTHS)
  const { l, w } = pictureSides(rng, [6, 60])
  // The known side is the length or the width; the other is asked.
  const known = rng.next() < 0.5 ? l : w
  const P = 2 * (l + w)
  const labels = rng.next() < 0.5 ? { width: sideLabel(known, u), height: '?' } : { width: '?', height: sideLabel(known, u) }
  return geoMade(rng, choices, {
    skillId: PER, format: 'visual', visual: shapeVisual('rectangle', labels),
    prompt: `The perimeter of this rectangle is ${P} ${u.many}. How long is the side with the question mark, in ${u.many}?`,
  }, { figure: 'rectangle', ask: 'missingSide', dims: { P, l: known } }, { typedOnly: true })
}, item => {
  const v = item.visual as { labels: Record<string, string> }
  const known = parseInt(v.labels.width === '?' ? v.labels.height : v.labels.width, 10)
  return geoAnswer(item, numIn(item.prompt, /is (\d+) /) / 2 - known)
})

const YARD_THINGS = ['dog run', 'vegetable garden', 'backyard', 'storage lot', 'equipment yard', 'parking area']

/** Fencing all the way around a rectangular or square space. */
const perFence = tpl(PER, 'word', 'fence', (rng, { choices }) => {
  const u = rng.pick([FEET, FEET, YARDS, METERS])
  const thing = rng.pick(YARD_THINGS)
  if (rng.next() < 0.25) {
    const s = rng.int(8, 60)
    return geoMade(rng, choices, { skillId: PER, format: 'word', prompt: `A square ${thing} is ${s} ${u.many} on each side. How many ${u.many} of fencing go all the way around it?` },
      { figure: 'square', ask: 'perimeter', dims: { s } }, PER_CHOICES)
  }
  const { l, w } = rectSides(rng, [10, 80], [8, 60], Infinity, YARD_RATIO)
  return geoMade(rng, choices, { skillId: PER, format: 'word', prompt: `A rectangular ${thing} is ${l} ${u.many} long and ${w} ${u.many} wide. How many ${u.many} of fencing go all the way around it?` },
    { figure: 'rectangle', ask: 'perimeter', dims: { l, w } }, PER_CHOICES)
}, item => {
  const [a, b] = wholeNums(item.prompt)
  return geoAnswer(item, /on each side/.test(item.prompt) ? 4 * a : 2 * (a + b))
})

const ROOMS = ['bedroom', 'living room', 'home office', 'break room', 'waiting room', 'storage room']

/** Baseboard along every wall of a room but a doorway. */
const perBaseboard = tpl(PER, 'word', 'baseboard', (rng, { choices }) => {
  const { l, w } = rectSides(rng, [10, 24], [8, 20])
  const door = rng.pick([3, 4])
  const room = rng.pick(ROOMS)
  return geoMade(rng, choices, {
    skillId: PER, format: 'word',
    prompt: `A ${room} is ${l} feet long and ${w} feet wide. Baseboard goes along every wall except a doorway ${door} feet wide. How many feet of baseboard are needed?`,
  }, { figure: 'rectangle', ask: 'perimeter', dims: { l, w, door } }, PER_CHOICES)
}, item => {
  const [l, w, door] = wholeNums(item.prompt)
  return geoAnswer(item, 2 * (l + w) - door)
})

/** Trim around a triangular sign (typed, as the triangle picture: Ruling G10) or a rectangular window, in inches. */
const perTrim = tpl(PER, 'word', 'trim', (rng, { choices }) => {
  if (rng.next() < 0.5) {
    const { a, b, c } = triangleSides(rng, 8, 48)
    const thing = rng.pick(['shop sign', 'garden flag', 'corner shelf', 'wall plaque'])
    return geoMade(rng, choices, { skillId: PER, format: 'word', prompt: `A ${thing} is a triangle with sides of ${a}, ${b} and ${c} inches. How many inches of trim go around its edge?` },
      { figure: 'triangle', ask: 'perimeter', dims: { a, b, c } }, { typedOnly: true })
  }
  const { l, w } = rectSides(rng, [24, 72], [18, 48], 999)
  const thing = rng.pick(['window', 'mirror', 'bulletin board'])
  return geoMade(rng, choices, { skillId: PER, format: 'word', prompt: `A rectangular ${thing} is ${w} inches wide and ${l} inches tall. How many inches of trim go around it?` },
    { figure: 'rectangle', ask: 'perimeter', dims: { l, w } }, PER_CHOICES)
}, item => {
  const ns = wholeNums(item.prompt)
  return geoAnswer(item, /triangle/.test(item.prompt) ? ns[0] + ns[1] + ns[2] : 2 * (ns[0] + ns[1]))
})

/** The width of a rectangle from the fencing around it and its length. Always typed, as the missing side picture (Ruling G10). */
const perMissing = tpl(PER, 'word', 'missingSide', (rng, { choices }) => {
  const { l, w } = rectSides(rng, [10, 60], [6, 50], Infinity, YARD_RATIO)
  const P = 2 * (l + w)
  const name = pickName(rng)
  const thing = rng.pick(YARD_THINGS)
  return geoMade(rng, choices, {
    skillId: PER, format: 'word',
    prompt: `${name} put ${P} feet of fencing all the way around a rectangular ${thing}. It is ${l} feet long. How many feet wide is it?`,
  }, { figure: 'rectangle', ask: 'missingSide', dims: { P, l } }, { typedOnly: true })
}, item => {
  const [P, l] = wholeNums(item.prompt)
  return geoAnswer(item, P / 2 - l)
})

/**
 * The first line whose numbers are not the right ones: `expected` is every line's numbers (labels included) worked out
 * from the prompt.
 */
function firstWrongLine(item: Item, expected: number[][]): string {
  const lines = (item.visual as { lines: string[] }).lines
  const i = lines.findIndex((l, k) => wholeNums(l.replace(/^\d+\. /, '')).join(',') !== expected[k].join(','))
  if (i < 0) throw new Error(`${item.templateId}: no mistake`)
  return `line${i + 1}`
}

/** Spot-the-mistake settings, with realistic sizes whose area (a line-3 slip) stays within 3 digits. */
const PER_SPOT: { job: string; around: (l: number, w: number, u: Unit) => string; units: Unit[]; total: string; l: Span; w: Span }[] = [
  { job: 'fencing', around: (l, w, u) => `a rectangular yard ${l} ${u.many} long and ${w} ${u.many} wide`, units: [FEET, YARDS, METERS], total: 'Fencing needed', l: [12, 60], w: [8, 40] },
  { job: 'trim', around: (l, w, u) => `a rectangular window ${w} ${u.many} wide and ${l} ${u.many} tall`, units: [INCHES], total: 'Trim needed', l: [24, 48], w: [12, 36] },
  { job: 'edging', around: (l, w, u) => `a rectangular flower bed ${l} ${u.many} long and ${w} ${u.many} wide`, units: [FEET], total: 'Edging needed', l: [12, 40], w: [4, 20] },
]

/**
 * The distance around a rectangle in three lines: two sides that meet added, doubled, the total. Bad line 1: an addition
 * slip (ten off, or a carry dropped); 2: a doubling slip (ten off, or 2 added); 3: half the distance or the area given as
 * the total. A slip is carried on into the later lines.
 */
const perSpot: ItemTemplate = {
  id: `${PER}.spotMistake`, skillId: PER, format: 'spotMistake',
  make(rng) {
    const ctx = rng.pick(PER_SPOT)
    const u = rng.pick(ctx.units)
    const { l, w } = rectSides(rng, ctx.l, ctx.w, 999)
    const bad = rng.int(1, 3)
    const sum = l + w
    const s1 = bad === 1 ? wholeSlip(rng, [sum + 10, sum - 10, noCarry(l, w, '+')], sum) : sum
    const s2 = bad === 2 ? wholeSlip(rng, [2 * s1 + 10, 2 * s1 - 10, s1 + 2], 2 * s1) : 2 * s1
    const s3 = bad === 3 ? wholeSlip(rng, [s1, l * w], s2) : s2
    const [a, b] = ctx.job === 'trim' ? [w, l] : [l, w]
    const lines = [`1. Add two sides that meet: ${a} + ${b} = ${s1}`, `2. Double it to go all the way around: ${s1} × 2 = ${s2}`, `3. ${ctx.total}: ${s3} ${u.many}`]
    const prompt = `${pickName(rng)} worked out the ${ctx.job} to go around ${ctx.around(l, w, u)}. Which line has the mistake?`
    return workedMade(PER, prompt, lines, bad)
  },
  solve: item => {
    const [a, b] = wholeNums(item.prompt)
    return firstWrongLine(item, [[a, b, a + b], [a + b, 2, 2 * (a + b)], [2 * (a + b)]])
  },
}

// ---------- area-rect ----------

const RECT = 'area-rect'

/** Unit squares counted: cols × rows squares of 1 square unit each. */
const rectGrid = tpl(RECT, 'visual', 'grid', (rng, { choices }) => {
  const u = rng.pick(LENGTHS)
  const cols = rng.int(3, 12), rows = rng.int(2, 9)
  return geoMade(rng, choices, {
    skillId: RECT, format: 'visual', visual: { kind: 'unitGrid', cols, rows },
    prompt: `Each small square is 1 square ${u.one}. What is the area of the rectangle, in square ${u.many}?`,
  }, { figure: 'unitGrid', ask: 'area', dims: { cols, rows } })
}, item => {
  const v = item.visual as { cols: number; rows: number }
  return geoAnswer(item, v.cols * v.rows)
})

/** A labelled rectangle, or a square with one side labelled. */
const rectShape = tpl(RECT, 'visual', 'shape', (rng, { choices }) => {
  const u = rng.pick(LENGTHS)
  if (rng.next() < 0.25) {
    const s = rng.int(4, 31)
    return geoMade(rng, choices, { skillId: RECT, format: 'visual', prompt: `What is the area of this square, in square ${u.many}?`, visual: shapeVisual('square', { width: sideLabel(s, u) }) },
      { figure: 'square', ask: 'area', dims: { s } })
  }
  const { l, w } = pictureSides(rng, [6, 40], 999)
  return geoMade(rng, choices, { skillId: RECT, format: 'visual', prompt: `What is the area of this rectangle, in square ${u.many}?`, visual: shapeVisual('rectangle', { width: sideLabel(l, u), height: sideLabel(w, u) }) },
    { figure: 'rectangle', ask: 'area', dims: { l, w } })
}, item => {
  const v = item.visual as { shape: string }
  const l = labelNum(item, 'width')
  return geoAnswer(item, v.shape === 'square' ? l * l : l * labelNum(item, 'height'))
})

/** A rectangle or square given in words, with no setting. */
const rectSymbolic: ItemTemplate = {
  id: `${RECT}.symbolic`, skillId: RECT, format: 'symbolic',
  make(rng, { choices }) {
    const u = rng.pick(LENGTHS)
    if (rng.next() < 0.25) {
      const s = rng.int(4, 31)
      return geoMade(rng, choices, { skillId: RECT, format: 'symbolic', prompt: `A square has sides of ${s} ${u.many}. What is its area, in square ${u.many}?` },
        { figure: 'square', ask: 'area', dims: { s } })
    }
    const { l, w } = rectSides(rng, [6, 40], [3, 39], 999)
    return geoMade(rng, choices, { skillId: RECT, format: 'symbolic', prompt: `A rectangle is ${l} ${u.many} long and ${w} ${u.many} wide. What is its area, in square ${u.many}?` },
      { figure: 'rectangle', ask: 'area', dims: { l, w } })
  },
  solve: item => {
    const ns = wholeNums(item.prompt)
    return geoAnswer(item, /^A square/.test(item.prompt) ? ns[0] * ns[0] : ns[0] * ns[1])
  },
}

const FLOORS = ['carpet', 'vinyl flooring', 'floor tile', 'wood flooring']

/** A floor to cover, or a wall to paint, in square feet. */
const rectFloor = tpl(RECT, 'word', 'floor', (rng, { choices }) => {
  const floor = rng.next() < 0.7
  const { l, w } = floor ? rectSides(rng, [10, 30], [8, 24], 999) : rectSides(rng, [10, 30], [8, 10])
  const prompt = floor
    ? `A ${rng.pick(ROOMS)} floor is ${l} feet long and ${w} feet wide. How many square feet of ${rng.pick(FLOORS)} will cover it?`
    : `A wall in a ${rng.pick(ROOMS)} is ${l} feet wide and ${w} feet tall. How many square feet of wall need paint?`
  return geoMade(rng, choices, { skillId: RECT, format: 'word', prompt }, { figure: 'rectangle', ask: 'area', dims: { l, w } })
}, item => {
  const [l, w] = wholeNums(item.prompt)
  return geoAnswer(item, l * w)
})

/** Outdoor spaces with realistic sizes in their unit. */
const COVERS: { place: string; cover: string; units: Unit[]; l: Span; w: Span }[] = [
  { place: 'lawn', cover: 'sod', units: [FEET, YARDS, METERS], l: [12, 40], w: [8, 30] },
  { place: 'garden bed', cover: 'landscape fabric', units: [FEET], l: [6, 20], w: [3, 10] },
  { place: 'patio', cover: 'pavers', units: [FEET], l: [10, 24], w: [8, 20] },
  { place: 'storage unit floor', cover: 'rubber matting', units: [FEET], l: [8, 20], w: [5, 15] },
]

/** Covering an outdoor space, in square feet, yards or meters. */
const rectYard = tpl(RECT, 'word', 'yard', (rng, { choices }) => {
  const { place, cover, units, l: lSpan, w: wSpan } = rng.pick(COVERS)
  const u = rng.pick(units)
  const { l, w } = rectSides(rng, lSpan, wSpan, 999)
  return geoMade(rng, choices, { skillId: RECT, format: 'word', prompt: `A rectangular ${place} is ${l} ${u.many} long and ${w} ${u.many} wide. How many square ${u.many} of ${cover} will cover it?` },
    { figure: 'rectangle', ask: 'area', dims: { l, w } })
}, item => {
  const [l, w] = wholeNums(item.prompt)
  return geoAnswer(item, l * w)
})

// ---------- area-triangle ----------

const TRI = 'area-triangle'

/** A base and height with base × height even and base / height in the renderer's range mostly. */
function baseHeight(rng: Rng, b: [number, number], h: [number, number], fits: (b: number, h: number) => boolean, maxArea: number): { b: number; h: number } {
  const loose = rng.next() < 0.2
  for (;;) {
    const x = rng.int(b[0], b[1]), y = rng.int(h[0], h[1])
    if ((x * y) % 2 === 0 && x * y / 2 <= maxArea && x !== y && (loose || fits(x, y))) return { b: x, h: y }
  }
}

/**
 * A slanted side for a picture: the length the renderer draws (run along the base, and the height), rounded, when that
 * is at least 2 more than the height and not the base; otherwise the height plus 2–6 (the picture is then captioned).
 */
function slantFor(rng: Rng, b: number, h: number, run: number): number {
  const drawn = Math.round(Math.hypot(run * b, h))
  return drawn - h >= 2 && drawn !== b ? drawn : rng.int(h + 2, h + 6)
}

/** A triangle with its base, its dashed height and its right-hand slanted side labelled. */
const triVisual = tpl(TRI, 'visual', 'triangle', (rng, { choices }) => {
  const u = rng.pick(LENGTHS)
  for (;;) {
    const { b, h } = baseHeight(rng, [6, 30], [4, 24], (x, y) => x / y >= 0.9 && x / y <= 2.5, 999)
    const slant = slantFor(rng, b, h, 1 - TRIANGLE_APEX)
    if ([b, h, slant].includes((b * h) / 2) || slant === b) continue
    return geoMade(rng, choices, {
      skillId: TRI, format: 'visual', prompt: `What is the area of this triangle, in square ${u.many}?`,
      visual: shapeVisual('triangle', { base: sideLabel(b, u), height: sideLabel(h, u), slant: sideLabel(slant, u) }),
    }, { figure: 'triangle', ask: 'area', dims: { b, h, slant } })
  }
}, item => geoAnswer(item, (labelNum(item, 'base') * labelNum(item, 'height')) / 2))

/** A parallelogram with its base, its dashed height and its slanted side labelled. */
const triParallelogram = tpl(TRI, 'visual', 'parallelogram', (rng, { choices }) => {
  const u = rng.pick(LENGTHS)
  for (;;) {
    const { b, h } = baseHeight(rng, [8, 40], [5, 24], (x, y) => x / y >= 1 && x / y <= 2.5, 999)
    const slant = slantFor(rng, b, h, PARALLELOGRAM_SHIFT)
    if ([b, h, slant].includes(b * h) || slant === b) continue
    return geoMade(rng, choices, {
      skillId: TRI, format: 'visual', prompt: `What is the area of this parallelogram, in square ${u.many}?`,
      visual: shapeVisual('parallelogram', { base: sideLabel(b, u), height: sideLabel(h, u), slant: sideLabel(slant, u) }),
    }, { figure: 'parallelogram', ask: 'area', dims: { b, h, slant } })
  }
}, item => geoAnswer(item, labelNum(item, 'base') * labelNum(item, 'height')))

/** Triangular things with realistic sizes in feet. */
const SAILS: { thing: string; b: Span; h: Span }[] = [
  { thing: 'shade sail', b: [8, 20], h: [6, 16] }, { thing: 'sail on a small boat', b: [4, 12], h: [8, 24] },
  { thing: 'corner garden bed', b: [4, 12], h: [4, 12] }, { thing: 'banner for a store front', b: [3, 8], h: [2, 6] },
]

/** A triangular sail, banner or garden bed from its base and height. */
const triSail = tpl(TRI, 'word', 'sail', (rng, { choices }) => {
  const { thing, b: bSpan, h: hSpan } = rng.pick(SAILS)
  const { b, h } = baseHeight(rng, bSpan, hSpan, () => true, 999)
  return geoMade(rng, choices, { skillId: TRI, format: 'word', prompt: `A triangular ${thing} has a base of ${b} feet and a height of ${h} feet. How many square feet does it cover?` },
    { figure: 'triangle', ask: 'area', dims: { b, h } })
}, item => {
  const [b, h] = wholeNums(item.prompt)
  return geoAnswer(item, (b * h) / 2)
})

/** The triangle under a shed roof: base, height and its two equal sloped edges (the height is not a sloped edge). */
const triGable = tpl(TRI, 'word', 'gable', (rng, { choices }) => {
  for (;;) {
    // A roof is wider than it is tall: at most half the width, plus 1.
    const b = rng.int(6, 24), h = rng.int(3, Math.floor(b / 2) + 1)
    const s = Math.round(Math.hypot(b / 2, h))
    if ((b * h) % 2 !== 0 || s - h < 1 || s === b) continue
    const building = rng.pick(['shed', 'garage', 'carport', 'workshop'])
    return geoMade(rng, choices, {
      skillId: TRI, format: 'word',
      prompt: `The triangle under a ${building} roof is ${b} feet wide at the bottom and ${h} feet tall. Each sloped edge is ${s} feet long. How many square feet of siding will cover it?`,
    }, { figure: 'triangle', ask: 'area', dims: { b, h, slant: s, equal: 1 } })
  }
}, item => {
  const [b, h] = wholeNums(item.prompt)
  return geoAnswer(item, (b * h) / 2)
})

/** An angled parking space, a parallelogram: along the curb, the depth from the curb, and its slanted sides. */
const triParking = tpl(TRI, 'word', 'parking', (rng, { choices }) => {
  const b = rng.int(9, 13), h = rng.int(16, 20), s = h + rng.int(2, 5)
  return geoMade(rng, choices, {
    skillId: TRI, format: 'word',
    prompt: `An angled parking space is a parallelogram. It is ${b} feet along the curb and ${h} feet from the curb to the back line. Its slanted sides are ${s} feet long. How many square feet is the space?`,
  }, { figure: 'parallelogram', ask: 'area', dims: { b, h, slant: s } })
}, item => {
  const [b, h] = wholeNums(item.prompt)
  return geoAnswer(item, b * h)
})

const TRI_SPOT = ['shade sail', 'garden bed', 'section of a roof', 'wall panel']

/**
 * A triangle's area in three lines: base × height, halved, the area. Bad line 1: the slanted side used as the height, or
 * a times-table slip; 2: a halving slip (ten off); 3: the product given as the area (the ½ dropped). The base is even, so
 * every product halves to a whole number. A slip is carried on into the later lines.
 */
const triSpot: ItemTemplate = {
  id: `${TRI}.spotMistake`, skillId: TRI, format: 'spotMistake',
  make(rng) {
    const u = FEET
    for (;;) {
      const b = 2 * rng.int(3, 10), h = rng.int(4, 16)
      const s = Math.round(Math.hypot(0.6 * b, h))
      if (s - h < 2 || s === b) continue
      const bad = rng.int(1, 3)
      const p = bad === 1 ? wholeSlip(rng, [b * s, factSlip(b, h, '×')], b * h) : b * h
      const q = bad === 2 ? wholeSlip(rng, [p / 2 + 10, p / 2 - 10], p / 2) : p / 2
      const area = bad === 3 ? p : q
      const [x, y] = bad === 1 && p === b * s ? [b, s] : [b, h]
      const lines = [`1. Base times height: ${x} × ${y} = ${p}`, `2. Divide by 2: ${p} ÷ 2 = ${q}`, `3. Area: ${area} square ${u.many}`]
      const prompt = `${pickName(rng)} worked out the area of a triangular ${rng.pick(TRI_SPOT)}. Its base is ${b} ${u.many}, its height is ${h} ${u.many} and its slanted side is ${s} ${u.many}. Which line has the mistake?`
      return workedMade(TRI, prompt, lines, bad)
    }
  },
  solve: item => {
    const [b, h] = wholeNums(item.prompt)
    return firstWrongLine(item, [[b, h, b * h], [2, b * h, 2, (b * h) / 2], [(b * h) / 2]])
  },
}

export const POLYGON_TEMPLATES: ItemTemplate[] = [
  perVisualRect, perVisualTriangle, perVisualMissing, perFence, perBaseboard, perTrim, perMissing, perSpot,
  rectGrid, rectShape, rectSymbolic, rectFloor, rectYard,
  triVisual, triParallelogram, triSail, triGable, triParking, triSpot,
]

