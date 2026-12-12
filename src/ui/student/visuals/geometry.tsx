import type { JSX } from 'preact'
import type { GeometryVisual, Shape2d, Shape2dLabel } from '../../../domain/types'
import './geometry.css'

/**
 * Geometry pictures (Stage 5 §8.6): flat shapes, circles, solids in oblique view and unit squares or cubes.
 *
 * - Every drawing is 480 units wide (24rem in geometry.css, so 1 unit = 1 px at normal text size and labels grow with the
 *   text size) and at most 420 units tall, leaving room for the "Not drawn to scale" caption within ~450 px (Stage 4 Task 7).
 * - Everything draws in currentColor, so high contrast needs nothing of its own. Text is never drawn over shading.
 * - Each labelled measure is a `<line data-side={key}>` and its label a `<text data-label={key}>` just outside it (or beside
 *   it, for a dashed height), so tests can check that each label sits at its own side.
 * - Heights are dashed with a right-angle mark at the foot, drawn when the height is labelled. Hidden solid edges are dashed.
 * - Shapes follow their labelled numbers roughly ("roughly to scale", §8.6) when the numbers it needs are readable and in
 *   the same unit, held to a readable range; otherwise a fixed readable proportion. A template sets `notToScale` when its
 *   numbers fall outside that range or the drawing would mislead; the caption is then shown.
 * - The aria-label says what the picture is, never a number or a label (ruling 2-R19).
 */

const SHAPE: Record<Shape2d, string> = {
  rectangle: 'Rectangle',
  square: 'Square',
  triangle: 'Triangle',
  rightTriangle: 'Right triangle',
  parallelogram: 'Parallelogram',
  trapezoid: 'Trapezoid',
  lShape: 'L-shaped figure',
  houseShape: 'Rectangle with a triangle on top',
  rectangleWithHole: 'Rectangle with a smaller rectangle cut out',
}

type SolidKind = Extract<GeometryVisual, { kind: 'solid' }>['solid']
type SolidLabels = Extract<GeometryVisual, { kind: 'solid' }>['labels']

const SOLID: Record<SolidKind, string> = {
  box: 'Box',
  cylinder: 'Cylinder',
  cone: 'Cone',
  pyramid: 'Pyramid',
  sphere: 'Sphere',
}

/** What each geometry picture is, for its aria-label: never a number or a measurement. */
function label(v: GeometryVisual): string {
  const base = ((): string => {
    switch (v.kind) {
      case 'shape2d':
        return `${SHAPE[v.shape]} with labelled sides`
      case 'circle':
        return `${v.part ? 'Part of a circle' : 'Circle'} with its ${v.show} labelled`
      case 'solid':
        return `${SOLID[v.solid]} with labelled sizes`
      case 'unitGrid':
        return v.layers ? 'Stack of unit cubes' : 'Grid of unit squares'
    }
  })()
  return 'notToScale' in v && v.notToScale ? `${base}, not drawn to scale` : base
}

export function renderGeometryVisual(v: GeometryVisual): JSX.Element {
  const notToScale = 'notToScale' in v && v.notToScale
  return (
    <figure class={`visual geometry-visual ${v.kind}`} role="img" aria-label={label(v)}>
      {draw(v)}
      {notToScale && <figcaption class="geo-caption">Not drawn to scale</figcaption>}
    </figure>
  )
}

