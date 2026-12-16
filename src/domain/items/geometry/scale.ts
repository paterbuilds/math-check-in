import type { GeometryVisual } from '../../types'

/**
 * "Roughly to scale" (Stage 5 §8.6, Ruling G4): the ranges inside which visuals/geometry.tsx draws a shape from its
 * labelled numbers. Outside them, or when a number it needs is not readable ("?", a missing label, mixed units), the
 * renderer draws a fixed readable proportion instead, so the picture is not to scale. The renderer reads its ranges from
 * here, and every geometry template sets `notToScale` exactly when `!drawnToScale(visual)`.
 */

/** A flat shape's widest and tallest drawing, in SVG units. */
export const MAX_W = 260
export const MAX_H = 260

/** [lowest, highest] of a proportion the renderer follows. */
export type Range = readonly [number, number]

/** Each range the renderer clamps a labelled proportion to (named by what it divides). */
export const RANGE = {
  /** rectangle: width / height. */
  rectangle: [0.5, 2.5],
  /** rectangleWithHole: the yard's width / height. */
  yard: [1.1, 1.8],
  /** triangle: base / height. */
  triangle: [0.9, 2.5],
  /** rightTriangle: legB / legA. */
  rightTriangle: [0.75, 2.2],
  /** parallelogram: base / height. */
  parallelogram: [1, 2.5],
  /** trapezoid: bottom / height, and top / bottom. */
  trapezoid: [1.1, 2.6],
  trapezoidTop: [0.45, 0.8],
  /** lShape: the top arm's share of the width (a / (a + c)) and of the height (b / (b + d)). */
  lShapeAcross: [0.35, 0.6],
  lShapeDown: [0.4, 0.55],
  /** box: length / height and width / length. */
  boxLength: [0.8, 2.4],
  boxDepth: [0.35, 0.8],
  /** cylinder and cone: height / diameter. */
  cylinder: [0.6, 1.8],
  cone: [0.8, 1.3],
  /** pyramid: height / length and width / length. */
  pyramidHeight: [0.7, 1.4],
  pyramidDepth: [0.8, 1.25],
} as const satisfies Record<string, Range>

/** rectangleWithHole: the hole is at least this wide and tall, and this far in from the yard's edges (SVG units). */
export const HOLE = { minW: 120, minH: 80, inset: 60 } as const
/** houseShape: the wall's and the roof's drawn heights (SVG units), the house MAX_W wide. */
export const HOUSE = { wall: [90, 150], roof: [100, 130] } as const satisfies Record<string, Range>
/** lShape: drawn MAX_W × L_SHAPE_H; to scale when its width / height (e / f) is within LSHAPE_ASPECT. */
export const L_SHAPE_H = 230
export const LSHAPE_ASPECT: Range = [0.85, 1.4]
/**
 * A labelled side the drawing does not follow (a triangle's or a parallelogram's slanted side): to scale when the label is
 * within this share of the length drawn, worked out in the same unit from the base and height.
 */
export const SIDE_TOLERANCE = 0.15

/** How far along the base a triangle's apex sits, and a parallelogram's top is shifted (a share of the base). */
export const TRIANGLE_APEX = 0.3
export const PARALLELOGRAM_SHIFT = 0.28

export const clamp = (n: number, [lo, hi]: Range): number => Math.min(hi, Math.max(lo, n))

/** "12.5 ft" -> 12.5 ft; "$40" -> 40; "?" or text -> null. */
export function measure(text: string | undefined): { n: number; unit: string } | null {
  const m = /^\s*\$?(\d[\d,]*(?:\.\d+)?)\s*(.*?)\s*$/.exec(text ?? '')
  if (!m) return null
  const n = Number(m[1].replace(/,/g, ''))
  return n > 0 ? { n, unit: m[2] } : null
}

/** a / b when both are readable numbers in the same unit, else null. */
export function ratio(a: string | undefined, b: string | undefined, bTimes = 1): number | null {
  const x = measure(a), y = measure(b)
  return x && y && x.unit === y.unit ? x.n / (y.n * bTimes) : null
}

