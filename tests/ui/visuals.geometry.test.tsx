// @vitest-environment jsdom
import { render } from '@testing-library/preact'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { renderGeometryVisual } from '../../src/ui/student/visuals/geometry'
import type { GeometryVisual, Shape2d, Shape2dLabel } from '../../src/domain/types'
import { SHAPE2D_LABEL_KEYS } from '../../src/domain/types'

/**
 * Stage 5 Task G1: geometry pictures (design §8.6). Drawn in currentColor; every given label is printed at its own side;
 * heights are dashed; hidden solid edges are dashed; the aria-label never has a number or a label's text; each picture
 * stays ≤ 420 px tall at its 24rem (480 px) width, leaving room for the "Not drawn to scale" caption under 450 px.
 */

type Seg = { x1: number; y1: number; x2: number; y2: number }
const SOLIDS = ['box', 'cylinder', 'cone', 'pyramid', 'sphere'] as const
type SolidKey = 'length' | 'width' | 'height' | 'radius' | 'diameter' | 'slant'
const SOLID_KEYS: Record<(typeof SOLIDS)[number], SolidKey[][]> = {
  box: [['length', 'width', 'height']],
  cylinder: [['radius', 'height'], ['diameter', 'height']],
  cone: [['radius', 'height'], ['diameter', 'height'], ['radius', 'slant']],
  pyramid: [['length', 'width', 'height'], ['length', 'width', 'slant']],
  sphere: [['radius'], ['diameter']],
}

/** Distinct, realistic labels (7 characters at most, like "12.5 ft"), one per key, so each text is found once. */
const VALUES = ['12.5 ft', '8 ft', '6.5 ft', '15 ft', '9 ft', '4.5 ft']
const labelsFor = <K extends string>(keys: readonly K[]): Partial<Record<K, string>> =>
  Object.fromEntries(keys.map((k, i) => [k, VALUES[i % VALUES.length]])) as Partial<Record<K, string>>

const allShapes = Object.keys(SHAPE2D_LABEL_KEYS) as Shape2d[]

function everyVisual(): [string, GeometryVisual][] {
  const out: [string, GeometryVisual][] = []
  for (const shape of allShapes) {
    out.push([`${shape} all labels`, { kind: 'shape2d', shape, labels: labelsFor(SHAPE2D_LABEL_KEYS[shape]) }])
    out.push([`${shape} with a ?`, { kind: 'shape2d', shape, labels: { ...labelsFor(SHAPE2D_LABEL_KEYS[shape]), [SHAPE2D_LABEL_KEYS[shape][0]]: '?' } }])
    out.push([`${shape} not to scale`, { kind: 'shape2d', shape, labels: labelsFor(SHAPE2D_LABEL_KEYS[shape]), notToScale: true }])
  }
  for (const show of ['radius', 'diameter'] as const) {
    for (const part of [undefined, 'half', 'quarter'] as const) {
      out.push([`circle ${show} ${part ?? 'whole'}`, { kind: 'circle', show, label: '12.5 in', ...(part ? { part } : {}) }])
    }
  }
  for (const solid of SOLIDS) {
    for (const keys of SOLID_KEYS[solid]) out.push([`${solid} ${keys.join(' ')}`, { kind: 'solid', solid, labels: labelsFor(keys) }])
    out.push([`${solid} not to scale`, { kind: 'solid', solid, labels: labelsFor(SOLID_KEYS[solid][0]), notToScale: true }])
  }
  for (const [cols, rows] of [[1, 1], [4, 3], [12, 8], [3, 10]]) out.push([`grid ${cols}x${rows}`, { kind: 'unitGrid', cols, rows }])
  for (const [cols, rows, layers] of [[1, 1, 1], [4, 3, 2], [6, 5, 4], [2, 2, 6]]) out.push([`cubes ${cols}x${rows}x${layers}`, { kind: 'unitGrid', cols, rows, layers }])
  return out
}

const labelsOf = (v: GeometryVisual): Record<string, string> =>
  v.kind === 'circle' ? { [v.show]: v.label } : v.kind === 'unitGrid' ? {} : (v.labels as Record<string, string>)