function draw(v: GeometryVisual): JSX.Element {
  switch (v.kind) {
    case 'shape2d':
      return <Shape shape={v.shape} labels={v.labels} />
    case 'circle':
      return <Circle show={v.show} text={v.label} part={v.part} />
    case 'solid':
      return <Solid solid={v.solid} labels={v.labels} />
    case 'unitGrid':
      return v.layers ? <UnitCubes cols={v.cols} rows={v.rows} layers={v.layers} /> : <UnitSquares cols={v.cols} rows={v.rows} />
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Drawing helpers

type P = [number, number]
const W = 480
const FONT = 22
const GAP = 10
const MAX_W = 260 // a flat shape's widest; leaves ~110 units each side for labels
const MAX_H = 260
const TOP = 40 // room above for a label
const r2 = (n: number): number => Math.round(n * 100) / 100
const clamp = (n: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, n))
const svgBox = (h: number) => `0 0 ${W} ${r2(h)}`

/** "12.5 ft" -> 12.5 ft; "$40" -> 40; "?" or text -> null. */
function measure(text: string | undefined): { n: number; unit: string } | null {
  const m = /^\s*\$?(\d[\d,]*(?:\.\d+)?)\s*(.*?)\s*$/.exec(text ?? '')
  if (!m) return null
  const n = Number(m[1].replace(/,/g, ''))
  return n > 0 ? { n, unit: m[2] } : null
}

/** a / b when both are readable numbers in the same unit, else null. */
function ratio(a: string | undefined, b: string | undefined, bTimes = 1): number | null {
  const x = measure(a), y = measure(b)
  return x && y && x.unit === y.unit ? x.n / (y.n * bTimes) : null
}

/** The width and height of a drawing of the given aspect (width / height) in the largest box that fits. */
function fit(aspect: number, maxW = MAX_W, maxH = MAX_H): { w: number; h: number } {
  return aspect >= maxW / maxH ? { w: maxW, h: maxW / aspect } : { w: maxH * aspect, h: maxH }
}

const stroke = { stroke: 'currentColor', fill: 'none', 'stroke-linecap': 'round' } as const
const DASH = '8 6'

function line(a: P, b: P, attrs: Record<string, string | number | boolean> = {}): JSX.Element {
  return <line x1={r2(a[0])} y1={r2(a[1])} x2={r2(b[0])} y2={r2(b[1])} {...stroke} stroke-width={3} {...attrs} />
}

/** A visible edge, labelled with `key` when it is a measured side. */
const edge = (a: P, b: P, key?: string) => line(a, b, key ? { 'data-edge': true, 'data-side': key } : { 'data-edge': true })

/** A dashed measure (a height drawn inside a shape), with `key` as its side. */
const dashedMeasure = (a: P, b: P, key: string) => line(a, b, { 'data-side': key, 'stroke-dasharray': DASH, 'stroke-width': 2.5 })

/** A hidden edge of a solid. */
const hidden = (a: P, b: P) => line(a, b, { 'data-hidden': true, 'stroke-dasharray': DASH, 'stroke-width': 2 })

/** A small square in the corner at `c` between the unit directions u and v. */
function rightAngle(c: P, u: P, v: P, s = 14): JSX.Element {
  const p1: P = [c[0] + u[0] * s, c[1] + u[1] * s]
  const p2: P = [p1[0] + v[0] * s, p1[1] + v[1] * s]
  const p3: P = [c[0] + v[0] * s, c[1] + v[1] * s]
  return (
    <path data-right-angle data-x={r2(c[0])} data-y={r2(c[1])} d={`M ${r2(p1[0])} ${r2(p1[1])} L ${r2(p2[0])} ${r2(p2[1])} L ${r2(p3[0])} ${r2(p3[1])}`}
      {...stroke} stroke-width={2} />
  )
}

function text(key: string, s: string, x: number, y: number, anchor: 'start' | 'middle' | 'end'): JSX.Element {
  return <text data-label={key} x={r2(x)} y={r2(y)} text-anchor={anchor} font-size={FONT} fill="currentColor">{s}</text>
}

/**
 * A label just off the segment a–b at fraction t, on the side the unit normal n points to: anchored so the text runs away
 * from the line, and raised or lowered so it sits beside, above or below it.
 */
function labelOff(key: string, s: string, a: P, b: P, n: P, t = 0.5, gap = GAP): JSX.Element {
  const x = a[0] + (b[0] - a[0]) * t + n[0] * gap
  const y = a[1] + (b[1] - a[1]) * t + n[1] * gap
  const anchor = n[0] > 0.35 ? 'start' : n[0] < -0.35 ? 'end' : 'middle'
  const shift = FONT * (0.35 + (n[1] >= 0 ? 0.4 : 0.35) * n[1])
  return text(key, s, x, y + shift, anchor)
}

/** The outward normal of edge a→b on a shape whose corners go clockwise on screen. */
function outward(a: P, b: P): P {
  const dx = b[0] - a[0], dy = b[1] - a[1]
  const len = Math.hypot(dx, dy)
  return [dy / len, -dx / len]
}

const UP: P = [0, -1]
const RIGHT: P = [1, 0]

/**
 * A closed outline from clockwise corners: edge i runs from corner i to corner i + 1 and is labelled with keys[i] when given.
 * Returns the edges and the labels of those keys that have text.
 */
function outline(corners: P[], keys: (string | undefined)[], labels: Record<string, string | undefined>): JSX.Element[] {
  const out: JSX.Element[] = []
  corners.forEach((a, i) => {
    const b = corners[(i + 1) % corners.length]
    out.push(edge(a, b, keys[i]))
    const k = keys[i]
    if (k && labels[k] !== undefined) out.push(labelOff(k, labels[k]!, a, b, outward(a, b)))
  })
  return out
}

/** A dashed height from `top` straight down to `foot`, with its right-angle mark and its label beside it, low down. */
function heightDown(top: P, foot: P, key: string, s: string, labelUp = 0.25): JSX.Element[] {
  const y = foot[1] - (foot[1] - top[1]) * labelUp
  return [dashedMeasure(top, foot, key), rightAngle(foot, UP, RIGHT), text(key, s, foot[0] + 8, y + FONT * 0.35, 'start')]
}

// ---------------------------------------------------------------------------------------------------------------------
// Flat shapes

function Shape({ shape, labels }: { shape: Shape2d; labels: Partial<Record<Shape2dLabel, string>> }) {
  const { height, parts } = shapeParts(shape, labels)
  return <svg viewBox={svgBox(height)} aria-hidden="true">{parts}</svg>
}

function shapeParts(shape: Shape2d, labels: Partial<Record<Shape2dLabel, string>>): { height: number; parts: JSX.Element[] } {
  const L = (w: number) => (W - w) / 2
  const T = TOP
  const bottomRoom = 40
  switch (shape) {
    case 'rectangle':
    case 'square': {
      const aspect = shape === 'square' ? 1 : clamp(ratio(labels.width, labels.height) ?? 1.6, 0.5, 2.5)
      const { w, h } = fit(aspect)
      const l = L(w), B = T + h
      return {
        height: B + bottomRoom,
        parts: outline([[l, T], [l + w, T], [l + w, B], [l, B]], [undefined, 'height', 'width', undefined], labels),
      }
    }
    case 'rectangleWithHole': {
      const { w, h } = fit(clamp(ratio(labels.width, labels.height) ?? 1.5, 1.1, 1.8))
      const l = L(w), B = T + h
      // The hole: big enough for its two labels, at least 30 units in from the outer edges.
      const hw = clamp((ratio(labels.a, labels.width) ?? 0.45) * w, 120, w - 60)
      const hh = clamp((ratio(labels.b, labels.height) ?? 0.45) * h, 80, h - 60)
      const hl = l + (w - hw) / 2, ht = T + (h - hh) / 2
      const hr = hl + hw, hb = ht + hh
      const shade = `M ${r2(l)} ${r2(T)} H ${r2(l + w)} V ${r2(B)} H ${r2(l)} Z M ${r2(hl)} ${r2(ht)} H ${r2(hr)} V ${r2(hb)} H ${r2(hl)} Z`
      const parts = [
        <path data-shade d={shade} fill="currentColor" fill-opacity={0.12} fill-rule="evenodd" stroke="none" />,
        ...outline([[l, T], [l + w, T], [l + w, B], [l, B]], [undefined, 'height', 'width', undefined], labels),
        // The hole's edges; its labels go inside the (unshaded) hole, so they never sit on shading.
        edge([hl, ht], [hr, ht], 'a'), edge([hr, ht], [hr, hb]), edge([hr, hb], [hl, hb]), edge([hl, hb], [hl, ht], 'b'),
      ]
      if (labels.a !== undefined) parts.push(labelOff('a', labels.a, [hl, ht], [hr, ht], [0, 1]))
      if (labels.b !== undefined) parts.push(labelOff('b', labels.b, [hl, hb], [hl, ht], [1, 0]))
      return { height: B + bottomRoom, parts }
    }
    case 'triangle': {
      const { w, h } = fit(clamp(ratio(labels.base, labels.height) ?? 1.4, 0.9, 2.5))
      const l = L(w), B = T + h
      const apex: P = [l + 0.3 * w, T]
      const parts = outline([apex, [l + w, B], [l, B]], ['slant', 'base', 'side'], labels)
      if (labels.height !== undefined) parts.push(...heightDown(apex, [apex[0], B], 'height', labels.height))
      return { height: B + bottomRoom, parts }
    }
    case 'rightTriangle': {
      const { w, h } = fit(clamp(ratio(labels.legB, labels.legA) ?? 1.33, 0.75, 2.2))
      const l = L(w), B = T + h
      const parts = outline([[l, T], [l + w, B], [l, B]], ['hyp', 'legB', 'legA'], labels)
      parts.push(rightAngle([l, B], UP, RIGHT, 18))
      return { height: B + bottomRoom, parts }
    }
    case 'parallelogram': {
      // The base is `bw` long; the top is shifted right by `off`, so the slanted sides lean right.
      const aspect = clamp(ratio(labels.base, labels.height) ?? 1.8, 1, 2.5)
      const { w, h } = fit(aspect * 1.28)
      const bw = w / 1.28, off = w - bw
      const l = L(w), B = T + h
      const tl: P = [l + off, T]
      const parts = outline([tl, [l + w, T], [l + bw, B], [l, B]], [undefined, 'slant', 'base', undefined], labels)
      if (labels.height !== undefined) parts.push(...heightDown(tl, [tl[0], B], 'height', labels.height))
      return { height: B + bottomRoom, parts }
    }
    case 'trapezoid': {
      const { w, h } = fit(clamp(ratio(labels.bottom, labels.height) ?? 1.7, 1.1, 2.6))
      const tw = clamp(ratio(labels.top, labels.bottom) ?? 0.6, 0.45, 0.8) * w
      const o1 = (w - tw) * 0.4
      const l = L(w), B = T + h
      const tl: P = [l + o1, T]
      const parts = outline([tl, [l + o1 + tw, T], [l + w, B], [l, B]], ['top', 'slant', 'bottom', 'side'], labels)
      // The height drops from a point along the top, so it stays clear of the left leg however steep that is.
      const hx = tl[0] + 0.2 * tw
      if (labels.height !== undefined) parts.push(...heightDown([hx, T], [hx, B], 'height', labels.height))
      return { height: B + bottomRoom, parts }
    }
    case 'houseShape': {
      // A wall rectangle under a roof triangle; the roof is at least 100 units tall so its height label fits inside it.
      const w = MAX_W
      const wallH = clamp(w / (ratio(labels.width, labels.height) ?? 1.6), 90, 150)
      const roofH = clamp((ratio(labels.slant, labels.height) ?? 0.6) * wallH, 100, 130)
      const l = L(w), eave = T + roofH, B = eave + wallH
      const apex: P = [l + w / 2, T]
      const parts = outline([apex, [l + w, eave], [l + w, B], [l, B], [l, eave]], [undefined, 'height', 'width', undefined, undefined], labels)
      parts.push(line([l, eave], [l + w, eave], { 'stroke-width': 2 }))
      if (labels.slant !== undefined) {
        parts.push(dashedMeasure(apex, [apex[0], eave], 'slant'), text('slant', labels.slant, apex[0] + 8, eave - 8, 'start'))
      }
      return { height: B + bottomRoom, parts }
    }
    case 'lShape': {
      // a…f clockwise from the top edge: a top, b down the arm's right side, c along the step, d down the right side,
      // e the bottom, f up the left side.
      const w = MAX_W, h = 230
      const across = measure(labels.c) ? ratio(labels.a, labels.c) : null
      const aFrac = clamp(across !== null ? across / (1 + across) : ratio(labels.a, labels.e) ?? 0.45, 0.35, 0.6)
      const down = measure(labels.d) ? ratio(labels.b, labels.d) : null
      const bFrac = clamp(down !== null ? down / (1 + down) : ratio(labels.b, labels.f) ?? 0.45, 0.4, 0.55)
      const l = L(w), B = T + h, R = l + w
      const w1 = aFrac * w, h1 = bFrac * h
      return {
        height: B + bottomRoom,
        parts: outline([[l, T], [l + w1, T], [l + w1, T + h1], [R, T + h1], [R, B], [l, B]], ['a', 'b', 'c', 'd', 'e', 'f'], labels),
      }
    }
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Circles

function Circle({ show, text: s, part }: { show: 'radius' | 'diameter'; text: string; part?: 'half' | 'quarter' }) {
  const r = 150
  const parts: JSX.Element[] = []
  let height: number
  let cx = W / 2
  const cy = 30 + r
  const dot = (x: number) => <circle data-center cx={r2(x)} cy={cy} r={4} fill="currentColor" />
  if (!part) {
    height = cy + r + 30
    parts.push(<circle data-outline cx={cx} cy={cy} r={r} {...stroke} stroke-width={3} />, dot(cx))
    const a: P = show === 'radius' ? [cx, cy] : [cx - r, cy]
    const b: P = [cx + r, cy]
    parts.push(line(a, b, { 'data-side': show, 'stroke-width': 3 }), labelOff(show, s, a, b, UP))
  } else if (part === 'half') {
    height = cy + 50
    const d = `M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy} Z`
    parts.push(<path data-outline data-part="half" d={d} {...stroke} stroke-width={3} stroke-linejoin="round" />, dot(cx))
    if (show === 'diameter') {
      const a: P = [cx - r, cy], b: P = [cx + r, cy]
      parts.push(line(a, b, { 'data-side': show }), labelOff(show, s, a, b, [0, 1]))
    } else {
      // A radius up into the half circle, labelled on its upper-left side, inside the arc.
      const t = (50 * Math.PI) / 180
      const a: P = [cx, cy], b: P = [cx + r * Math.cos(t), cy - r * Math.sin(t)]
      parts.push(line(a, b, { 'data-side': show }), labelOff(show, s, a, b, [-Math.sin(t), -Math.cos(t)]))
    }
  } else {
    height = cy + 50
    // The corner sits left of centre; with a diameter it sits at the centre, so the whole diameter fits.
    if (show === 'radius') cx = W / 2 - r / 2
    const d = `M ${cx} ${cy} L ${cx} ${cy - r} A ${r} ${r} 0 0 1 ${cx + r} ${cy} Z`
    parts.push(<path data-outline data-part="quarter" d={d} {...stroke} stroke-width={3} stroke-linejoin="round" />, dot(cx))
    if (show === 'radius') {
      const a: P = [cx, cy], b: P = [cx + r, cy]
      parts.push(line(a, b, { 'data-side': show }), labelOff(show, s, a, b, [0, 1]))
    } else {
      // The whole circle's diameter: the quarter's bottom edge carried on, dashed, through the centre.
      const a: P = [cx - r, cy], b: P = [cx + r, cy]
      parts.push(line(a, b, { 'data-side': show, 'stroke-dasharray': DASH, 'stroke-width': 2.5 }), labelOff(show, s, a, b, [0, 1]))
    }
  }
  return <svg viewBox={svgBox(height)} aria-hidden="true">{parts}</svg>
}

// ---------------------------------------------------------------------------------------------------------------------
// Solids, in oblique view: the back of a box or base goes up and to the right; hidden edges dashed.

const SOLID_MAX_H = 300

function Solid({ solid, labels }: { solid: SolidKind; labels: SolidLabels }) {
  const { height, parts } = solidParts(solid, labels)
  return <svg viewBox={svgBox(height)} aria-hidden="true">{parts}</svg>
}

/** A round solid's height over its diameter, from a radius or a diameter label. */
function heightOverDiameter(labels: SolidLabels): number | null {
  return labels.diameter !== undefined ? ratio(labels.height, labels.diameter) : ratio(labels.height, labels.radius, 2)
}

/**
 * The radius or diameter line of a round face centred at (cx, cy) with half-height ry, labelled above or below it: just
 * outside the face (ry beyond the line), so the label never crosses the face's outline.
 */
function roundMeasure(labels: SolidLabels, cx: number, cy: number, rx: number, ry: number, below: boolean): JSX.Element[] {
  const n: P = below ? [0, 1] : UP
  const out: JSX.Element[] = [<circle data-center cx={r2(cx)} cy={r2(cy)} r={4} fill="currentColor" />]
  if (labels.diameter !== undefined) {
    const a: P = [cx - rx, cy], b: P = [cx + rx, cy]
    // Below a cone's base the middle is the foot of the height, so the label moves along to the right.
    out.push(line(a, b, { 'data-side': 'diameter', 'stroke-width': 2.5 }), labelOff('diameter', labels.diameter, a, b, n, below ? 0.72 : 0.5, GAP + ry))
  } else if (labels.radius !== undefined) {
    const a: P = [cx, cy], b: P = [cx + rx, cy]
    out.push(line(a, b, { 'data-side': 'radius', 'stroke-width': 2.5 }), labelOff('radius', labels.radius, a, b, n, 0.5, GAP + ry))
  }
  return out
}

/** The front half of an ellipse (solid) and its back half (dashed, hidden). */
function ellipseHalves(cx: number, cy: number, rx: number, ry: number): JSX.Element[] {
  const l = `${r2(cx - rx)} ${r2(cy)}`, r = `${r2(cx + rx)} ${r2(cy)}`
  return [
    <path data-edge d={`M ${l} A ${r2(rx)} ${r2(ry)} 0 0 0 ${r}`} {...stroke} stroke-width={3} />,
    <path data-hidden d={`M ${l} A ${r2(rx)} ${r2(ry)} 0 0 1 ${r}`} {...stroke} stroke-width={2} stroke-dasharray={DASH} />,
  ]
}

function solidParts(solid: SolidKind, labels: SolidLabels): { height: number; parts: JSX.Element[] } {
  const T = TOP
  const label = (key: keyof SolidLabels, a: P, b: P, n: P): JSX.Element[] =>
    labels[key] !== undefined ? [labelOff(key, labels[key]!, a, b, n)] : []
  switch (solid) {
    case 'box': {
      const lh = clamp(ratio(labels.length, labels.height) ?? 1.6, 0.8, 2.4)
      const dl = clamp(ratio(labels.width, labels.length) ?? 0.5, 0.35, 0.8)
      const k = 0.45 * dl // the back offset, as a share of the front's width, both across and up
      const fw = Math.min(MAX_W / (1 + k), SOLID_MAX_H / (1 / lh + k))
      const fh = fw / lh, d = k * fw
      const l = (W - fw - d) / 2
      const ftl: P = [l, T + d], ftr: P = [l + fw, T + d], fbr: P = [l + fw, T + d + fh], fbl: P = [l, T + d + fh]
      const back = (p: P): P => [p[0] + d, p[1] - d]
      const [btl, btr, bbr, bbl] = [back(ftl), back(ftr), back(fbr), back(fbl)]
      const n = (a: P, b: P) => outward(a, b)
      return {
        height: fbl[1] + 45,
        parts: [
          edge(ftl, ftr), edge(ftr, fbr), edge(fbr, fbl, 'length'), edge(fbl, ftl, 'height'),
          edge(ftl, btl), edge(btl, btr), edge(btr, ftr), edge(btr, bbr), edge(fbr, bbr, 'width'),
          hidden(bbl, btl), hidden(bbl, bbr), hidden(bbl, fbl),
          ...label('length', fbr, fbl, n(fbr, fbl)),
          ...label('height', fbl, ftl, n(fbl, ftl)),
          ...label('width', bbr, fbr, n(bbr, fbr)),
        ],
      }
    }
    case 'cylinder': {
      const hd = clamp(heightOverDiameter(labels) ?? 1.1, 0.6, 1.8)
      const rx = Math.min(110, SOLID_MAX_H / (2 * hd + 0.6))
      const ry = 0.3 * rx, hgt = 2 * rx * hd
      const cx = W / 2, top = T + ry, bot = top + hgt
      const right: [P, P] = [[cx + rx, top], [cx + rx, bot]]
      return {
        height: bot + ry + 45,
        parts: [
          <ellipse data-edge cx={cx} cy={r2(top)} rx={r2(rx)} ry={r2(ry)} {...stroke} stroke-width={3} />,
          ...ellipseHalves(cx, bot, rx, ry),
          edge([cx - rx, top], [cx - rx, bot]), edge(right[0], right[1], 'height'),
          ...label('height', right[0], right[1], RIGHT),
          ...roundMeasure(labels, cx, top, rx, ry, false),
        ],
      }
    }
    case 'cone': {
      const hd = clamp(heightOverDiameter(labels) ?? 1, 0.8, 1.3)
      const rx = Math.min(135, SOLID_MAX_H / (2 * hd + 0.3))
      const ry = 0.3 * rx, hgt = 2 * rx * hd
      const cx = W / 2, apex: P = [cx, T], base = T + hgt
      const rightFoot: P = [cx + rx, base]
      const parts = [
        ...ellipseHalves(cx, base, rx, ry),
        edge([cx - rx, base], apex), edge(apex, rightFoot, 'slant'),
        ...label('slant', apex, rightFoot, outward(apex, rightFoot)),
        // The radius is labelled below the base, leaving room above it for the height's label.
        ...roundMeasure(labels, cx, base, rx, ry, true),
      ]
      if (labels.height !== undefined) {
        parts.push(dashedMeasure(apex, [cx, base], 'height'), rightAngle([cx, base], UP, RIGHT), text('height', labels.height, cx + 8, base - ry - 8, 'start'))
      }
      return { height: base + ry + 45, parts }
    }
    case 'pyramid': {
      const hs = clamp(ratio(labels.height, labels.length) ?? 1, 0.7, 1.4)
      const dl = clamp(ratio(labels.width, labels.length) ?? 1, 0.8, 1.25)
      const k = 0.3 * dl
      const s = Math.min(MAX_W / (1 + k), SOLID_MAX_H / (hs + k / 2))
      const d = k * s, hgt = hs * s
      const l = (W - s - d) / 2, B = T + hgt + d / 2
      const fl: P = [l, B], fr: P = [l + s, B], br: P = [l + s + d, B - d], bl: P = [l + d, B - d]
      const centre: P = [l + (s + d) / 2, B - d / 2]
      const apex: P = [centre[0], centre[1] - hgt]
      const frontMid: P = [l + s / 2, B]
      const parts = [
        edge(fl, fr, 'length'), edge(fr, br, 'width'), edge(fl, apex), edge(fr, apex), edge(br, apex),
        hidden(bl, fl), hidden(bl, br), hidden(bl, apex),
        // Off the middle of the front edge, where the slant height ends.
        ...(labels.length !== undefined ? [labelOff('length', labels.length, fr, fl, outward(fr, fl), 0.3)] : []),
        ...label('width', br, fr, outward(br, fr)),
      ]
      if (labels.height !== undefined) {
        parts.push(dashedMeasure(apex, centre, 'height'), rightAngle(centre, UP, RIGHT), text('height', labels.height, centre[0] + 8, Math.min(centre[1] - 24, B - d - 8), 'start'))
      }
      if (labels.slant !== undefined) {
        // The slant height: from the top down the front face to the middle of the front edge.
        parts.push(line(apex, frontMid, { 'data-side': 'slant', 'stroke-width': 2 }), labelOff('slant', labels.slant, frontMid, apex, outward(frontMid, apex), 0.4))
      }
      return { height: B + 45, parts }
    }
    case 'sphere': {
      const r = 140, cx = W / 2, cy = T + r
      return {
        height: cy + r + 30,
        parts: [
          <circle data-edge cx={cx} cy={cy} r={r} {...stroke} stroke-width={3} />,
          ...ellipseHalves(cx, cy, r, 0.28 * r),
          ...roundMeasure(labels, cx, cy, r, 0, false),
        ],
      }
    }
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Unit squares and unit cubes: no numbers or labels; the aria-label never gives the count.

/** Tiles are lightly tinted, so their edges stay clear in both contrast modes (as Stage 4's tile square). */
const TILE_OPACITY = 0.12

function UnitSquares({ cols, rows }: { cols: number; rows: number }) {
  const t = Math.min(48, 440 / cols, 380 / rows)
  const l = (W - cols * t) / 2, top = 20
  return (
    <svg viewBox={svgBox(rows * t + 2 * top)} aria-hidden="true">
      {Array.from({ length: cols * rows }, (_, i) => (
        <rect data-tile={i} data-unit={r2(t)} x={r2(l + (i % cols) * t)} y={r2(top + Math.floor(i / cols) * t)} width={r2(t)} height={r2(t)}
          fill="currentColor" fill-opacity={TILE_OPACITY} stroke="currentColor" stroke-width={2.5} />
      ))}
    </svg>
  )
}

/**
 * A cols (across) × rows (going back) × layers (up) box of unit cubes, as Stage 4's cube of blocks: the front, top and right
 * faces, each split into unit squares and shaded differently.
 */
function UnitCubes({ cols, rows, layers }: { cols: number; rows: number; layers: number }) {
  const back = 0.354 // how far one unit going back reaches, across and up
  const u = Math.min(56, 440 / (cols + back * rows), 380 / (layers + back * rows))
  const k = back * u
  const x0 = (W - cols * u - rows * k) / 2
  const yF = 20 + rows * k // the front face's top edge
  const cells: JSX.Element[] = []
  const cell = (key: string, face: string, opacity: number, corners: P[]) => (
    <polygon data-tile={key} data-face={face} data-unit={r2(u)} points={corners.map(([x, y]) => `${r2(x)},${r2(y)}`).join(' ')}
      fill="currentColor" fill-opacity={opacity} stroke="currentColor" stroke-width={2.5} stroke-linejoin="round" />
  )
  for (let l = 0; l < layers; l++) for (let c = 0; c < cols; c++) {
    const x = x0 + c * u, y = yF + l * u
    cells.push(cell(`f${l}-${c}`, 'front', 0.2, [[x, y], [x + u, y], [x + u, y + u], [x, y + u]]))
  }
  for (let d = 0; d < rows; d++) for (let c = 0; c < cols; c++) {
    const x = x0 + c * u + d * k, y = yF - d * k
    cells.push(cell(`t${d}-${c}`, 'top', 0.06, [[x, y], [x + u, y], [x + u + k, y - k], [x + k, y - k]]))
  }
  for (let d = 0; d < rows; d++) for (let l = 0; l < layers; l++) {
    const x = x0 + cols * u + d * k, y = yF + l * u - d * k
    cells.push(cell(`r${d}-${l}`, 'right', 0.38, [[x, y], [x + k, y - k], [x + k, y + u - k], [x, y + u]]))
  }
  return <svg viewBox={svgBox(yF + layers * u + 20)} aria-hidden="true">{cells}</svg>
}