/** The width and height of a drawing of the given aspect (width / height) in the largest box that fits. */
export function fit(aspect: number, maxW = MAX_W, maxH = MAX_H): { w: number; h: number } {
  return aspect >= maxW / maxH ? { w: maxW, h: maxW / aspect } : { w: maxH * aspect, h: maxH }
}

type SolidLabels = Extract<GeometryVisual, { kind: 'solid' }>['labels']

/** A round solid's height over its diameter, from a radius or a diameter label. */
export function heightOverDiameter(labels: SolidLabels): number | null {
  return labels.diameter !== undefined ? ratio(labels.height, labels.diameter) : ratio(labels.height, labels.radius, 2)
}

type Shape2dLabels = Extract<GeometryVisual, { kind: 'shape2d' }>['labels']

/**
 * An L-shape's top arm as a share of the width (across) and of the height (down), from whatever its labels give: a / (a +
 * c), else a / e, else 1 − c / e (Task G5: a side the student works out from two others may be left off); likewise b with
 * d and f. null when the labels do not give it. The renderer draws these shares (clamped); drawnToScale checks them.
 */
export function lShapeArms(l: Shape2dLabels): { across: number | null; down: number | null } {
  const share = (arm: string | undefined, rest: string | undefined, whole: string | undefined): number | null => {
    const r = ratio(arm, rest)
    if (r !== null) return r / (1 + r)
    const a = ratio(arm, whole)
    if (a !== null) return a
    const b = ratio(rest, whole)
    return b === null ? null : 1 - b
  }
  return { across: share(l.a, l.c, l.e), down: share(l.b, l.d, l.f) }
}

const inRange = (x: number | null, [lo, hi]: Range): boolean => x !== null && x >= lo - 1e-9 && x <= hi + 1e-9

/** A slanted side's label against the length drawn: run along the base (in the base's unit) and the height. */
function sideFits(label: string | undefined, base: string | undefined, height: string | undefined, run: number): boolean {
  if (label === undefined) return true
  const s = measure(label), b = measure(base), h = measure(height)
  if (!s || !b || !h || s.unit !== b.unit || s.unit !== h.unit) return false
  const drawn = Math.hypot(run * b.n, h.n)
  return Math.abs(s.n - drawn) <= SIDE_TOLERANCE * drawn
}

/**
 * A labelled length the drawing does not follow (a cone's or a pyramid's slant height, a trapezoid's leg; Task G7, the
 * Ruling G11 follow-up): to scale when the label is within SIDE_TOLERANCE of the true length, worked out from the labels
 * the drawing does follow (all readable, in one unit) by `length`. A missing label always fits.
 */
function lengthFits(label: string | undefined, from: (string | undefined)[], length: (ns: number[]) => number): boolean {
  if (label === undefined) return true
  const s = measure(label)
  const ms = from.map(measure)
  if (!s || ms.some(m => !m || m.unit !== s.unit)) return false
  const want = length(ms.map(m => m!.n))
  return want > 0 && Math.abs(s.n - want) <= SIDE_TOLERANCE * want
}

/**
 * A right triangle's legB / legA (the proportion the renderer draws), from its two legs, or (Task G8, a leg left "?" for
 * the student) from the hypotenuse and the leg given, the other leg √(hyp² − leg²). null when the labels do not give it
 * (unreadable, mixed units, or a hypotenuse no longer than the leg).
 */
export function rightTriangleAspect(l: Shape2dLabels): number | null {
  const r = ratio(l.legB, l.legA)
  if (r !== null) return r
  const c = measure(l.hyp)
  const other = (leg: string | undefined): number | null => {
    const m = measure(leg)
    return c && m && m.unit === c.unit && c.n > m.n ? Math.sqrt(c.n * c.n - m.n * m.n) / m.n : null
  }
  const fromA = other(l.legA)
  if (fromA !== null) return fromA
  const fromB = other(l.legB)
  return fromB === null ? null : 1 / fromB
}

/** How far along (bottom − top) a trapezoid's top-left corner sits: its left leg runs this share across, the right leg the rest. */
export const TRAPEZOID_LEFT = 0.4