function draw(v: GeometryVisual) {
  const r = render(renderGeometryVisual(v))
  const fig = r.container.querySelector('figure')!
  const svg = r.container.querySelector('svg')!
  return { ...r, fig, svg }
}

const num = (el: Element, a: string): number => Number(el.getAttribute(a))
const segOf = (el: Element): Seg => ({ x1: num(el, 'x1'), y1: num(el, 'y1'), x2: num(el, 'x2'), y2: num(el, 'y2') })

function distToSeg(px: number, py: number, s: Seg): number {
  const dx = s.x2 - s.x1, dy = s.y2 - s.y1
  const len2 = dx * dx + dy * dy
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - s.x1) * dx + (py - s.y1) * dy) / len2))
  return Math.hypot(px - (s.x1 + t * dx), py - (s.y1 + t * dy))
}

/** A label's text box, estimated: 0.6 em per character, from its anchor. */
function box(t: Element): { l: number; r: number; top: number; bottom: number } {
  const x = num(t, 'x'), y = num(t, 'y'), size = num(t, 'font-size')
  const w = (t.textContent ?? '').length * 0.6 * size
  const anchor = t.getAttribute('text-anchor') ?? 'start'
  const l = anchor === 'middle' ? x - w / 2 : anchor === 'end' ? x - w : x
  return { l, r: l + w, top: y - 0.75 * size, bottom: y + 0.2 * size }
}

const viewBox = (svg: Element): number[] => svg.getAttribute('viewBox')!.split(' ').map(Number)

describe('geometry pictures (Stage 5 G1, design §8.6)', () => {
  beforeEach(() => document.body.classList.add('contrast-high'))
  afterEach(() => document.body.classList.remove('contrast-high'))

  for (const [name, v] of everyVisual()) {
    it(`${name}: currentColor only, a digit-free label, ≤ 420 px tall at 480 px wide`, () => {
      const { fig, svg, unmount } = draw(v)
      expect(fig.getAttribute('role')).toBe('img')
      const aria = fig.getAttribute('aria-label') ?? ''
      expect(aria.length).toBeGreaterThan(0)
      expect(aria).not.toMatch(/\d|half|quarter/i)
      for (const text of Object.values(labelsOf(v))) expect(aria).not.toContain(text)
      // High contrast: nothing has a colour of its own, so the picture follows the text colour.
      expect(fig.outerHTML).not.toMatch(/#[0-9a-f]{3,8}\b|rgb|hsl/i)
      let current = 0
      for (const el of svg.querySelectorAll('*')) {
        for (const attr of ['fill', 'stroke']) {
          const val = el.getAttribute(attr)
          if (val !== null) expect(['currentColor', 'none'], `${el.tagName} ${attr}`).toContain(val)
          if (val === 'currentColor') current++
        }
      }
      expect(current).toBeGreaterThan(0)
      const [, , w, h] = viewBox(svg)
      expect(w).toBe(480)
      expect(h).toBeLessThanOrEqual(420)
      unmount()
    })

    if (v.kind !== 'unitGrid') {
      it(`${name}: every given label is printed once, at its own side, inside the picture, clear of the others`, () => {
        const { svg, unmount } = draw(v)
        const [, , w, h] = viewBox(svg)
        const given = labelsOf(v)
        const texts = [...svg.querySelectorAll('text')]
        expect(texts.map(t => t.getAttribute('data-label')).sort()).toEqual(Object.keys(given).sort())
        const sides = [...svg.querySelectorAll('[data-side]')].map(el => ({ key: el.getAttribute('data-side')!, seg: segOf(el) }))
        for (const t of texts) {
          const key = t.getAttribute('data-label')!
          expect(t.textContent).toBe(given[key])
          const x = num(t, 'x'), y = num(t, 'y')
          const own = sides.filter(s => s.key === key)
          expect(own.length, `${key} side drawn`).toBeGreaterThan(0)
          const d = Math.min(...own.map(s => distToSeg(x, y, s.seg)))
          // Next to its line; a cylinder's or cone's radius and diameter sit just outside the round face instead.
          const roundFace = v.kind === 'solid' && (v.solid === 'cylinder' || v.solid === 'cone') && (key === 'radius' || key === 'diameter')
          expect(d, `${key} near its side`).toBeLessThanOrEqual(roundFace ? 80 : 32)
          for (const other of sides.filter(s => s.key !== key)) {
            expect(distToSeg(x, y, other.seg), `${key} nearer its side than ${other.key}`).toBeGreaterThan(d)
          }
          const b = box(t)
          expect(b.l, `${key} inside`).toBeGreaterThanOrEqual(0)
          expect(b.r, `${key} inside`).toBeLessThanOrEqual(w)
          expect(b.top, `${key} inside`).toBeGreaterThanOrEqual(0)
          expect(b.bottom, `${key} inside`).toBeLessThanOrEqual(h)
        }
        for (let i = 0; i < texts.length; i++) {
          for (let j = i + 1; j < texts.length; j++) {
            const a = box(texts[i]), b = box(texts[j])
            const apart = a.r <= b.l || b.r <= a.l || a.bottom <= b.top || b.bottom <= a.top
            expect(apart, `${texts[i].textContent} / ${texts[j].textContent}`).toBe(true)
          }
        }
        unmount()
      })
    }

    it(`${name}: "Not drawn to scale" only when notToScale`, () => {
      const { fig, unmount } = draw(v)
      const caption = fig.querySelector('figcaption')
      if ('notToScale' in v && v.notToScale) {
        expect(caption?.textContent).toBe('Not drawn to scale')
        expect(fig.getAttribute('aria-label')).toMatch(/not drawn to scale/i)
      } else {
        expect(caption).toBeNull()
        expect(fig.textContent).not.toMatch(/scale/i)
      }
      unmount()
    })
  }

  it('prints only the labels given', () => {
    const { svg, unmount } = draw({ kind: 'shape2d', shape: 'rectangle', labels: { width: '9 m' } })
    expect([...svg.querySelectorAll('text')].map(t => t.textContent)).toEqual(['9 m'])
    unmount()
  })

  const dashed = (el: Element | null): boolean => !!el && (el.getAttribute('stroke-dasharray') ?? '') !== ''

  for (const shape of ['triangle', 'parallelogram', 'trapezoid'] as const) {
    it(`${shape}: the height is a dashed upright line, apart from the slanted sides, with a right-angle mark at its foot`, () => {
      const { svg, unmount } = draw({ kind: 'shape2d', shape, labels: labelsFor(SHAPE2D_LABEL_KEYS[shape]) })
      const hs = svg.querySelectorAll('[data-side="height"]')
      expect(hs).toHaveLength(1)
      const hgt = segOf(hs[0])
      expect(dashed(hs[0])).toBe(true)
      expect(hgt.x1).toBeCloseTo(hgt.x2)
      for (const k of ['side', 'slant'] as const) {
        const s = svg.querySelector(`[data-side="${k}"]`)
        if (!s) continue
        expect(dashed(s), k).toBe(false)
        const seg = segOf(s)
        expect(Math.abs(seg.x1 - seg.x2), `${k} is slanted`).toBeGreaterThan(5)
      }
      const foot = hgt.y1 > hgt.y2 ? { x: hgt.x1, y: hgt.y1 } : { x: hgt.x2, y: hgt.y2 }
      const mark = svg.querySelector('[data-right-angle]')
      expect(mark).not.toBeNull()
      expect(Number(mark!.getAttribute('data-x'))).toBeCloseTo(foot.x)
      expect(Number(mark!.getAttribute('data-y'))).toBeCloseTo(foot.y)
      unmount()
    })

    it(`${shape}: no dashed height when the height is not labelled`, () => {
      const labels: Partial<Record<Shape2dLabel, string>> = labelsFor(SHAPE2D_LABEL_KEYS[shape].filter(k => k !== 'height'))
      const { svg, unmount } = draw({ kind: 'shape2d', shape, labels })
      expect(svg.querySelector('[data-side="height"]')).toBeNull()
      expect(svg.querySelector('[stroke-dasharray]')).toBeNull()
      unmount()
    })
  }

  it('houseShape: the roof height is dashed when labelled', () => {
    const { svg, unmount } = draw({ kind: 'shape2d', shape: 'houseShape', labels: { width: '20 ft', height: '10 ft', slant: '6 ft' } })
    const roof = svg.querySelector('[data-side="slant"]')!
    expect(dashed(roof)).toBe(true)
    const s = segOf(roof)
    expect(s.x1).toBeCloseTo(s.x2)
    unmount()
  })

  it('rightTriangle: the right-angle mark is where the two legs meet, and no side is dashed', () => {
    const { svg, unmount } = draw({ kind: 'shape2d', shape: 'rightTriangle', labels: { legA: '6 in', legB: '8 in', hyp: '?' } })
    const a = segOf(svg.querySelector('[data-side="legA"]')!), b = segOf(svg.querySelector('[data-side="legB"]')!)
    const pa = [[a.x1, a.y1], [a.x2, a.y2]], pb = [[b.x1, b.y1], [b.x2, b.y2]]
    const corner = pa.find(p => pb.some(q => Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.01))!
    expect(corner).toBeDefined()
    const mark = svg.querySelector('[data-right-angle]')!
    expect(Number(mark.getAttribute('data-x'))).toBeCloseTo(corner[0])
    expect(Number(mark.getAttribute('data-y'))).toBeCloseTo(corner[1])
    // The legs are at right angles.
    expect((a.x2 - a.x1) * (b.x2 - b.x1) + (a.y2 - a.y1) * (b.y2 - b.y1)).toBeCloseTo(0)
    expect(svg.querySelector('[stroke-dasharray]')).toBeNull()
    unmount()
  })

  it('rightTriangle: a leg left "?" is drawn from the long side (Task G8): legA 8, hyp 17 draws legB / legA = 15 / 8', () => {
    for (const labels of [{ legA: '8 ft', legB: '?', hyp: '17 ft' }, { legA: '?', legB: '15 ft', hyp: '17 ft' }]) {
      const { svg, unmount } = draw({ kind: 'shape2d', shape: 'rightTriangle', labels })
      const a = segOf(svg.querySelector('[data-side="legA"]')!), b = segOf(svg.querySelector('[data-side="legB"]')!)
      expect(Math.hypot(b.x2 - b.x1, b.y2 - b.y1) / Math.hypot(a.x2 - a.x1, a.y2 - a.y1)).toBeCloseTo(15 / 8, 2)
      unmount()
    }
  })

  it('a rectangle follows its labelled numbers, roughly, and a "?" falls back to a readable shape', () => {
    const size = (labels: Partial<Record<Shape2dLabel, string>>) => {
      const { svg, unmount } = draw({ kind: 'shape2d', shape: 'rectangle', labels })
      const w = segOf(svg.querySelector('[data-side="width"]')!), h = segOf(svg.querySelector('[data-side="height"]')!)
      unmount()
      return { w: Math.hypot(w.x2 - w.x1, w.y2 - w.y1), h: Math.hypot(h.x2 - h.x1, h.y2 - h.y1) }
    }
    const wide = size({ width: '20 ft', height: '10 ft' })
    expect(wide.w / wide.h).toBeCloseTo(2, 1)
    const tall = size({ width: '10 ft', height: '20 ft' })
    expect(tall.h).toBeGreaterThan(tall.w)
    // Extreme proportions are held to a readable range (the template then says "Not drawn to scale").
    const thin = size({ width: '100 ft', height: '2 ft' })
    expect(thin.w / thin.h).toBeLessThanOrEqual(3)
    const unknown = size({ width: '?', height: '7 ft' })
    expect(unknown.w / unknown.h).toBeGreaterThan(1)
    // Different units are not compared.
    const mixed = size({ width: '2 ft', height: '18 in' })
    expect(mixed.w / mixed.h).toBeGreaterThan(1)
  })

  it('a square is square', () => {
    const { svg, unmount } = draw({ kind: 'shape2d', shape: 'square', labels: { width: '5 cm' } })
    const w = segOf(svg.querySelector('[data-side="width"]')!), h = segOf(svg.querySelector('[data-side="height"]')!)
    expect(Math.hypot(w.x2 - w.x1, w.y2 - w.y1)).toBeCloseTo(Math.hypot(h.x2 - h.x1, h.y2 - h.y1))
    unmount()
  })

  it('rectangleWithHole: the hole sits inside the outer rectangle, unshaded, with its sides a and b', () => {
    const { svg, unmount } = draw({ kind: 'shape2d', shape: 'rectangleWithHole', labels: { width: '40 ft', height: '30 ft', a: '12 ft', b: '10 ft' } })
    const W = segOf(svg.querySelector('[data-side="width"]')!), H = segOf(svg.querySelector('[data-side="height"]')!)
    const A = segOf(svg.querySelector('[data-side="a"]')!), B = segOf(svg.querySelector('[data-side="b"]')!)
    const xs = [W.x1, W.x2].sort((p, q) => p - q), ys = [H.y1, H.y2].sort((p, q) => p - q)
    for (const s of [A, B]) {
      for (const x of [s.x1, s.x2]) { expect(x).toBeGreaterThan(xs[0]); expect(x).toBeLessThan(xs[1]) }
      for (const y of [s.y1, s.y2]) { expect(y).toBeGreaterThan(ys[0]); expect(y).toBeLessThan(ys[1]) }
    }
    const shade = svg.querySelector('[data-shade]')!
    expect(shade.getAttribute('fill-rule')).toBe('evenodd')
    unmount()
  })

  it('lShape: a…f go clockwise from the top edge', () => {
    const { svg, unmount } = draw({ kind: 'shape2d', shape: 'lShape', labels: labelsFor(SHAPE2D_LABEL_KEYS.lShape) })
    const s = Object.fromEntries((['a', 'b', 'c', 'd', 'e', 'f'] as const).map(k => [k, segOf(svg.querySelector(`[data-side="${k}"]`)!)]))
    // Each side starts where the one before it ends, and the last ends where a starts.
    const keys = ['a', 'b', 'c', 'd', 'e', 'f']
    for (let i = 0; i < 6; i++) {
      const cur = s[keys[i]], next = s[keys[(i + 1) % 6]]
      expect(cur.x2).toBeCloseTo(next.x1)
      expect(cur.y2).toBeCloseTo(next.y1)
    }
    // a is the top edge (highest of all, horizontal, drawn left to right: clockwise on screen).
    expect(s.a.y1).toBeCloseTo(s.a.y2)
    expect(s.a.x2).toBeGreaterThan(s.a.x1)
    for (const k of keys) expect(Math.min(s[k].y1, s[k].y2)).toBeGreaterThanOrEqual(s.a.y1 - 0.01)
    unmount()
  })

  describe('circles', () => {
    for (const show of ['radius', 'diameter'] as const) {
      it(`${show}: drawn as a line through or from the centre, at the circle's size`, () => {
        const { svg, unmount } = draw({ kind: 'circle', show, label: '7 in' })
        const c = svg.querySelector('[data-center]')!
        const cx = num(c, 'cx'), cy = num(c, 'cy')
        const r = num(svg.querySelector('[data-outline]')!, 'r')
        const s = segOf(svg.querySelector(`[data-side="${show}"]`)!)
        const len = Math.hypot(s.x2 - s.x1, s.y2 - s.y1)
        expect(len).toBeCloseTo(show === 'radius' ? r : 2 * r)
        expect(distToSeg(cx, cy, s)).toBeCloseTo(0)
        unmount()
      })
    }

    it('a half circle and a quarter circle are drawn as arcs with straight edges, shorter than a whole circle', () => {
      const height = (v: GeometryVisual) => { const { svg, unmount } = draw(v); const h = viewBox(svg)[3]; unmount(); return h }
      const whole = height({ kind: 'circle', show: 'radius', label: '7 in' })
      for (const part of ['half', 'quarter'] as const) {
        const { svg, unmount } = draw({ kind: 'circle', show: 'radius', label: '7 in', part })
        const outline = svg.querySelector('[data-outline]')!
        expect(outline.tagName.toLowerCase()).toBe('path')
        expect(outline.getAttribute('d')).toMatch(/A/)
        expect(outline.getAttribute('d')).toMatch(/Z/i)
        expect(svg.querySelector('[data-part]')!.getAttribute('data-part')).toBe(part)
        unmount()
        expect(height({ kind: 'circle', show: 'radius', label: '7 in', part })).toBeLessThan(whole)
      }
    })
  })

  describe('solids', () => {
    for (const solid of SOLIDS) {
      it(`${solid}: hidden edges are dashed, visible edges are not`, () => {
        const { svg, unmount } = draw({ kind: 'solid', solid, labels: labelsFor(SOLID_KEYS[solid][0]) })
        const hidden = [...svg.querySelectorAll('[data-hidden]')]
        expect(hidden.length).toBeGreaterThan(0)
        for (const el of hidden) expect(dashed(el)).toBe(true)
        const visible = [...svg.querySelectorAll('[data-edge]')]
        expect(visible.length).toBeGreaterThan(0)
        for (const el of visible) expect(dashed(el)).toBe(false)
        unmount()
      })
    }

    for (const solid of ['cone', 'pyramid'] as const) {
      it(`${solid}: the height is dashed from the top straight down, apart from the slant`, () => {
        const { svg, unmount } = draw({ kind: 'solid', solid, labels: { height: '9 cm', slant: '10 cm' } })
        const h = svg.querySelector('[data-side="height"]')!
        expect(dashed(h)).toBe(true)
        const s = segOf(h)
        expect(s.x1).toBeCloseTo(s.x2)
        const sl = segOf(svg.querySelector('[data-side="slant"]')!)
        expect(Math.abs(sl.x1 - sl.x2)).toBeGreaterThan(5)
        expect(svg.querySelector('[data-right-angle]')).not.toBeNull()
        unmount()
      })
    }

    it('a box follows its labelled numbers roughly: longer length, wider front', () => {
      const front = (labels: Partial<Record<SolidKey, string>>) => {
        const { svg, unmount } = draw({ kind: 'solid', solid: 'box', labels })
        const l = segOf(svg.querySelector('[data-side="length"]')!), h = segOf(svg.querySelector('[data-side="height"]')!)
        unmount()
        return Math.hypot(l.x2 - l.x1, l.y2 - l.y1) / Math.hypot(h.x2 - h.x1, h.y2 - h.y1)
      }
      expect(front({ length: '10 in', width: '4 in', height: '5 in' })).toBeGreaterThan(front({ length: '5 in', width: '4 in', height: '10 in' }))
    })
  })

  describe('unit grids', () => {
    it('squares: cols × rows tiles, no text', () => {
      const { svg, unmount } = draw({ kind: 'unitGrid', cols: 6, rows: 4 })
      expect(svg.querySelectorAll('[data-tile]')).toHaveLength(24)
      expect(svg.querySelectorAll('text')).toHaveLength(0)
      unmount()
    })

    it('cubes: the visible faces of a cols × rows × layers box, no text', () => {
      const { svg, unmount } = draw({ kind: 'unitGrid', cols: 4, rows: 3, layers: 2 })
      const face = (f: string) => svg.querySelectorAll(`[data-tile][data-face="${f}"]`).length
      expect(face('front')).toBe(4 * 2)
      expect(face('top')).toBe(4 * 3)
      expect(face('right')).toBe(3 * 2)
      expect(svg.querySelectorAll('text')).toHaveLength(0)
      unmount()
    })

    it('labels say squares or cubes, never the count', () => {
      for (const [v, label] of [[{ kind: 'unitGrid', cols: 6, rows: 4 }, 'Grid of unit squares'], [{ kind: 'unitGrid', cols: 2, rows: 2, layers: 3 }, 'Stack of unit cubes']] as const) {
        const { fig, unmount } = draw(v)
        expect(fig.getAttribute('aria-label')).toBe(label)
        unmount()
      }
    })

    it('tiles on the largest grids stay big enough to count: at least 18 px at 480 px wide', () => {
      for (const v of [{ kind: 'unitGrid', cols: 12, rows: 8 }, { kind: 'unitGrid', cols: 3, rows: 10 }, { kind: 'unitGrid', cols: 6, rows: 5, layers: 4 }] as const) {
        const { svg, unmount } = draw(v)
        const tile = svg.querySelector('[data-tile]')!
        expect(Number(tile.getAttribute('data-unit')), JSON.stringify(v)).toBeGreaterThanOrEqual(18)
        unmount()
      }
    })
  })
})