/**
 * True when the renderer draws this picture from its own numbers, inside its readable ranges: the picture is roughly to
 * scale. Circles, spheres and unit grids always are. A template sets `notToScale` exactly when this is false.
 */
export function drawnToScale(v: GeometryVisual): boolean {
  switch (v.kind) {
    case 'circle':
    case 'unitGrid':
      return true
    case 'shape2d': {
      const l = v.labels
      switch (v.shape) {
        case 'square':
          return measure(l.width) === null || measure(l.height) === null || ratio(l.width, l.height) === 1
        case 'rectangle':
          return inRange(ratio(l.width, l.height), RANGE.rectangle)
        case 'rectangleWithHole': {
          const aspect = ratio(l.width, l.height)
          if (!inRange(aspect, RANGE.yard)) return false
          const { w, h } = fit(aspect!)
          const hw = ratio(l.a, l.width), hh = ratio(l.b, l.height)
          return inRange(hw === null ? null : hw * w, [HOLE.minW, w - HOLE.inset]) && inRange(hh === null ? null : hh * h, [HOLE.minH, h - HOLE.inset])
        }
        case 'triangle':
          return inRange(ratio(l.base, l.height), RANGE.triangle) &&
            sideFits(l.side, l.base, l.height, TRIANGLE_APEX) && sideFits(l.slant, l.base, l.height, 1 - TRIANGLE_APEX)
        case 'rightTriangle':
          // A labelled hypotenuse with both legs given must match them (Task G8); with a leg left "?" it gives that leg.
          return inRange(rightTriangleAspect(l), RANGE.rightTriangle) &&
            (ratio(l.legB, l.legA) === null || lengthFits(l.hyp, [l.legA, l.legB], ([a, b]) => Math.hypot(a, b)) || measure(l.hyp) === null)
        case 'parallelogram':
          return inRange(ratio(l.base, l.height), RANGE.parallelogram) && sideFits(l.slant, l.base, l.height, PARALLELOGRAM_SHIFT)
        case 'trapezoid':
          return inRange(ratio(l.bottom, l.height), RANGE.trapezoid) && inRange(ratio(l.top, l.bottom), RANGE.trapezoidTop) &&
            lengthFits(l.side, [l.top, l.bottom, l.height], ([t, b, h]) => Math.hypot(TRAPEZOID_LEFT * (b - t), h)) &&
            lengthFits(l.slant, [l.top, l.bottom, l.height], ([t, b, h]) => Math.hypot((1 - TRAPEZOID_LEFT) * (b - t), h))
        case 'houseShape': {
          const r = ratio(l.width, l.height)
          if (r === null) return false
          const wallH = MAX_W / r
          return inRange(wallH, HOUSE.wall) && inRange((ratio(l.slant, l.height) ?? -1) * wallH, HOUSE.roof)
        }
        case 'lShape': {
          const { across, down } = lShapeArms(l)
          return inRange(across, RANGE.lShapeAcross) && inRange(down, RANGE.lShapeDown) && inRange(ratio(l.e, l.f), LSHAPE_ASPECT)
        }
      }
      return false
    }
    case 'solid': {
      const l = v.labels
      switch (v.solid) {
        case 'box':
          return inRange(ratio(l.length, l.height), RANGE.boxLength) && inRange(ratio(l.width, l.length), RANGE.boxDepth)
        case 'cylinder':
          return inRange(heightOverDiameter(l), RANGE.cylinder)
        case 'cone':
          return inRange(heightOverDiameter(l), RANGE.cone) && (l.diameter !== undefined
            ? lengthFits(l.slant, [l.diameter, l.height], ([d, h]) => Math.hypot(d / 2, h))
            : lengthFits(l.slant, [l.radius, l.height], ([r, h]) => Math.hypot(r, h)))
        case 'pyramid':
          return inRange(ratio(l.height, l.length), RANGE.pyramidHeight) && inRange(ratio(l.width, l.length), RANGE.pyramidDepth) &&
            lengthFits(l.slant, [l.length, l.height], ([s, h]) => Math.hypot(s / 2, h))
        case 'sphere':
          return true
      }
    }
  }
}
